#!/usr/bin/env python3
"""Agregados de museos: MinCultura te39-v28f frente a OpenStreetMap local.

La consulta a MinCultura es una agregacion hecha en el servidor con $select y
$group explicitos: solo departamento, municipio, tipo_lugar y count(*). No se
descargan nombres, coordenadas, descripciones, direcciones, DIVIPOLA ni filas
de sitios arqueologicos. Tampoco se consulta el documento de metadatos de
datos.gov.co, porque un catalogo puede traer contactos, correos y propietarios:
fuente, licencia y atribucion institucional vienen de la ficha historica del
2027-01-01 conservada en los agregados existentes.

OpenStreetMap se lee del PBF local con pyosmium sin cargar ubicaciones de vias
ni relaciones (locations=False), de modo que no se arma el pais en memoria.
No se leen nombres ni otros valores de etiqueta: solo se cuenta la presencia
de claves, y sin iterar la lista de etiquetas (se comprueba `k in tags` para
cada clave de una lista fija). No se interpretan horarios ni se deriva
apertura, y no se tratan obras, imagenes ni derechos de artistas.

Uso (desde la raiz del repositorio; Python 3.9 o superior y pyosmium para OSM):
  python3 scripts/museos/museos.py --solo-osm --pbf co.osm.pbf --salida scripts/museos/osm-museos.json
  python3 scripts/museos/museos.py --usar-mincultura scripts/museos/mincultura-museos.json --usar-osm scripts/museos/osm-museos.json --salida scripts/museos/informe.json
  python3 scripts/museos/museos.py --solo-mincultura --salida scripts/museos/mincultura-museos.json
  python3 scripts/museos/museos.py --autoprueba

El modo estandar no abre ninguna conexion: reutiliza los agregados existentes
y, si hace falta, el PBF local. --solo-mincultura es la unica consulta en linea
y sigue siendo solo el agregado explicito; en cualquier otro modo la conexion
aborta antes de abrirse. --sin-red se acepta por compatibilidad y no cambia nada.
"""
import argparse
import collections
import datetime
import hashlib
import json
import os
import sys
import urllib.parse
import urllib.request

sys.dont_write_bytecode = True

DATASET = 'te39-v28f'
URL_DATASET = 'https://www.datos.gov.co/d/te39-v28f'
URL_API = 'https://www.datos.gov.co/resource/te39-v28f.json'
URL_OSM = 'https://www.openstreetmap.org'
URL_OSM_DESCARGA = 'https://download.geofabrik.de/south-america/colombia.html'

AUTOR_MIN = 'Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C.'
LICENCIA_MIN = 'CC BY-SA 4.0'
LICENCIA_ID_MIN = 'CC_40_BY_SA'
LICENCIA_NOMBRE_MIN = 'Creative Commons Attribution | Share Alike 4.0 International'
AUTOR_OSM = '© OpenStreetMap contributors'
LICENCIA_OSM = 'ODbL 1.0'

# Fecha de la ficha historica: campos de fuente y licencia conservados de los
# agregados generados el 2027-01-01. No se consulta ningun documento de metadatos.
FECHA_FICHA = '2027-01-01'
CAMPOS_FICHA = [
    'dataset', 'fuente', 'url_api', 'autor_institucional', 'atribucion',
    'licencia', 'licencia_id', 'licencia_nombre_api',
    'licencia_comprobada', 'licencia_comprobada_fecha', 'fecha_actualizacion_datos',
]
FICHA_MINCULTURA = {
    'dataset': DATASET,
    'fuente': URL_DATASET,
    'url_api': URL_API,
    'autor_institucional': AUTOR_MIN,
    'atribucion': AUTOR_MIN,
    'licencia': LICENCIA_MIN,
    'licencia_id': LICENCIA_ID_MIN,
    'licencia_nombre_api': LICENCIA_NOMBRE_MIN,
    'licencia_comprobada': True,
    'licencia_comprobada_fecha': FECHA_FICHA,
    'fecha_actualizacion_datos': FECHA_FICHA,
}

# Licencia de OpenStreetMap: registro historico del 2027-01-01. No se comprueba
# en linea; ninguna ejecucion fuera de --solo-mincultura abre conexiones.
FICHA_LICENCIA_OSM = {
    'licencia_comprobada': True,
    'licencia_comprobada_fecha': FECHA_FICHA,
    'licencia_comprobada_origen': 'registro historico del %s; esta ejecucion no abre conexiones' % FECHA_FICHA,
}

CATEGORIA = 'Museo / Entidad Museal'
CAMPOS_MC = ['departamento', 'municipio', 'tipo_lugar']
CAMPOS_FILA = ['departamento', 'municipio', 'tipo_lugar', 'museos']
SELECT_MC = 'departamento,municipio,tipo_lugar,count(*) as museos'
WHERE_MC = "tipo_lugar='Museo / Entidad Museal'"
GROUP_MC = 'departamento,municipio,tipo_lugar'
LIMITE_PAGINA = 1000
PBF_POR_DEFECTO = os.path.expanduser('~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf')
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIR_SALIDA = os.path.join(RAIZ, 'scripts', 'museos')

# Conteo de Overpass citado en el issue 171 para el 1 de enero de 2027.
REFERENCIA_OVERPASS = {'museos': 385, 'fecha': '2027-01-01'}

ZONA_COLOMBIA = datetime.timezone(datetime.timedelta(hours=-5), 'COT')

# Solo se lee el valor de las dos etiquetas de seleccion. De las demas claves se
# cuenta la presencia sin iterar la lista de etiquetas: se comprueba `k in tags`
# para cada clave de la lista fija. Ningun nombre, operador, direccion ni
# identificador llega a memoria, asi que tampoco se pueden agrupar nombres repetidos.
ETIQUETAS_SELECCION = ('tourism', 'amenity')
CLAVES_VIGILADAS = (
    'tourism', 'amenity', 'name', 'museum', 'addr:street', 'addr:city', 'addr:state',
    'website', 'contact:website', 'opening_hours', 'wheelchair', 'wikidata',
    'wikipedia', 'operator', 'fee',
)
VIGILADAS = frozenset(CLAVES_VIGILADAS)
CLAVES_REGISTRO = frozenset(('tipo', 'turismo', 'amenity', 'claves'))

# Sin red por defecto: el modo estandar no abre conexiones y cualquier intento
# aborta antes de abrirse. Solo --solo-mincultura la pone en True.
RED_PERMITIDA = False

LIMITACIONES_MC = [
    'MinCultura cuenta registros o entidades museales agregados por el servidor; no son necesariamente museos fisicos unicos y pueden incluir sedes o registros repetidos.',
    'La consulta no descarga coordenadas, nombres, descripciones, direcciones ni filas de sitios arqueologicos; por eso no se pueden eliminar duplicados ni ubicar cada registro en el mapa.',
    'El departamento "Por regionalizar" agrupa un registro que no trae departamento asignado; por eso hay 32 valores de departamento y 31 departamentos con nombre.',
    'La comparacion con OpenStreetMap es solo de totales nacionales y no de municipios ni departamentos.',
]

LIMITACIONES_OSM = [
    'El conteo local es por elemento de OpenStreetMap (nodo, via o relacion) con tourism=museum o amenity=museum; un mismo museo puede estar mapeado mas de una vez y no se mide porque no se leen nombres.',
    'La fecha del PBF local es anterior al conteo de Overpass citado en el issue 171; las cifras y los metodos no son identicos.',
    'Los faltantes miden solo presencia de claves de etiqueta; no verifican la calidad del valor. La etiqueta opening_hours se cuenta sin interpretar su valor y sin derivar apertura.',
    'No se resuelven geometrias de vias ni relaciones para no cargar el pais en memoria; solo se comprueba ubicacion de nodos.',
    'No se incluyen obras, imagenes ni derechos de artistas.',
]


def limitaciones_comunes(osm_doc):
    total = osm_doc['total_elementos']
    fecha_pbf = str(osm_doc.get('fecha_pbf', ''))[:10]
    con_state = osm_doc['faltantes']['con_addr_state']
    return [
        'Las fuentes tienen licencias distintas y se publican en archivos separados: MinCultura CC BY-SA 4.0 y OpenStreetMap ODbL 1.0. No se publica una base fusionada.',
        'Los conteos de MinCultura y de OpenStreetMap no son comparables: registros institucionales frente a elementos del mapa, con fechas y criterios distintos.',
        'El conteo de Overpass citado en el issue 171 es 385 museos el 2027-01-01, frente a %d elementos en el PBF local del %s; la diferencia puede deberse a fecha, metodo y duplicados.' % (total, fecha_pbf),
        'Solo %d de %d elementos OSM tiene addr:state, asi que no se publica comparacion por departamento; tampoco se usan nombres ni coordenadas de MinCultura para emparejar.' % (con_state, total),
        'El departamento "Por regionalizar" agrupa un registro sin departamento asignado; por eso hay 32 valores de departamento y 31 departamentos con nombre.',
        'No se leen nombres ni valores de etiquetas de OpenStreetMap, asi que no se miden duplicados por nombre. No se consulta el documento de metadatos de MinCultura: la ficha de fuente y licencia es la historica del %s. No se deriva apertura ni horario de atencion, no se incluyen obras, imagenes ni derechos de artistas, y no se descargan columnas personales.' % FECHA_FICHA,
    ]


def fecha_colombia(ts=None):
    momento = (
        datetime.datetime.now(ZONA_COLOMBIA) if ts is None
        else datetime.datetime.fromtimestamp(int(ts), ZONA_COLOMBIA)
    )
    return momento.strftime('%Y-%m-%d')


def citar(texto, safe='', encoding=None, errors=None):
    return urllib.parse.quote(texto, safe=safe + ',$:', encoding=encoding or 'utf-8', errors=errors or 'strict')


def url_agregado(offset=None):
    params = {
        '$select': SELECT_MC,
        '$where': WHERE_MC,
        '$group': GROUP_MC,
        '$order': 'departamento,municipio',
        '$limit': str(LIMITE_PAGINA),
    }
    if offset:
        params['$offset'] = str(offset)
    return URL_API + '?' + urllib.parse.urlencode(params, quote_via=citar)


def pedir_json(url, timeout=120):
    """Unica salida a la red: el agregado explicito de MinCultura en --solo-mincultura."""
    if not RED_PERMITIDA:
        raise SystemExit('Conexion no permitida en esta ejecucion (modo estandar sin red): ' + url.split('?')[0])
    req = urllib.request.Request(url, headers={'User-Agent': 'quyca-museos/1.0 (analisis de datos abiertos)'})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def normalizar_filas(filas):
    """Valida que cada fila traiga solo columnas permitidas y convierta el conteo."""
    limpias = []
    for r in filas:
        if not isinstance(r, dict):
            raise ValueError('fila no es objeto')
        claves = set(r.keys())
        if not claves <= set(CAMPOS_FILA):
            extra = ','.join(sorted(claves - set(CAMPOS_FILA)))
            raise ValueError('columna inesperada: %s' % extra)
        for campo in CAMPOS_FILA:
            if campo not in r:
                raise ValueError('falta campo: %s' % campo)
        dep = r['departamento']
        mun = r['municipio']
        tipo = r['tipo_lugar']
        if not isinstance(dep, str) or not dep.strip():
            raise ValueError('departamento vacio')
        if not isinstance(mun, str) or not mun.strip():
            raise ValueError('municipio vacio')
        if tipo != CATEGORIA:
            raise ValueError('categoria no permitida: %r' % (tipo,))
        valor = r['museos']
        texto = str(valor).strip()
        try:
            n = int(texto)
        except Exception:
            raise ValueError('conteo no entero: %r' % (valor,))
        if texto != str(n):
            raise ValueError('conteo no entero: %r' % (valor,))
        if n <= 0:
            raise ValueError('conteo no positivo: %r' % (valor,))
        limpias.append({
            'departamento': dep.strip(),
            'municipio': mun.strip(),
            'tipo_lugar': tipo,
            'museos': n,
        })
    limpias.sort(key=lambda x: (x['departamento'], x['municipio'], x['tipo_lugar']))
    return limpias


def resumen_mincultura(filas):
    por_depto = collections.OrderedDict()
    for f in filas:
        por_depto[f['departamento']] = por_depto.get(f['departamento'], 0) + f['museos']
    departamentos = sorted(por_depto.items(), key=lambda kv: (-kv[1], kv[0]))
    total = sum(f['museos'] for f in filas)
    nombres_depto = [d for d in por_depto if d != 'Por regionalizar']
    return {
        'total': total,
        'filas': len(filas),
        'departamentos': len(por_depto),
        'departamentos_con_registro': len(nombres_depto),
        'sin_regionalizar': por_depto.get('Por regionalizar', 0),
        'por_departamento': [{'departamento': d, 'museos': n} for d, n in departamentos],
    }


def sha256_filas(filas):
    canon = json.dumps(
        sorted(filas, key=lambda x: (x['departamento'], x['municipio'], x['tipo_lugar'])),
        ensure_ascii=False, sort_keys=True, separators=(',', ':'),
    )
    return hashlib.sha256(canon.encode('utf-8')).hexdigest()


def ficha_mincultura(doc=None):
    """Ficha de fuente y licencia: la historica del 2027-01-01, completada unicamente
    con campos de un agregado existente. Nunca consulta el documento de metadatos."""
    ficha = dict(FICHA_MINCULTURA)
    ficha['ficha_origen'] = 'ficha historica del %s; sin consulta de metadatos' % FECHA_FICHA
    if doc is not None:
        for campo in CAMPOS_FICHA:
            if doc.get(campo) not in (None, ''):
                ficha[campo] = doc[campo]
        if not doc.get('licencia_comprobada_fecha') and doc.get('fecha_consulta'):
            ficha['licencia_comprobada_fecha'] = doc['fecha_consulta']
        ficha['ficha_origen'] = 'ficha historica del %s tomada del agregado existente; sin consulta de metadatos' % ficha['licencia_comprobada_fecha']
    # Comprobacion de licencia que se mantiene: CC BY-SA 4.0 con atribucion institucional.
    if (ficha['licencia_id'] != LICENCIA_ID_MIN or ficha['licencia'] != LICENCIA_MIN
            or 'Creative Commons Attribution' not in ficha['licencia_nombre_api']
            or 'Share Alike' not in ficha['licencia_nombre_api']):
        raise SystemExit('La licencia de MinCultura no es la esperada (CC BY-SA 4.0): %r / %r / %r' % (
            ficha['licencia_id'], ficha['licencia'], ficha['licencia_nombre_api']))
    if 'Ministerio de las Culturas' not in ficha['atribucion'] or 'Ministerio de las Culturas' not in ficha['autor_institucional']:
        raise SystemExit('La atribucion de MinCultura no coincide con la institucional esperada')
    if ficha['licencia_comprobada'] is not True:
        raise SystemExit('La ficha de MinCultura no declara la licencia como comprobada')
    return ficha


def cargar_mincultura_existente(ruta):
    """Lee un agregado de MinCultura existente y revalida filas, totales, hash y licencia."""
    if not os.path.exists(ruta):
        raise SystemExit('Sin red hace falta un agregado de MinCultura existente: %s' % ruta)
    with open(ruta, encoding='utf-8') as f:
        doc = json.load(f)
    filas = normalizar_filas(doc.get('por_departamento_municipio', []))
    res = resumen_mincultura(filas)
    for campo in ('total', 'filas', 'departamentos', 'departamentos_con_registro', 'sin_regionalizar'):
        if doc.get(campo) != res[campo]:
            raise SystemExit('El agregado de MinCultura existente no cuadra en %s: %r frente a %r' % (campo, doc.get(campo), res[campo]))
    if doc.get('sha256_filas') != sha256_filas(filas):
        raise SystemExit('El SHA256 de las filas del agregado de MinCultura existente no coincide')
    if doc.get('categoria') != CATEGORIA or doc.get('filtro_servidor') != WHERE_MC:
        raise SystemExit('El agregado de MinCultura existente no es de la categoria esperada')
    ficha_mincultura(doc)
    doc.setdefault('paginado', False)
    return doc


def obtener_mincultura(fecha_consulta):
    """Descarga solo agregados por departamento, municipio y categoria; la ficha de
    fuente y licencia es la historica, sin consultar metadatos."""
    filas = []
    offset = 0
    paginas = 0
    while True:
        url = url_agregado(offset if offset else None)
        lote = pedir_json(url)
        if not isinstance(lote, list):
            raise SystemExit('Respuesta inesperada de MinCultura: no es una lista')
        filas.extend(normalizar_filas(lote))
        paginas += 1
        if len(lote) < LIMITE_PAGINA:
            break
        offset += LIMITE_PAGINA
        if paginas > 100:
            raise SystemExit('Demasiadas paginas en MinCultura; revise la consulta')
    filas.sort(key=lambda x: (x['departamento'], x['municipio'], x['tipo_lugar']))
    res = resumen_mincultura(filas)
    ficha = ficha_mincultura()
    doc = {
        'dataset': ficha['dataset'],
        'fuente': ficha['fuente'],
        'url_api': ficha['url_api'],
        'autor_institucional': ficha['autor_institucional'],
        'atribucion': ficha['atribucion'],
        'fecha_consulta': fecha_consulta,
        'fecha_actualizacion_datos': ficha['fecha_actualizacion_datos'],
        'licencia': ficha['licencia'],
        'licencia_id': ficha['licencia_id'],
        'licencia_nombre_api': ficha['licencia_nombre_api'],
        'licencia_comprobada': ficha['licencia_comprobada'],
        'licencia_comprobada_fecha': ficha['licencia_comprobada_fecha'],
        'ficha_origen': ficha['ficha_origen'],
        'metadatos_descargados': False,
        'categoria': CATEGORIA,
        'campos_solicitados': CAMPOS_FILA,
        'filtro_servidor': WHERE_MC,
        'consulta': {
            '$select': SELECT_MC,
            '$where': WHERE_MC,
            '$group': GROUP_MC,
            '$order': 'departamento,municipio',
            '$limit': str(LIMITE_PAGINA),
        },
        'url_consulta': url_agregado(),
        'paginado': paginas > 1,
        'total': res['total'],
        'filas': res['filas'],
        'departamentos': res['departamentos'],
        'departamentos_con_registro': res['departamentos_con_registro'],
        'sin_regionalizar': res['sin_regionalizar'],
        'sha256_filas': sha256_filas(filas),
        'por_departamento': res['por_departamento'],
        'por_departamento_municipio': filas,
        'limitaciones': LIMITACIONES_MC,
    }
    return doc, filas, ficha


def sha256_archivo(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        for bloque in iter(lambda: f.read(1024 * 1024), b''):
            h.update(bloque)
    return h.hexdigest()


def resumir_osm(registros, nodos_sin_ubicacion=0):
    """Cuenta elementos y presencia de claves de etiqueta; no lee valores ni nombres."""
    total = len(registros)
    tipos = collections.Counter()
    etiquetas = {'tourism=museum': 0, 'amenity=museum': 0}
    faltantes = collections.Counter()
    presentes = collections.Counter()
    for r in registros:
        # Asercion de privacidad: el registro solo trae tipo, seleccion y claves vigiladas.
        if not isinstance(r, dict) or set(r) != CLAVES_REGISTRO:
            halladas = sorted(set(r)) if isinstance(r, dict) else [type(r).__name__]
            raise ValueError('registro con campos no permitidos: %s' % halladas)
        tipo = r.get('tipo', '')
        tipos[{'n': 'nodo', 'w': 'via', 'r': 'relacion'}.get(tipo, tipo)] += 1
        if r.get('turismo'):
            etiquetas['tourism=museum'] += 1
        if r.get('amenity'):
            etiquetas['amenity=museum'] += 1
        claves = set(r.get('claves', []))
        if not claves <= VIGILADAS:
            raise ValueError('clave de etiqueta no vigilada: %s' % sorted(claves - VIGILADAS))
        if 'name' in claves:
            presentes['con_nombre'] += 1
        else:
            faltantes['sin_nombre'] += 1
        if 'museum' not in claves:
            faltantes['sin_tipo_museo'] += 1
        if not (claves & {'addr:street', 'addr:city'}):
            faltantes['sin_direccion'] += 1
        if not (claves & {'website', 'contact:website'}):
            faltantes['sin_sitio_web'] += 1
        if 'opening_hours' not in claves:
            faltantes['sin_etiqueta_horario'] += 1
        if 'wheelchair' not in claves:
            faltantes['sin_accesibilidad'] += 1
        if not (claves & {'wikidata', 'wikipedia'}):
            faltantes['sin_identificador_externo'] += 1
        if 'operator' not in claves:
            faltantes['sin_operador'] += 1
        if 'fee' not in claves:
            faltantes['sin_tarifa'] += 1
        if 'addr:state' in claves:
            presentes['addr_state'] += 1
        else:
            faltantes['sin_addr_state'] += 1
    res = {
        'total_elementos': total,
        'por_tipo_elemento': {
            'nodo': tipos.get('nodo', 0),
            'via': tipos.get('via', 0),
            'relacion': tipos.get('relacion', 0),
        },
        'por_etiqueta': etiquetas,
        'faltantes': {
            'sin_nombre': faltantes.get('sin_nombre', 0),
            'con_nombre': presentes.get('con_nombre', 0),
            'sin_tipo_museo': faltantes.get('sin_tipo_museo', 0),
            'con_tipo_museo': total - faltantes.get('sin_tipo_museo', 0),
            'sin_direccion': faltantes.get('sin_direccion', 0),
            'sin_sitio_web': faltantes.get('sin_sitio_web', 0),
            'sin_etiqueta_horario': faltantes.get('sin_etiqueta_horario', 0),
            'con_etiqueta_horario': total - faltantes.get('sin_etiqueta_horario', 0),
            'sin_accesibilidad': faltantes.get('sin_accesibilidad', 0),
            'sin_identificador_externo': faltantes.get('sin_identificador_externo', 0),
            'sin_operador': faltantes.get('sin_operador', 0),
            'sin_tarifa': faltantes.get('sin_tarifa', 0),
            'sin_addr_state': faltantes.get('sin_addr_state', 0),
            'con_addr_state': presentes.get('addr_state', 0),
        },
        'privacidad': {
            'nombres_leidos': False,
            'valores_leidos_para_seleccion': list(ETIQUETAS_SELECCION),
            'otros_valores_leidos': False,
            'solo_presencia_de_claves': True,
            'coordenadas_cargadas': False,
            'duplicados_por_nombre_medidos': False,
        },
        'geometria': {
            'nodos_sin_ubicacion': nodos_sin_ubicacion,
            'ways_relations_verificados': False,
        },
    }
    return res


def cargar_osm_existente(ruta):
    """Reutiliza un agregado OSM existente tras comprobar coherencia, licencia y privacidad."""
    if not os.path.exists(ruta):
        raise SystemExit('Falta el agregado OSM existente: %s' % ruta)
    with open(ruta, encoding='utf-8') as f:
        doc = json.load(f)
    total = doc.get('total_elementos')
    if not isinstance(total, int) or total <= 0:
        raise SystemExit('El agregado OSM existente no tiene total_elementos valido')
    if sum(doc.get('por_tipo_elemento', {}).values()) != total:
        raise SystemExit('El agregado OSM existente no cuadra por tipo de elemento')
    f = doc.get('faltantes', {})
    for v in f.values():
        if not isinstance(v, int) or v < 0 or v > total:
            raise SystemExit('El agregado OSM existente trae un faltante fuera de rango')
    for a, b in (('sin_nombre', 'con_nombre'), ('sin_tipo_museo', 'con_tipo_museo'),
                 ('sin_etiqueta_horario', 'con_etiqueta_horario'), ('sin_addr_state', 'con_addr_state')):
        if f.get(a, -1) + f.get(b, -1) != total:
            raise SystemExit('El agregado OSM existente no cuadra en %s + %s' % (a, b))
    if doc.get('licencia') != LICENCIA_OSM or doc.get('licencia_comprobada') is not True:
        raise SystemExit('El agregado OSM existente no declara ODbL 1.0 comprobada')
    if 'duplicados' in doc or doc.get('privacidad', {}).get('nombres_leidos') is not False:
        raise SystemExit('El agregado OSM existente viene de una version que leia nombres; regenerelo con --solo-osm')
    return dict(doc)


def clasificar_etiquetas(tags):
    """Clasifica un elemento por sus etiquetas de seleccion y devuelve el registro
    de claves vigiladas presentes, o None si no es museo. No itera la lista de
    etiquetas: solo lee el valor de tourism y amenity y comprueba la presencia
    (`k in tags`) de cada clave de la lista fija."""
    tourism = tags.get('tourism', '') or ''
    amenity = tags.get('amenity', '') or ''
    if tourism != 'museum' and amenity != 'museum':
        return None
    return {
        'turismo': tourism == 'museum',
        'amenity': amenity == 'museum',
        'claves': [k for k in CLAVES_VIGILADAS if k in tags],
    }


def leer_osm(ruta, fecha_consulta):
    try:
        import osmium
    except ImportError:
        raise SystemExit('Falta pyosmium. Instale con: pip install osmium')

    header = osmium.io.Reader(ruta).header()
    fecha = header.get('osmosis_replication_timestamp') or header.get('timestamp') or ''

    class Lector(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.registros = []
            self.nodos_sin_ubicacion = 0

        def mirar(self, o):
            clasificado = clasificar_etiquetas(o.tags)
            if clasificado is None:
                return
            registrar = {'tipo': o.type_str()}
            registrar.update(clasificado)
            if o.is_node():
                try:
                    if not o.location.valid():
                        self.nodos_sin_ubicacion += 1
                except Exception:
                    self.nodos_sin_ubicacion += 1
            self.registros.append(registrar)

        def node(self, n):
            self.mirar(n)

        def way(self, w):
            self.mirar(w)

        def relation(self, r):
            self.mirar(r)

    lector = Lector()
    lector.apply_file(ruta, locations=False, idx='flex_mem')
    res = resumir_osm(lector.registros, lector.nodos_sin_ubicacion)
    doc = {
        'fuente': URL_OSM,
        'descarga': URL_OSM_DESCARGA,
        'autor': AUTOR_OSM,
        'atribucion': AUTOR_OSM + ', ' + LICENCIA_OSM,
        'licencia': LICENCIA_OSM,
        # Registro historico: el modo estandar no comprueba la licencia en linea.
        **FICHA_LICENCIA_OSM,
        'fecha_pbf': fecha,
        'fecha_consulta': fecha_consulta,
        'archivo': os.path.basename(ruta),
        'bytes': os.path.getsize(ruta),
        'sha256': sha256_archivo(ruta),
        'consulta': {
            'filtro': 'tourism=museum o amenity=museum',
            'geometria_cargada': False,
            'modo_lectura': 'pyosmium locations=False',
        },
        'total_elementos': res['total_elementos'],
        'por_tipo_elemento': res['por_tipo_elemento'],
        'por_etiqueta': res['por_etiqueta'],
        'faltantes': res['faltantes'],
        'privacidad': res['privacidad'],
        'geometria': res['geometria'],
        'referencia_overpass': REFERENCIA_OVERPASS,
        'limitaciones': LIMITACIONES_OSM,
    }
    return doc


def construir_informe(mc_doc, osm_doc, fecha_consulta, fecha_ejecucion, entrada=None):
    """Compara solo totales nacionales en memoria; nunca publica filas fusionadas.
    El informe solo se construye sin red: --solo-mincultura no llega aqui."""
    entrada = entrada or {}
    ficha = ficha_mincultura(mc_doc)
    total_mc = mc_doc['total']
    total_osm = osm_doc['total_elementos']
    diferencia = total_mc - total_osm
    razon = round(total_mc / total_osm, 4) if total_osm else None
    con_state = osm_doc['faltantes']['con_addr_state']
    return {
        'titulo': 'Museos de Colombia: MinCultura frente a OpenStreetMap',
        'fecha_consulta': fecha_consulta,
        'fecha_ejecucion': fecha_ejecucion,
        'fuentes': {
            'mincultura': {
                'url': ficha['fuente'],
                'autor_institucional': ficha['autor_institucional'],
                'atribucion': ficha['atribucion'],
                'licencia': ficha['licencia'],
                'licencia_id': ficha['licencia_id'],
                'licencia_nombre_api': ficha['licencia_nombre_api'],
                'licencia_comprobada': ficha['licencia_comprobada'],
                'licencia_comprobada_fecha': ficha['licencia_comprobada_fecha'],
                'licencia_origen': ficha['ficha_origen'],
                'fecha_consulta': date_iso(mc_doc.get('fecha_consulta', fecha_consulta)),
                'fecha_actualizacion_datos': ficha['fecha_actualizacion_datos'],
            },
            'osm': {
                'url': URL_OSM,
                'descarga': URL_OSM_DESCARGA,
                'autor': osm_doc['autor'],
                'atribucion': osm_doc['atribucion'],
                'licencia': osm_doc['licencia'],
                'licencia_comprobada': osm_doc['licencia_comprobada'],
                'licencia_comprobada_fecha': osm_doc.get('licencia_comprobada_fecha', FECHA_FICHA),
                'licencia_comprobada_origen': osm_doc.get('licencia_comprobada_origen', 'registro historico del %s' % FECHA_FICHA),
                'fecha': osm_doc['fecha_pbf'],
                'fecha_consulta': date_iso(osm_doc.get('fecha_consulta', fecha_consulta)),
                'archivo': osm_doc['archivo'],
                'bytes': osm_doc['bytes'],
                'sha256': osm_doc['sha256'],
            },
        },
        'entradas': {
            'mincultura': {
                'dataset': ficha['dataset'],
                'origen': entrada.get('mincultura', 'agregado existente sin red'),
                'campos': CAMPOS_MC,
                'agregado': 'count(*) as museos',
                'filtro_servidor': WHERE_MC,
                'url_consulta': mc_doc['url_consulta'],
                'fecha_consulta': mc_doc.get('fecha_consulta', fecha_consulta),
                'filas': mc_doc['filas'],
                'paginado': bool(mc_doc.get('paginado', False)),
                'sha256_filas': mc_doc['sha256_filas'],
            },
            'pbf': {
                'origen': entrada.get('osm', 'PBF local'),
                'archivo': osm_doc['archivo'],
                'bytes': osm_doc['bytes'],
                'sha256': osm_doc['sha256'],
                'timestamp_osmosis': osm_doc['fecha_pbf'],
            },
        },
        'mincultura': {
            'categoria': mc_doc['categoria'],
            'total': total_mc,
            'filas': mc_doc['filas'],
            'departamentos': mc_doc['departamentos'],
            'departamentos_con_registro': mc_doc['departamentos_con_registro'],
            'sin_regionalizar': mc_doc['sin_regionalizar'],
            'por_departamento': mc_doc['por_departamento'],
        },
        'osm': {
            'total_elementos': total_osm,
            'por_tipo_elemento': osm_doc['por_tipo_elemento'],
            'por_etiqueta': osm_doc['por_etiqueta'],
            'faltantes': osm_doc['faltantes'],
            'privacidad': osm_doc['privacidad'],
            'geometria': osm_doc['geometria'],
            'referencia_overpass': REFERENCIA_OVERPASS,
        },
        'comparacion': {
            'mincultura_total': total_mc,
            'osm_total': total_osm,
            'diferencia': diferencia,
            'razon': razon,
            'comparable': False,
            'por_departamento_posible': False,
            'motivo_sin_departamentos_osm': 'Solo %d de %d elementos OSM tiene addr:state; no se usan nombres ni coordenadas de MinCultura para emparejar.' % (con_state, total_osm),
            'motivos': [
                'MinCultura agrega registros o entidades museales; OpenStreetMap cuenta elementos del mapa que pueden estar duplicados o incompletos.',
                'Las fechas son distintas: MinCultura se consulto el ' + fecha_consulta + '; el PBF local es del ' + osm_doc['fecha_pbf'] + '.',
                'La comparacion se hace solo con totales nacionales; no se publican filas fusionadas.',
            ],
        },
        'metodo': {
            'red': {
                'sin_red': True,
                'mincultura': entrada.get('mincultura', 'agregado existente sin red'),
                'osm': entrada.get('osm', 'PBF local con pyosmium, sin red'),
                'metadatos_descargados': False,
                'consulta_metadatos': 'No se consulta el documento de metadatos de datos.gov.co; la ficha de fuente y licencia es la historica del %s.' % FECHA_FICHA,
            },
            'licencias': {
                'separacion': 'Archivos separados por licencia: MinCultura en CC BY-SA 4.0 y OpenStreetMap en ODbL 1.0.',
                'comparacion': 'Comparacion solo en memoria y solo de conteos agregados; no se redistribuye una base fusionada.',
                'base_fusionada_publicada': False,
                'mincultura_comprobada': 'Ficha historica validada en cada ejecucion: licencia_id, nombre de licencia y atribucion institucional.',
                'osm_comprobada': osm_doc.get('licencia_comprobada_origen', 'registro historico del %s' % FECHA_FICHA),
            },
            'privacidad': {
                'consulta_mincultura': 'Agregado en el servidor con $select y $group de departamento, municipio, tipo_lugar y count(*).',
                'coordenadas_descargadas': False,
                'nombres_descargados': False,
                'nombres_osm_leidos': False,
                'valores_etiquetas_osm_leidos': list(ETIQUETAS_SELECCION),
                'otros_valores_osm_leidos': False,
                'duplicados_por_nombre_medidos': False,
                'sitios_arqueologicos_descargados': False,
                'metadatos_descargados': False,
                'metadatos_personales_guardados': False,
                'apertura_inferida': False,
                'obras_o_imagenes': False,
            },
            'mincultura': {
                'paginado': bool(mc_doc.get('paginado', False)),
                'limite_pagina': LIMITE_PAGINA,
                'solo_agregados': True,
            },
            'osm': {
                'lectura': 'pyosmium SimpleHandler con locations=False; no se resuelven vias ni relaciones.',
                'etiquetas': ['tourism=museum', 'amenity=museum'],
                'claves_vigiladas': list(CLAVES_VIGILADAS),
                'faltantes': 'Conteo de presencia de claves; opening_hours se cuenta sin interpretar.',
                'nombres': 'No se leen nombres ni valores de etiquetas, asi que no se miden duplicados por nombre.',
            },
        },
        'limitaciones': limitaciones_comunes(osm_doc),
    }


def date_iso(valor):
    return str(valor) if valor else ''


def escribir_json(ruta, doc):
    os.makedirs(os.path.dirname(os.path.abspath(ruta)), exist_ok=True)
    tmp = ruta + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, ruta)


def autoprueba():
    """Autopruebas puras sin red, sin PBF y sin pyosmium."""
    url = url_agregado()
    decoded = urllib.parse.unquote(url)
    resultado = {}
    resultado['url_consulta'] = url
    ficha = ficha_mincultura()
    resultado['ficha_historica'] = ficha
    resultado['consulta_agregada'] = all([
        '$select=' + SELECT_MC in decoded,
        '$where=' + WHERE_MC in decoded,
        '$group=' + GROUP_MC in decoded,
        '$limit=' + str(LIMITE_PAGINA) in decoded,
    ])
    prohibidos = ['latitud', 'longitud', 'coordenadas', 'nombre_del_lugar', 'divipola', 'descripci_n', 'direcci_n_f_sica', 'Sitio Arqueol']
    resultado['solo_columnas_permitidas'] = all(p not in decoded for p in prohibidos)

    # Ficha historica: sin descarga de metadatos y con la licencia institucional comprobada.
    resultado['sin_descarga_de_metadatos'] = all([
        not any(k.startswith('URL_') and 'meta' in k.lower() for k in globals()),
        not any('metadatos' in k.lower() for k in globals()),
        ficha['licencia_comprobada_fecha'] == FECHA_FICHA,
        not any(p in k for k in ficha for p in ('metadato', 'contact', 'owner', 'rows')),
    ])

    base = [
        {'departamento': 'A', 'municipio': 'M', 'tipo_lugar': CATEGORIA, 'museos': '2'},
        {'departamento': 'A', 'municipio': 'N', 'tipo_lugar': CATEGORIA, 'museos': 1},
        {'departamento': 'B', 'municipio': 'P', 'tipo_lugar': CATEGORIA, 'museos': 3},
    ]
    limpias = normalizar_filas(base)
    res = resumen_mincultura(limpias)
    resultado['suma_agregados'] = res['total'] == 6 and res['filas'] == 3 and res['departamentos'] == 2 and res['departamentos_con_registro'] == 2 and res['sin_regionalizar'] == 0

    def falla(filas, texto):
        try:
            normalizar_filas(filas)
        except ValueError as exc:
            return texto in str(exc)
        return False

    resultado['rechaza_columnas_prohibidas'] = all([
        falla([dict(base[0], nombre_del_lugar='X')], 'columna inesperada'),
        falla([dict(base[0], latitud=4.6)], 'columna inesperada'),
        falla([dict(base[0], longitud=-74.0)], 'columna inesperada'),
        falla([dict(base[0], coordenadas='x')], 'columna inesperada'),
        falla([dict(base[0], museos='2.5')], 'conteo no entero'),
        falla([dict(base[0], museos=0)], 'conteo no positivo'),
    ])
    resultado['rechaza_sitio_arqueologico'] = falla([dict(base[0], tipo_lugar='Sitio Arqueológico')], 'categoria no permitida')

    def falla_ficha(cambios, texto):
        try:
            ficha_mincultura(dict(cambios))
        except SystemExit as exc:
            return texto in str(exc)
        return False

    # Comprobacion de licencia que se mantiene, ahora sobre la ficha o el agregado existente.
    resultado['rechaza_ficha_sin_licencia'] = all([
        falla_ficha({'licencia_id': 'OTRA'}, 'no es la esperada'),
        falla_ficha({'licencia': 'CC BY-NC 4.0'}, 'no es la esperada'),
        falla_ficha({'licencia_nombre_api': 'Open Data'}, 'no es la esperada'),
        falla_ficha({'atribucion': 'Otra entidad'}, 'no coincide'),
        falla_ficha({'licencia_comprobada': False}, 'no declara'),
    ])

    regs = [
        {
            'tipo': 'n', 'turismo': True, 'amenity': False,
            'claves': ['tourism', 'name', 'museum', 'addr:city', 'addr:state', 'website', 'opening_hours', 'wheelchair', 'wikidata', 'operator', 'fee'],
        },
        {'tipo': 'w', 'turismo': True, 'amenity': False, 'claves': ['tourism']},
    ]
    osm = resumir_osm(regs)
    f = osm['faltantes']
    resultado['conteo_faltantes'] = (
        osm['total_elementos'] == 2 and
        osm['por_tipo_elemento'] == {'nodo': 1, 'via': 1, 'relacion': 0} and
        osm['por_etiqueta'] == {'tourism=museum': 2, 'amenity=museum': 0} and
        f['sin_nombre'] == 1 and f['con_nombre'] == 1 and
        f['sin_tipo_museo'] == 1 and f['con_tipo_museo'] == 1 and
        f['sin_direccion'] == 1 and f['sin_sitio_web'] == 1 and
        f['sin_etiqueta_horario'] == 1 and f['con_etiqueta_horario'] == 1 and
        f['sin_accesibilidad'] == 1 and f['sin_identificador_externo'] == 1 and
        f['sin_operador'] == 1 and f['sin_tarifa'] == 1 and
        f['sin_addr_state'] == 1 and f['con_addr_state'] == 1
    )

    def falla_osm(lista, texto):
        try:
            resumir_osm(lista)
        except ValueError as exc:
            return texto in str(exc)
        return False

    # Nombres: solo presencia de la clave name; un registro con nombre o con valores se rechaza.
    resultado['sin_nombres'] = all([
        osm['privacidad']['nombres_leidos'] is False,
        osm['privacidad']['otros_valores_leidos'] is False,
        osm['privacidad']['duplicados_por_nombre_medidos'] is False,
        'duplicados' not in osm,
        falla_osm([dict(regs[0], nombre='Museo Uno')], 'campos no permitidos'),
        falla_osm([dict(regs[0], claves=['tourism', 'contact:phone'])], 'no vigilada'),
        falla_osm([dict(regs[0], nombre='Museo Uno'), dict(regs[1], nombre='Museo Uno')], 'campos no permitidos'),
    ])

    # Sin red: cualquier conexion aborta antes de abrirse. Es el valor por defecto
    # del modulo, asi que el modo estandar no depende de ningun argumento.
    try:
        pedir_json('https://example.invalid/nunca')
        rechazada = False
    except SystemExit as exc:
        rechazada = 'Conexion no permitida' in str(exc)
    resultado['sin_red_rechaza_conexion'] = RED_PERMITIDA is False and rechazada

    # Clasificacion por comprobacion de presencia sobre la lista fija: no itera
    # la lista de etiquetas ni lee valores fuera de tourism y amenity.
    clasificado = clasificar_etiquetas({'tourism': 'museum', 'name': 'X', 'contact:phone': '123', 'addr:street': 'Calle 1'})
    resultado['solo_claves_vigiladas'] = all([
        clasificado == {'turismo': True, 'amenity': False, 'claves': ['tourism', 'name', 'addr:street']},
        clasificar_etiquetas({'amenity': 'museum', 'addr:city': 'Y'}) == {'turismo': False, 'amenity': True, 'claves': ['amenity', 'addr:city']},
        clasificar_etiquetas({'tourism': 'attraction', 'name': 'Z'}) is None,
        clasificar_etiquetas({'tourism': '', 'amenity': ''}) is None,
        clasificar_etiquetas({}) is None,
    ])

    inf = construir_informe(
        {
            'autor_institucional': AUTOR_MIN, 'atribucion': AUTOR_MIN,
            'licencia': LICENCIA_MIN, 'licencia_id': LICENCIA_ID_MIN,
            'licencia_comprobada': True, 'categoria': CATEGORIA,
            'total': 909, 'filas': 323, 'departamentos': 32,
            'departamentos_con_registro': 31, 'sin_regionalizar': 1,
            'url_consulta': url, 'fecha_consulta': '2027-01-01',
            'fecha_actualizacion_datos': '2027-01-01', 'paginado': False,
            'sha256_filas': sha256_filas(normalizar_filas(base)),
            'por_departamento': res['por_departamento'],
        },
        {
            'autor': AUTOR_OSM, 'atribucion': AUTOR_OSM + ', ' + LICENCIA_OSM,
            'licencia': LICENCIA_OSM, 'licencia_comprobada': True,
            'licencia_comprobada_fecha': FECHA_FICHA, 'licencia_comprobada_origen': 'registro historico',
            'fecha_pbf': '2026-12-30T21:21:26Z', 'archivo': 'co.osm.pbf',
            'bytes': 1, 'sha256': '0' * 64, 'total_elementos': 394,
            'por_tipo_elemento': osm['por_tipo_elemento'],
            'por_etiqueta': osm['por_etiqueta'], 'faltantes': f,
            'privacidad': osm['privacidad'], 'geometria': osm['geometria'],
        },
        '2027-01-01', '2027-01-01',
        {'mincultura': 'agregado existente sin red', 'osm': 'PBF local con pyosmium, sin red'},
    )
    comp = inf['comparacion']
    resultado['comparacion_simple'] = (
        comp['mincultura_total'] == 909 and comp['osm_total'] == 394 and
        comp['diferencia'] == 515 and abs(comp['razon'] - 909 / 394) < 1e-4 and
        comp['comparable'] is False and
        comp['motivo_sin_departamentos_osm'].startswith('Solo 1 de 394') and
        inf['metodo']['red']['sin_red'] is True and
        inf['metodo']['red']['metadatos_descargados'] is False and
        inf['metodo']['privacidad']['coordenadas_descargadas'] is False and
        inf['metodo']['privacidad']['nombres_descargados'] is False and
        inf['metodo']['privacidad']['nombres_osm_leidos'] is False and
        inf['metodo']['privacidad']['duplicados_por_nombre_medidos'] is False and
        inf['metodo']['privacidad']['metadatos_descargados'] is False and
        inf['metodo']['privacidad']['sitios_arqueologicos_descargados'] is False and
        inf['metodo']['privacidad']['apertura_inferida'] is False and
        inf['metodo']['privacidad']['obras_o_imagenes'] is False and
        'duplicados' not in inf['osm'] and
        inf['fuentes']['mincultura']['licencia_comprobada_fecha'] == FECHA_FICHA
    )
    return resultado


def main():
    global RED_PERMITIDA
    ap = argparse.ArgumentParser(allow_abbrev=False, description='Agregados de museos: MinCultura y OpenStreetMap')
    ap.add_argument('--pbf', default=PBF_POR_DEFECTO)
    ap.add_argument('--salida', default=None)
    ap.add_argument('--fecha-consulta', default=None)
    ap.add_argument('--solo-mincultura', action='store_true',
                    help='Unica consulta en linea: solo el agregado por departamento, municipio y categoria')
    ap.add_argument('--solo-osm', action='store_true')
    ap.add_argument('--usar-mincultura', default=None,
                    help='Lee un mincultura-museos.json existente en vez del agregado por defecto; nunca abre la red')
    ap.add_argument('--usar-osm', default=None,
                    help='Lee un osm-museos.json existente en vez del PBF; no abre conexiones')
    ap.add_argument('--sin-red', action='store_true',
                    help='Compatibilidad: el modo estandar ya va sin red y esta opcion no cambia nada')
    ap.add_argument('--autoprueba', action='store_true')
    args = ap.parse_args()

    if args.autoprueba:
        print(json.dumps(autoprueba(), ensure_ascii=False, sort_keys=True))
        return

    if args.solo_mincultura and args.solo_osm:
        raise SystemExit('Use --solo-mincultura o --solo-osm, no los dos')
    if args.solo_mincultura and (args.sin_red or args.usar_mincultura):
        raise SystemExit('--solo-mincultura consulta la red; no se combina con --sin-red ni con --usar-mincultura')

    # Modo estandar sin red: solo --solo-mincultura (el agregado explicito) abre
    # conexiones. En cualquier otro modo la conexion aborta antes de abrirse.
    sin_red = not args.solo_mincultura
    RED_PERMITIDA = not sin_red
    fecha_ejecucion = fecha_colombia()
    ruta_mc_por_defecto = os.path.join(DIR_SALIDA, 'mincultura-museos.json')
    ruta_mc = args.usar_mincultura or (None if args.solo_osm else ruta_mc_por_defecto)
    # Sin --fecha-consulta, reutilizar un agregado existente conserva su fecha de consulta.
    fecha_agregado = None
    if ruta_mc and os.path.exists(ruta_mc):
        with open(ruta_mc, encoding='utf-8') as f:
            fecha_agregado = json.load(f).get('fecha_consulta')
    fecha_consulta = args.fecha_consulta or fecha_agregado or fecha_colombia()

    if args.solo_osm:
        salida = args.salida or os.path.join(DIR_SALIDA, 'osm-museos.json')
        osm_doc = leer_osm(args.pbf, fecha_consulta)
        escribir_json(salida, osm_doc)
        print(json.dumps({'modo': 'solo_osm', 'salida': salida, 'total_elementos': osm_doc['total_elementos'], 'fecha_consulta': fecha_consulta}, ensure_ascii=False))
        return

    if args.solo_mincultura:
        salida = args.salida or os.path.join(DIR_SALIDA, 'mincultura-museos.json')
        mc_doc, _, _ = obtener_mincultura(fecha_consulta)
        escribir_json(salida, mc_doc)
        print(json.dumps({'modo': 'solo_mincultura', 'salida': salida, 'total': mc_doc['total'], 'filas': mc_doc['filas'], 'fecha_consulta': fecha_consulta}, ensure_ascii=False))
        return

    salida_informe = args.salida or os.path.join(DIR_SALIDA, 'informe.json')
    dir_datos = os.path.dirname(os.path.abspath(salida_informe))
    # Sin --usar-mincultura se revalida el agregado por defecto del repositorio.
    mc_doc = cargar_mincultura_existente(ruta_mc)
    origen_mc = 'agregado existente %s, sin red' % os.path.basename(ruta_mc)

    if args.usar_osm:
        osm_doc = cargar_osm_existente(args.usar_osm)
        origen_osm = 'agregado existente %s, sin PBF ni red' % os.path.basename(args.usar_osm)
    else:
        osm_doc = leer_osm(args.pbf, fecha_consulta)
        escribir_json(os.path.join(dir_datos, 'osm-museos.json'), osm_doc)
        origen_osm = 'PBF local %s con pyosmium locations=False' % osm_doc['archivo']
    informe = construir_informe(mc_doc, osm_doc, fecha_consulta, fecha_ejecucion, {
        'mincultura': origen_mc, 'osm': origen_osm,
    })
    escribir_json(salida_informe, informe)
    print(json.dumps({
        'modo': 'completo',
        'sin_red': sin_red,
        'salida': salida_informe,
        'mincultura_total': informe['mincultura']['total'],
        'osm_total': informe['osm']['total_elementos'],
        'fecha_consulta': fecha_consulta,
        'fecha_ejecucion': fecha_ejecucion,
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
