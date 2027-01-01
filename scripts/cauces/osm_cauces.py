#!/usr/bin/env python3
"""Cuenta cauces, cascadas y aguas termales de un PBF local de OpenStreetMap.

Uso:
  python scripts/cauces/osm_cauces.py RUTA/co.osm.pbf SALIDA.json [--espera-sha256 HEX]

Lee el PBF indicado en modo de solo lectura, sin red y sin cargar el país en
memoria. La selección de claves es explícita: el filtro C++ solo deja pasar los
elementos con alguna de las claves de selección de cauces o de ancho y alto, y
la lista de etiquetas nunca se itera: cada clave de selección se consulta con
`get` y a memoria solo se copian las señales de una lista fija de valores y los
valores de ancho y alto de los elementos ya seleccionados. Nunca se copian ni
se guardan nombres, teléfonos, correos, sitios web, direcciones, identificadores
ni coordenadas. La salida contiene únicamente agregados nacionales, metadatos de
fuente, fecha de la cabecera del PBF, licencia ODbL 1.0, atribución, bytes y
SHA-256.

La fuente nunca se sobrescribe: la salida se rechaza si es el mismo archivo por
ruta, enlace simbólico o enlace duro, y se escribe con un temporal y un
reemplazo atómico. `fuente.archivo` es la etiqueta lógica fija `co.osm.pbf`; el
nombre real del archivo no se guarda ni se imprime.

Fechas: `fuente.fecha` sale de la cabecera del PBF (fecha de replicación de
OpenStreetMap), `fecha_archivo` de la hora de modificación del archivo y
`fecha_extraccion` del reloj UTC real del sistema al empezar el recorrido. La CLI
no tiene opción para fijar la fecha de extracción a mano: el agregado publicado
debe documentar cuándo se obtuvo de verdad.

Convención de nombres: las claves del JSON, los valores enumerados y los
identificadores de código van en minúsculas y sin tilde (`rio`, `via`,
`relacion`, `valido_metros`); la prosa lleva las tildes del español.
"""
import argparse
import hashlib
import json
import math
import os
import re
import sys
import tempfile
import time
import unicodedata
from datetime import datetime, timezone
from importlib import metadata as importlib_metadata

# Claves que el filtro C++ deja pasar y que la clasificación puede consultar.
# No incluye nombre, contacto, dirección, ref, operador, coordenadas ni
# etiquetas de navegación: la salida no puede contener datos individuales ni
# afirmaciones sobre uso del agua.
TAG_KEYS = ('waterway', 'natural', 'width', 'height')

# Orden de prioridad de las categorías: (categoría, clave, valor exacto).
ORDEN_CATEGORIAS = (
    ('rio', 'waterway', 'river'),
    ('arroyo', 'waterway', 'stream'),
    ('cascada', 'waterway', 'waterfall'),
    ('agua_termal', 'natural', 'hot_spring'),
)
CATEGORIAS = tuple(categoria for categoria, _, _ in ORDEN_CATEGORIAS)

# Únicos valores de selección que se copian a memoria; cualquier otro valor de
# esas claves (por ejemplo un nombre escrito en la etiqueta) se descarta.
VALORES_FIJOS = {
    clave: tuple(valor for _, c, valor in ORDEN_CATEGORIAS if c == clave)
    for clave in ('waterway', 'natural')
}

ESTADOS_UNIDAD = (
    'ausente',
    'vacio',
    'valido_metros',
    'valido_unidad_convertible',
    'unidad_no_reconocida',
    'formato_invalido',
    'no_positivo',
)
CAMPOS_DIMENSION = ('width', 'height')
NOMBRES_DIMENSION = {'width': 'ancho', 'height': 'alto'}

FUENTE = {
    'conjunto': 'OpenStreetMap, extracto de Colombia de Geofabrik',
    'url': 'https://download.geofabrik.de/south-america/colombia.html',
    'atribucion_url': 'https://www.openstreetmap.org/copyright',
    'autor': '© OpenStreetMap contributors',
    'atribucion': '© OpenStreetMap contributors',
    'licencia': 'ODbL 1.0',
    'licencia_url': 'https://opendatacommons.org/licenses/odbl/1-0/',
    'nota': 'Datos de OpenStreetMap bajo ODbL 1.0; la salida es un resumen agregado sin objetos individuales.',
}

METODO = (
    'Recuento en streaming del PBF local con filtros C++ por clave y sin geometría. '
    'Se cuentan como segmentos las vías lineales de río y arroyo; las cascadas y las '
    'aguas termales se cuentan por elemento. A memoria solo pasan las señales de una '
    'lista fija de valores y los valores de ancho y alto de los elementos seleccionados; '
    'ninguna otra etiqueta se copia. Del ancho y del alto solo se publica la '
    'disponibilidad de un valor válido en metros y la validez de la unidad.'
)

LIMITACIONES = [
    'Solo se publican agregados nacionales; no se copian ni se publican nombres, identificadores, contactos, direcciones, coordenadas ni posiciones individuales.',
    'Los cauces se cuentan como segmentos lineales: cada vía de río o arroyo suma uno, sin medir longitud ni unir tramos. Los nodos y relaciones de río y arroyo se excluyen y se cuentan como ignorados.',
    'Las cascadas y las aguas termales se cuentan por elemento (nodo, vía o relación); un elemento con varias señales se asigna una sola vez según el orden río, arroyo, cascada y agua termal, y se cuenta en solapes.',
    'La selección usa valores exactos de las etiquetas estándar de cauce, cascada y agua termal; variantes, valores combinados y otros tipos de cauce (canales, zanjas, drenajes) no se cuentan. Un valor libre en una etiqueta de selección, por ejemplo un nombre, no se copia a memoria.',
    'El ancho y el alto solo se consideran disponibles cuando el valor es un número positivo con unidad reconocida o sin unidad, en cuyo caso se interpreta como metros. Los rangos, listas, ceros, negativos, decimales ambiguos y unidades desconocidas se cuentan como no válidos; el valor bruto nunca se publica.',
    'No se evalúa el uso del agua, el caudal ni la capacidad de transporte fluvial; las cifras no describen el estado físico ni la calidad del agua.',
    'OpenStreetMap está incompleto y puede tener etiquetas duplicadas, erróneas o desactualizadas; las cifras describen el archivo con el SHA indicado y no la realidad hidrológica.',
    'No se usan otras fuentes ni se mezclan licencias; los datos de origen están bajo ODbL 1.0 y la salida es un resumen agregado.',
]

CAMPOS_CONTENIDO = (
    'esquema',
    'titulo',
    'metodo',
    'fuente',
    'totales',
    'por_tipo',
    'disponibilidad',
    'dimensiones',
    'limitaciones',
)

TITULO = 'Cauces, cascadas y aguas termales de Colombia en OpenStreetMap'
ESQUEMA = 'quyca.cauces.v1'
# Etiqueta lógica del extracto: no depende del nombre real del archivo leído.
ETIQUETA_FUENTE = 'co.osm.pbf'
FORMATO_FECHA = '%Y-%m-%dT%H:%M:%SZ'


class DatoInvalido(Exception):
    """El PBF, los argumentos o una etiqueta no cumplen el formato esperado."""


def fecha_actual_utc():
    """Reloj UTC real del sistema, en el formato ISO 8601 del agregado."""
    return datetime.now(timezone.utc).strftime(FORMATO_FECHA)


def fecha_archivo_utc(ruta):
    """Hora de modificación del archivo en disco, en UTC."""
    return datetime.fromtimestamp(int(os.path.getmtime(ruta)), timezone.utc).strftime(FORMATO_FECHA)


# Únicos caracteres no ASCII admitidos, además de los espacios: las letras del
# español y la tilde combinada, que solo pueden formar parte de una unidad.
LETRAS_ESPANOLAS = frozenset('áéíóúüñÁÉÍÓÚÜÑ\u0301')


def normalizar_valor(texto):
    """Minúsculas y tildes compuestas; None si hay un carácter no admitido.

    Nunca borra ni sustituye caracteres: quitar un signo cambiaría el valor (un
    menos tipográfico dejaría un número positivo y un rango, un solo número).
    """
    if not all(c.isascii() or c.isspace() or c in LETRAS_ESPANOLAS for c in texto):
        return None
    return unicodedata.normalize('NFC', texto).strip().lower()


# Factores a metros. Se aceptan las unidades métricas habituales y algunas
# unidades imperiales con alias en español; cualquier otra se rechaza.
FACTORES = {
    'm': 1.0,
    'metro': 1.0,
    'metros': 1.0,
    'km': 1000.0,
    'kilometro': 1000.0,
    'kilometros': 1000.0,
    'kilómetro': 1000.0,
    'kilómetros': 1000.0,
    'cm': 0.01,
    'centimetro': 0.01,
    'centimetros': 0.01,
    'centímetro': 0.01,
    'centímetros': 0.01,
    'mm': 0.001,
    'milimetro': 0.001,
    'milimetros': 0.001,
    'milímetro': 0.001,
    'milímetros': 0.001,
    'ft': 0.3048,
    'foot': 0.3048,
    'feet': 0.3048,
    'pie': 0.3048,
    'pies': 0.3048,
    'in': 0.0254,
    'pulgada': 0.0254,
    'pulgadas': 0.0254,
    'yd': 0.9144,
    'yarda': 0.9144,
    'yardas': 0.9144,
    'mi': 1609.344,
    'milla': 1609.344,
    'millas': 1609.344,
}

NUMERO = re.compile(r'([0-9]+(?:[.,][0-9]+)?|[.,][0-9]+)(?:\s*([a-záéíóúüñ]+))?')


def clasificar_unidad(bruto):
    """Devuelve solo el estado del valor y su unidad, nunca el valor bruto.

    Un número sin unidad se interpreta como metros, como en OpenStreetMap.
    Se admite coma o punto como separador decimal, pero no ambos ni símbolos
    de rango, listas o texto adicional. La unidad se comprueba antes del signo:
    un cero con unidad desconocida cuenta como unidad no reconocida.
    Cualquier signo no ASCII invalida el valor completo.
    """
    if bruto is None:
        return 'ausente'
    if not bruto.strip():
        return 'vacio'
    texto = normalizar_valor(bruto)
    coincidencia = NUMERO.fullmatch(texto) if texto is not None else None
    if not coincidencia:
        return 'formato_invalido'
    numero = coincidencia.group(1).replace(',', '.')
    try:
        valor = float(numero)
    except ValueError:
        return 'formato_invalido'
    if not math.isfinite(valor):
        return 'formato_invalido'
    unidad = coincidencia.group(2) or ''
    if unidad and unidad not in FACTORES:
        return 'unidad_no_reconocida'
    if valor <= 0:
        return 'no_positivo'
    if unidad in ('', 'm', 'metro', 'metros'):
        return 'valido_metros'
    return 'valido_unidad_convertible'


def senales(tags):
    """Categorías que marca el elemento, en orden de prioridad; no lee más claves."""
    return [categoria for categoria, clave, valor in ORDEN_CATEGORIAS if tags.get(clave) == valor]


def clasificar_elemento(tags):
    """Asigna una sola categoría exclusiva: la primera del orden de prioridad."""
    encontradas = senales(tags)
    return encontradas[0] if encontradas else None


def etiquetas_permitidas(tags):
    """Copia a memoria solo lo necesario para clasificar el elemento.

    `tags` es la lista de etiquetas de pyosmium. Nunca se itera la lista: cada
    clave de selección se consulta directamente con `get`, y `width` y `height`
    solo se consultan cuando el elemento ya tiene alguna señal de categoría.
    Así ningún valor de otra etiqueta, ni el ancho o el alto de un elemento sin
    señal, llega a memoria. Un valor que no está en la lista fija se rechaza sin
    copiarse; con la misma clave repetida solo entra el valor que devuelve `get`.
    Los elementos sin señal devuelven un diccionario vacío.
    """
    fijas = {}
    for clave, valores in VALORES_FIJOS.items():
        valor = tags.get(clave)
        if valor in valores:
            fijas[clave] = valor
    if not fijas:
        return {}
    for campo in CAMPOS_DIMENSION:
        valor = tags.get(campo)
        if valor is not None:
            fijas[campo] = valor
    return fijas


def nuevo_agregado():
    dimensiones = {}
    for campo in CAMPOS_DIMENSION:
        dimensiones[NOMBRES_DIMENSION[campo]] = {
            categoria: {estado: 0 for estado in ESTADOS_UNIDAD}
            for categoria in CATEGORIAS
        }
    return {
        'totales': {
            'segmentos_rio': 0,
            'segmentos_arroyo': 0,
            'segmentos': 0,
            'cascadas': 0,
            'aguas_termales': 0,
            'elementos': 0,
            'ignorados': 0,
            'solapes': 0,
        },
        'por_tipo': {
            'rio': {'segmentos': 0, 'cerrados': 0},
            'arroyo': {'segmentos': 0, 'cerrados': 0},
            'cascada': {'total': 0, 'nodo': 0, 'via': 0, 'relacion': 0},
            'agua_termal': {'total': 0, 'nodo': 0, 'via': 0, 'relacion': 0},
        },
        'dimensiones': dimensiones,
    }


def disponibilidad(agregado):
    """Resume cuántos elementos tienen ancho o alto válido en metros."""
    resumen = {}
    for categoria in CATEGORIAS:
        fila = {}
        for nombre in ('ancho', 'alto'):
            estados = agregado['dimensiones'][nombre][categoria]
            fila[nombre + '_valido_en_metros'] = (
                estados['valido_metros'] + estados['valido_unidad_convertible']
            )
            fila[nombre + '_ausente'] = estados['ausente']
        resumen[categoria] = fila
    return resumen


def agregar_elementos(elementos):
    """Construye los agregados a partir de elementos ya filtrados.

    Cada elemento es {'tipo_osm': 'node'|'way'|'relation', 'tags': {...}}. Un
    elemento con dos o más señales se asigna a la primera del orden de
    prioridad, se cuenta una sola vez y suma en `totales.solapes`, también si
    luego se ignora por ser nodo o relación de río o arroyo. No se guardan
    identificadores, nombres ni etiquetas crudas en el resultado.
    """
    agregado = nuevo_agregado()
    for elemento in elementos:
        tipo = elemento.get('tipo_osm')
        if tipo not in ('node', 'way', 'relation'):
            raise DatoInvalido('tipo de objeto desconocido: %r' % (tipo,))
        tags = elemento.get('tags') or {}
        encontradas = senales(tags)
        if not encontradas:
            continue
        if len(encontradas) > 1:
            agregado['totales']['solapes'] += 1
        categoria = encontradas[0]

        if categoria in ('rio', 'arroyo'):
            if tipo != 'way':
                agregado['totales']['ignorados'] += 1
                continue
            bloque = agregado['por_tipo'][categoria]
            bloque['segmentos'] += 1
            if elemento.get('cerrado'):
                bloque['cerrados'] += 1
            if categoria == 'rio':
                agregado['totales']['segmentos_rio'] += 1
            else:
                agregado['totales']['segmentos_arroyo'] += 1
            agregado['totales']['segmentos'] += 1
        else:
            bloque = agregado['por_tipo'][categoria]
            bloque['total'] += 1
            bloque[{'node': 'nodo', 'way': 'via', 'relation': 'relacion'}[tipo]] += 1
            if categoria == 'cascada':
                agregado['totales']['cascadas'] += 1
            else:
                agregado['totales']['aguas_termales'] += 1

        agregado['totales']['elementos'] += 1
        for campo in CAMPOS_DIMENSION:
            estado = clasificar_unidad(tags.get(campo))
            agregado['dimensiones'][NOMBRES_DIMENSION[campo]][categoria][estado] += 1
    return agregado


def fecha_cabecera(cabecera):
    """Toma la fecha de replicación de la cabecera del PBF, nunca del reloj local."""
    for clave in ('osmosis_replication_timestamp', 'timestamp'):
        valor = cabecera.get(clave)
        if valor:
            texto = str(valor).strip()
            if not re.match(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$', texto):
                raise DatoInvalido('fecha de cabecera con formato inesperado: %s' % texto)
            return texto
    raise DatoInvalido('el PBF no trae fecha de replicación en la cabecera')


def sha256_archivo(ruta):
    digest = hashlib.sha256()
    with open(ruta, 'rb') as archivo:
        for bloque in iter(lambda: archivo.read(1 << 20), b''):
            digest.update(bloque)
    return digest.hexdigest()


def version_pyosmium(osmium):
    try:
        return importlib_metadata.version('osmium')
    except Exception:
        return getattr(osmium, '__version__', None) or 'desconocida'


def leer_cabecera(ruta_pbf, osmium):
    lector = osmium.io.Reader(ruta_pbf)
    try:
        cabecera = lector.header()
        return fecha_cabecera(cabecera)
    finally:
        lector.close()


def escanear(ruta_pbf, osmium):
    """Lee el PBF por filtros C++ sin localizaciones ni geometrías."""
    from osmium.filter import EntityFilter, KeyFilter
    from osmium.osm import osm_entity_bits

    elementos = []
    fp = (osmium.FileProcessor(ruta_pbf)
          .with_filter(KeyFilter(*TAG_KEYS))
          .with_filter(EntityFilter(osm_entity_bits.NODE | osm_entity_bits.WAY | osm_entity_bits.RELATION)))
    for objeto in fp:
        tags = etiquetas_permitidas(objeto.tags)
        if clasificar_elemento(tags) is None:
            continue
        if isinstance(objeto, osmium.osm.Node):
            tipo = 'node'
        elif isinstance(objeto, osmium.osm.Way):
            tipo = 'way'
        else:
            tipo = 'relation'
        item = {'tipo_osm': tipo, 'tags': tags}
        if tipo == 'way':
            try:
                item['cerrado'] = bool(objeto.is_closed())
            except Exception:
                item['cerrado'] = False
        elementos.append(item)
    return elementos


def cargar_osmium():
    try:
        import osmium
    except Exception as error:
        raise DatoInvalido('falta pyosmium (paquete osmium): %s' % error)
    return osmium


def calcular_contenido_sha256(documento):
    contenido = {k: documento[k] for k in CAMPOS_CONTENIDO}
    canonico = json.dumps(contenido, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    return hashlib.sha256(canonico.encode('utf-8')).hexdigest()


def construir_documento(agregado, fuente_extra, extra_dinamico=None):
    documento = {
        'esquema': ESQUEMA,
        'titulo': TITULO,
        'metodo': METODO,
        'fuente': dict(FUENTE),
        'totales': agregado['totales'],
        'por_tipo': agregado['por_tipo'],
        'disponibilidad': disponibilidad(agregado),
        'dimensiones': agregado['dimensiones'],
        'limitaciones': list(LIMITACIONES),
    }
    documento['fuente'].update(fuente_extra)
    documento['contenido_sha256'] = calcular_contenido_sha256(documento)
    if extra_dinamico:
        documento.update(extra_dinamico)
    return documento


def comprobar_salida(ruta_pbf, destino):
    """Rechaza una salida que sea la fuente por ruta, enlace simbólico o enlace duro.

    `samefile` compara dispositivo e inodo, así que cubre también carpetas
    enlazadas y sistemas de archivos que no distinguen mayúsculas.
    """
    if not os.path.exists(destino):
        return
    if os.path.samefile(ruta_pbf, destino):
        raise DatoInvalido('la salida y el PBF son el mismo archivo; la fuente no se sobrescribe')
    if not os.path.isfile(destino):
        raise DatoInvalido('la salida existe y no es un archivo normal')


def escribir_salida(ruta_pbf, destino, documento):
    """Escribe un temporal en la misma carpeta y reemplaza el destino de forma atómica.

    El destino nunca se abre para escritura: aunque alguien lo enlace a la fuente
    en el último instante, el reemplazo cambia la entrada de la carpeta y no el
    contenido enlazado.
    """
    descriptor, temporal = tempfile.mkstemp(prefix='.cauces-', suffix='.tmp', dir=os.path.dirname(destino))
    try:
        with open(descriptor, 'w', encoding='utf-8') as archivo:
            json.dump(documento, archivo, ensure_ascii=False, indent=2, sort_keys=True)
            archivo.write('\n')
        os.chmod(temporal, 0o644)
        comprobar_salida(ruta_pbf, destino)
        os.replace(temporal, destino)
    except BaseException:
        os.unlink(temporal)
        raise


def main(argv=None):
    analizador = argparse.ArgumentParser(
        description='Cuenta cauces, cascadas y aguas termales desde un PBF local de OpenStreetMap. '
                    'Escribe solo agregados con licencia ODbL 1.0; la fecha de extracción sale del reloj UTC del sistema.'
    )
    analizador.add_argument('pbf', nargs='?', help='ruta al archivo co.osm.pbf local de solo lectura')
    analizador.add_argument('salida', nargs='?', help='ruta del JSON de agregados')
    analizador.add_argument('--espera-sha256', dest='espera', default=None,
                            help='SHA-256 esperado del PBF; si no coincide, falla antes de leerlo')
    args = analizador.parse_args(argv)

    if not args.pbf or not args.salida:
        analizador.print_usage(sys.stderr)
        print('error: faltan las rutas del PBF y de la salida', file=sys.stderr)
        return 2
    if not os.path.isfile(args.pbf):
        print('error: no existe el PBF indicado', file=sys.stderr)
        return 1
    # Los enlaces de la salida se resuelven una sola vez, antes de leer.
    destino = os.path.realpath(args.salida)
    if not os.path.isdir(os.path.dirname(destino)):
        print('error: no existe la carpeta de salida', file=sys.stderr)
        return 1
    try:
        comprobar_salida(args.pbf, destino)
    except DatoInvalido as error:
        print('error: %s' % error, file=sys.stderr)
        return 1
    except OSError as error:
        print('error: no se pudo comprobar la salida (%s)' % type(error).__name__, file=sys.stderr)
        return 1
    if args.espera is not None:
        espera = args.espera.strip().lower()
        if len(espera) != 64 or any(c not in '0123456789abcdef' for c in espera):
            print('error: --espera-sha256 no es un SHA-256 hexadecimal válido', file=sys.stderr)
            return 1

    inicio = time.time()
    fecha_extraccion = fecha_actual_utc()
    try:
        sha = sha256_archivo(args.pbf)
        if args.espera is not None and sha != espera:
            raise DatoInvalido('el SHA-256 del PBF no coincide: %s != %s' % (sha, espera))
        bytes_pbf = os.path.getsize(args.pbf)
        fecha_archivo = fecha_archivo_utc(args.pbf)
        osmium = cargar_osmium()
        fecha = leer_cabecera(args.pbf, osmium)
        elementos = escanear(args.pbf, osmium)
        version = version_pyosmium(osmium)
        agregado = agregar_elementos(elementos)
    except DatoInvalido as error:
        print('error: %s' % error, file=sys.stderr)
        return 1
    except Exception as error:
        # El texto de la excepción puede citar la ruta: solo se informa su tipo.
        print('error: no se pudo leer el PBF (%s)' % type(error).__name__, file=sys.stderr)
        return 1

    fuente_extra = {
        'archivo': ETIQUETA_FUENTE,
        'bytes': bytes_pbf,
        'sha256': sha,
        'fecha': fecha,
        'pyosmium_version': version,
    }
    extra_dinamico = {
        'fecha_archivo': fecha_archivo,
        'fecha_extraccion': fecha_extraccion,
        'duracion_segundos': round(time.time() - inicio, 1),
    }
    documento = construir_documento(agregado, fuente_extra, extra_dinamico)
    try:
        escribir_salida(args.pbf, destino, documento)
    except DatoInvalido as error:
        print('error: %s' % error, file=sys.stderr)
        return 1
    except OSError as error:
        print('error: no se pudo escribir la salida (%s)' % type(error).__name__, file=sys.stderr)
        return 1
    print('agregado escrito: %d segmentos, %d cascadas, %d aguas termales, %d solapes (extracción %s)' % (
        documento['totales']['segmentos'],
        documento['totales']['cascadas'], documento['totales']['aguas_termales'],
        documento['totales']['solapes'], fecha_extraccion))
    return 0


if __name__ == '__main__':
    sys.exit(main())
