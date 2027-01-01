#!/usr/bin/env python3
"""Cuenta paraderos y estaciones de transporte público del PBF local de OpenStreetMap.

Uso (rutas relativas a la raíz del repositorio o variables de entorno; el script
no guarda rutas absolutas):

  python scripts/paraderos/osm_paraderos.py "$PBF" scripts/paraderos/datos/paraderos-osm.json \
      [--espera-sha256 HEX]

Lee el PBF indicado en modo de solo lectura, sin descargar nada de la red. No usa
GTFS ni otras fuentes. Selecciona solo etiquetas de transporte con una lista
explícita de claves (`TAG_KEYS`): de cada objeto pide con `get` únicamente esas
claves y nunca recorre su lista de etiquetas. Los valores ajenos no se copian a
objetos de Python ni se publican. Un valor que no sea texto se rechaza con
`DatoInvalido`. La salida
contiene únicamente agregados, metadatos de fuente, fechas, licencia ODbL 1.0 y
sumas de comprobación.

Además de la fecha de modificación del archivo (mtime), registra la fecha de
replicación, la secuencia y la URL de replicación que trae la cabecera del PBF
(`osmosis_replication_*`): indican el momento del estado de OpenStreetMap que
contiene el extracto y quién lo distribuye.

La clasificación de estado es conservadora: solo una etiqueta explícita de obra,
cierre o apertura cambia el estado. La ausencia de etiquetas deja el objeto como
`sin_confirmar`; una fecha de apertura (`opening_date` o `start_date`) se cuenta
aparte y nunca se interpreta como apertura ni como servicio. `fecha_extraccion`
es siempre la hora real del reloj UTC al empezar el recorrido; no hay opción para
fijarla a mano.

En `stop_areas`, `lugares` es el número de grupos `stop_area` con miembros
reconocidos más los elementos sueltos: una cota de objetos de OpenStreetMap, no un
conteo de paradas físicas ni de paradas abiertas o en servicio. El estado de cada
objeto se cuenta aparte en `por_estado` y `lugares` no lo resume.

Convención de nombres: las claves del JSON, los valores enumerados y los
identificadores de código van en minúsculas y sin tilde (`estacion`, `tranvia`,
`por_estado`) para que sean identificadores estables; la prosa lleva las tildes
del español.
"""
import argparse
import hashlib
import json
import os
import re
import sys
import time
from collections import Counter
from datetime import datetime, timezone

# Claves que se leen del PBF. No incluye nombre, contacto, dirección, ref, ni
# coordenadas: la selección es explícita y la salida no puede contener datos
# individuales.
TAG_KEYS = (
    'highway',
    'public_transport',
    'railway',
    'aerialway',
    'amenity',
    'station',
    'subway',
    'tram',
    'bus',
    'metro',
    'light_rail',
    'train',
    'funicular',
    'monorail',
    'construction',
    'construction:railway',
    'construction:public_transport',
    'construction:highway',
    'construction:aerialway',
    'disused',
    'disused:railway',
    'disused:public_transport',
    'disused:highway',
    'disused:aerialway',
    'abandoned',
    'abandoned:railway',
    'abandoned:public_transport',
    'abandoned:highway',
    'abandoned:aerialway',
    'proposed',
    'proposed:railway',
    'proposed:public_transport',
    'proposed:highway',
    'proposed:aerialway',
    'operational_status',
    'closed',
    'opening_date',
    'start_date',
    'type',
)

PREFIJOS = ('construction', 'disused', 'abandoned', 'proposed')
VALORES_PARADA = ('station', 'halt', 'tram_stop', 'platform', 'stop_position')

SISTEMAS = (
    'bus_estacion',
    'bus_paradero',
    'metro',
    'tranvia',
    'tren',
    'cable',
    'funicular',
    'monorail',
    'desconocido',
    'mixto',
)
TIPOS = ('estacion', 'plataforma', 'parada', 'otro')
ESTADOS = ('en_servicio', 'en_obra', 'cerrado', 'propuesto', 'en_conflicto', 'sin_confirmar')
ROLES = ('stop', 'platform', 'station', 'otro')
ETIQUETAS_CONTADAS = (
    'highway=bus_stop',
    'public_transport=platform',
    'public_transport=stop_position',
    'public_transport=station',
    'railway=station',
    'railway=halt',
    'railway=tram_stop',
    'station=subway',
    'station=light_rail',
    'station=train',
    'station=funicular',
    'amenity=bus_station',
    'aerialway=station',
    'estado_obra_explicito',
    'estado_cerrado_explicito',
    'estado_propuesto_explicito',
    'estado_servicio_explicito',
)

FUENTE = {
    'fuente': 'OpenStreetMap, extracto de Colombia distribuido por Geofabrik (co.osm.pbf)',
    'url': 'https://www.openstreetmap.org/copyright',
    'autor': 'OpenStreetMap contributors',
    'atribucion': '© OpenStreetMap contributors',
    'licencia': 'ODbL 1.0',
    'licencia_url': 'https://www.openstreetmap.org/copyright',
    'filtro': 'paraderos, estaciones y plataformas de bus, metro, tranvia, tren y cable',
}

# Campos de la cabecera del PBF que se copian tal cual (osmosis_replication_*).
CAMPOS_REPLICACION = (
    ('fecha_replicacion', 'osmosis_replication_timestamp'),
    ('replicacion_secuencia', 'osmosis_replication_sequence_number'),
    ('replicacion_url', 'osmosis_replication_base_url'),
)
FECHA_RE = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$')

CAMPOS_CONTENIDO = (
    'filtro',
    'totales',
    'por_sistema',
    'por_tipo',
    'por_estado',
    'stop_areas',
    'fechas_declaradas',
    'etiquetas',
)


class DatoInvalido(Exception):
    """El PBF, los argumentos o una etiqueta no cumplen el formato esperado."""


def valores(tags, clave):
    """Devuelve el conjunto de valores separados por punto y coma de una clave."""
    bruto = tags.get(clave)
    if not bruto:
        return set()
    return {v.strip().lower() for v in bruto.split(';') if v.strip()}


def leer_etiquetas(etiquetas):
    """Copia solo las claves de TAG_KEYS con get dirigido; nunca recorre la lista.

    `etiquetas` imita osmium.osm.TagList y solo se consulta con get(), así que los
    valores de las claves no listadas no se copian a objetos de Python ni a la salida. Un valor que no sea
    texto se rechaza con DatoInvalido, sin repetirlo en el mensaje.
    """
    tags = {}
    for clave in TAG_KEYS:
        valor = etiquetas.get(clave)
        if valor is None:
            continue
        if not isinstance(valor, str):
            raise DatoInvalido('valor no textual en la etiqueta %s (%s)' % (clave, type(valor).__name__))
        tags[clave] = valor
    return tags


def es_estacion(tags):
    if valores(tags, 'public_transport') & {'station'}:
        return True
    if tags.get('railway') in ('station', 'halt'):
        return True
    if tags.get('station') is not None:
        return True
    if tags.get('amenity') == 'bus_station':
        return True
    if tags.get('aerialway') == 'station':
        return True
    for p in PREFIJOS:
        if valores(tags, p + ':public_transport') & {'station'}:
            return True
        if tags.get(p + ':railway') in ('station', 'halt'):
            return True
        if tags.get(p + ':aerialway') == 'station':
            return True
    return False


def es_elemento(tags):
    """Decide si el objeto es un paradero, plataforma o estación de transporte."""
    es_ferry = tags.get('amenity') == 'ferry_terminal'
    if es_ferry and tags.get('station') is None and tags.get('railway') not in ('station', 'halt', 'tram_stop') and tags.get('aerialway') != 'station' and tags.get('highway') != 'bus_stop':
        return False
    if tags.get('highway') == 'bus_stop':
        return True
    if valores(tags, 'public_transport') & {'station', 'platform', 'stop_position'}:
        return True
    if tags.get('railway') in ('station', 'halt', 'tram_stop'):
        return True
    if tags.get('amenity') == 'bus_station':
        return True
    if tags.get('aerialway') == 'station':
        return True
    if tags.get('station') is not None:
        return not es_ferry
    for p in PREFIJOS:
        if valores(tags, p + ':public_transport') & {'station', 'platform', 'stop_position'}:
            return True
        if tags.get(p + ':railway') in VALORES_PARADA:
            return True
        if tags.get(p + ':highway') in ('bus_stop', 'platform'):
            return True
        if tags.get(p + ':aerialway') == 'station':
            return True
    if tags.get('railway') in ('construction', 'proposed', 'disused', 'abandoned'):
        if tags.get('station') is not None:
            return True
        if valores(tags, 'public_transport') & {'station', 'platform', 'stop_position'}:
            return True
    if tags.get('highway') == 'construction' and tags.get('construction') in ('bus_stop', 'platform'):
        return True
    return False


def tipo_elemento(tags):
    if es_estacion(tags):
        return 'estacion'
    if valores(tags, 'public_transport') & {'platform'}:
        return 'plataforma'
    if tags.get('railway') == 'platform':
        return 'plataforma'
    for p in PREFIJOS:
        if valores(tags, p + ':public_transport') & {'platform'}:
            return 'plataforma'
        if tags.get(p + ':railway') == 'platform' or tags.get(p + ':highway') == 'platform':
            return 'plataforma'
    if valores(tags, 'public_transport') & {'stop_position'}:
        return 'parada'
    if tags.get('highway') == 'bus_stop' or tags.get('railway') == 'tram_stop':
        return 'parada'
    for p in PREFIJOS:
        if valores(tags, p + ':public_transport') & {'stop_position'}:
            return 'parada'
        if tags.get(p + ':highway') == 'bus_stop' or tags.get(p + ':railway') in ('tram_stop', 'stop_position'):
            return 'parada'
    return 'otro'


def sistema_elemento(tags):
    """Deduce el sistema solo con etiquetas explícitas. Nunca adivina por nombre."""
    tipo = tipo_elemento(tags)
    modos = set()

    if tags.get('railway') == 'subway' or tags.get('station') == 'subway' or tags.get('subway') == 'yes' or tags.get('metro') == 'yes':
        modos.add('metro')
    if tags.get('railway') == 'tram_stop' or tags.get('station') == 'tram' or tags.get('tram') == 'yes' or tags.get('station') == 'light_rail' or tags.get('light_rail') == 'yes':
        modos.add('tranvia')
    if tags.get('station') == 'train' or tags.get('train') == 'yes':
        modos.add('tren')
    if tags.get('station') == 'funicular' or tags.get('funicular') == 'yes':
        modos.add('funicular')
    if tags.get('station') == 'monorail' or tags.get('monorail') == 'yes':
        modos.add('monorail')
    if tags.get('aerialway') == 'station' or tags.get('station') == 'aerialway':
        modos.add('cable')
    if tags.get('amenity') == 'bus_station' or tags.get('station') == 'bus':
        modos.add('bus_estacion')
    if tags.get('bus') == 'yes':
        modos.add('bus_estacion' if tipo == 'estacion' else 'bus_paradero')
    if tags.get('highway') == 'bus_stop':
        modos.add('bus_paradero')

    for p in PREFIJOS:
        pt = valores(tags, p + ':public_transport')
        r = tags.get(p + ':railway')
        h = tags.get(p + ':highway')
        a = tags.get(p + ':aerialway')
        if pt & {'station', 'platform', 'stop_position'} or r in VALORES_PARADA or h in ('bus_stop', 'platform') or a == 'station':
            if tags.get('station') == 'subway' or r == 'subway':
                modos.add('metro')
            elif tags.get('station') in ('tram', 'light_rail') or r == 'tram_stop':
                modos.add('tranvia')
            elif tags.get('station') == 'funicular':
                modos.add('funicular')
            elif tags.get('station') == 'aerialway' or a == 'station':
                modos.add('cable')
            elif h in ('bus_stop', 'platform') or tags.get('bus') == 'yes':
                modos.add('bus_paradero')
            elif r in ('station', 'halt') or tags.get('station') == 'train':
                modos.add('tren')

    if tags.get('railway') in ('station', 'halt') and not modos:
        modos.add('tren')
    if tags.get('railway') == 'tram_stop' and 'tranvia' not in modos:
        modos.add('tranvia')

    if not modos:
        return 'desconocido'
    if len(modos) == 1:
        return next(iter(modos))
    return 'mixto'


def marca_de_ciclo(tags, prefijo):
    """True si una clave `prefijo:*` describe parada, plataforma o estación."""
    if valores(tags, prefijo + ':public_transport') & {'station', 'platform', 'stop_position'}:
        return True
    if tags.get(prefijo + ':railway') in VALORES_PARADA:
        return True
    if tags.get(prefijo + ':highway') in ('bus_stop', 'platform'):
        return True
    return tags.get(prefijo + ':aerialway') == 'station'


def estado_elemento(tags):
    """Devuelve (estado, señales). Solo etiquetas explícitas; no deduce apertura."""
    senales = set()
    # Claves con prefijo de ciclo de vida: construction:*, disused:*, abandoned:*, proposed:*
    if marca_de_ciclo(tags, 'construction'):
        senales.add('en_obra')
    if marca_de_ciclo(tags, 'disused') or marca_de_ciclo(tags, 'abandoned'):
        senales.add('cerrado')
    if marca_de_ciclo(tags, 'proposed'):
        senales.add('propuesto')
    # Valores de ciclo en la clave principal
    if tags.get('railway') == 'construction' or tags.get('aerialway') == 'construction' or tags.get('public_transport') == 'construction':
        senales.add('en_obra')
    if tags.get('highway') == 'construction' and tags.get('construction') in ('bus_stop', 'platform'):
        senales.add('en_obra')
    if tags.get('railway') in ('disused', 'abandoned', 'razed') or tags.get('aerialway') in ('disused', 'abandoned'):
        senales.add('cerrado')
    if tags.get('railway') == 'proposed' or tags.get('aerialway') == 'proposed':
        senales.add('propuesto')
    # Claves simples de ciclo y estado operativo
    if tags.get('construction') not in (None, 'no', 'false'):
        senales.add('en_obra')
    if tags.get('disused') not in (None, 'no', 'false') or tags.get('abandoned') not in (None, 'no', 'false'):
        senales.add('cerrado')
    if tags.get('operational_status') in ('closed', 'out_of_use', 'disused', 'abandoned') or tags.get('closed') == 'yes':
        senales.add('cerrado')
    if tags.get('operational_status') in ('open', 'operational', 'in_use'):
        senales.add('en_servicio')

    if not senales:
        return 'sin_confirmar', ()
    if len(senales) > 1:
        return 'en_conflicto', tuple(sorted(senales))
    return next(iter(senales)), tuple(sorted(senales))


def normalizar_rol(rol):
    r = (rol or '').strip().lower()
    if r in ('stop', 'stop_entry_only', 'stop_exit_only'):
        return 'stop'
    if r == 'platform':
        return 'platform'
    if r == 'station':
        return 'station'
    return 'otro'


def agregar(elementos, stop_areas):
    """Construye solo agregados a partir de elementos y relaciones stop_area.

    `elementos`: lista de {'tipo_osm', 'id', 'tags'} ya filtrados o no por es_elemento.
    `stop_areas`: lista de {'id', 'miembros': [{'tipo', 'ref', 'rol'}]}.
    No guarda nombres ni identificadores en el resultado. `lugares` son los grupos
    `stop_area` con miembros reconocidos más los elementos sueltos: objetos de
    OpenStreetMap agrupados, no paradas físicas ni paradas abiertas o en servicio.
    """
    areas_por_id = {}
    miembro_en = {}
    for rel in stop_areas:
        rid = rel['id']
        if rid in areas_por_id:
            raise DatoInvalido('stop_area repetida: %r' % (rid,))
        areas_por_id[rid] = {}
        for m in rel.get('miembros', []):
            clave = (m['tipo'], m['ref'])
            roles = areas_por_id[rid].setdefault(clave, set())
            roles.add(normalizar_rol(m.get('rol')))
    for rid, miembros in areas_por_id.items():
        for clave in miembros:
            miembro_en.setdefault(clave, []).append(rid)
    for clave in miembro_en:
        miembro_en[clave].sort()

    total = 0
    por_sistema = {s: {'total': 0, 'por_tipo': {t: 0 for t in TIPOS}, 'por_estado': {e: 0 for e in ESTADOS}} for s in SISTEMAS}
    por_tipo = {t: 0 for t in TIPOS}
    por_estado = {e: 0 for e in ESTADOS}
    procesados = set()
    grupos = {}
    sueltos = 0
    en_area = 0
    en_varias = 0
    con_opening = 0
    con_start = 0
    conflictos_senales = Counter()
    etiquetas = Counter()
    ignorados = 0

    for el in elementos:
        tags = el.get('tags', {})
        if not es_elemento(tags):
            ignorados += 1
            continue
        clave = (el['tipo_osm'], el['id'])
        if clave in procesados:
            raise DatoInvalido('elemento repetido: %r' % (clave,))
        procesados.add(clave)
        tipo = tipo_elemento(tags)
        sistema = sistema_elemento(tags)
        estado, senales = estado_elemento(tags)
        if estado == 'en_conflicto':
            conflictos_senales['+'.join(senales)] += 1
        if tags.get('opening_date'):
            con_opening += 1
        if tags.get('start_date'):
            con_start += 1
        for nombre, clave_tag, valor_tag in (
            ('highway=bus_stop', 'highway', 'bus_stop'),
            ('railway=station', 'railway', 'station'),
            ('railway=halt', 'railway', 'halt'),
            ('railway=tram_stop', 'railway', 'tram_stop'),
            ('station=subway', 'station', 'subway'),
            ('station=light_rail', 'station', 'light_rail'),
            ('station=train', 'station', 'train'),
            ('station=funicular', 'station', 'funicular'),
            ('amenity=bus_station', 'amenity', 'bus_station'),
            ('aerialway=station', 'aerialway', 'station'),
        ):
            if tags.get(clave_tag) == valor_tag:
                etiquetas[nombre] += 1
        for nombre, clave_pt in (
            ('public_transport=platform', 'platform'),
            ('public_transport=stop_position', 'stop_position'),
            ('public_transport=station', 'station'),
        ):
            if clave_pt in valores(tags, 'public_transport'):
                etiquetas[nombre] += 1
        if estado == 'en_obra':
            etiquetas['estado_obra_explicito'] += 1
        if estado == 'cerrado':
            etiquetas['estado_cerrado_explicito'] += 1
        if estado == 'propuesto':
            etiquetas['estado_propuesto_explicito'] += 1
        if estado == 'en_servicio':
            etiquetas['estado_servicio_explicito'] += 1

        total += 1
        por_tipo[tipo] += 1
        por_estado[estado] += 1
        por_sistema[sistema]['total'] += 1
        por_sistema[sistema]['por_tipo'][tipo] += 1
        por_sistema[sistema]['por_estado'][estado] += 1

        destinos = miembro_en.get(clave, [])
        if destinos:
            en_area += 1
            if len(destinos) > 1:
                en_varias += 1
            asignada = destinos[0]
            g = grupos.setdefault(asignada, {'elementos': 0, 'plataformas': 0, 'sistemas': set(), 'por_tipo': {t: 0 for t in TIPOS}})
            g['elementos'] += 1
            g['por_tipo'][tipo] += 1
            if tipo == 'plataforma':
                g['plataformas'] += 1
            g['sistemas'].add(sistema)
        else:
            sueltos += 1

    roles_reconocidos = {r: 0 for r in ROLES}
    miembros_totales = 0
    miembros_reconocidos = 0
    areas_con_sistema = {s: 0 for s in SISTEMAS}
    areas_mixtas = 0
    areas_conocidas = set(SISTEMAS) - {'desconocido', 'mixto'}
    for rid, miembros in areas_por_id.items():
        miembros_totales += len(miembros)
        for clave, roles in miembros.items():
            if clave in procesados:
                miembros_reconocidos += 1
                for rol in roles:
                    roles_reconocidos[rol] += 1
        g = grupos.get(rid)
        if g:
            for s in g['sistemas']:
                areas_con_sistema[s] += 1
            if len(g['sistemas'] & areas_conocidas) > 1:
                areas_mixtas += 1

    grupos_con_miembros = len(grupos)
    lugares = grupos_con_miembros + sueltos
    if en_area + sueltos != total:
        raise DatoInvalido('conteo de elementos inconsistente')
    if sum(g['elementos'] for g in grupos.values()) != en_area:
        raise DatoInvalido('conteo de grupos inconsistente')

    tamanos = Counter()
    for g in grupos.values():
        n = g['elementos']
        if n == 1:
            tamanos['1'] += 1
        elif n <= 3:
            tamanos['2_3'] += 1
        elif n <= 7:
            tamanos['4_7'] += 1
        else:
            tamanos['8_mas'] += 1

    stop_areas_res = {
        'relaciones_stop_area': len(areas_por_id),
        'grupos_con_miembros': grupos_con_miembros,
        'grupos_sin_miembros_reconocidos': len(areas_por_id) - grupos_con_miembros,
        'lugares': lugares,
        'elementos_totales': total,
        'elementos_en_stop_area': en_area,
        'elementos_sueltos': sueltos,
        'elementos_en_varios_stop_areas': en_varias,
        'miembros_declarados': miembros_totales,
        'miembros_reconocidos': miembros_reconocidos,
        'miembros_no_reconocidos': miembros_totales - miembros_reconocidos,
        'miembros_por_rol': roles_reconocidos,
        'plataformas_totales': por_tipo['plataforma'],
        'plataformas_en_stop_area': sum(g['plataformas'] for g in grupos.values()),
        'plataformas_sueltas': por_tipo['plataforma'] - sum(g['plataformas'] for g in grupos.values()),
        'grupos_por_tamano': {k: tamanos.get(k, 0) for k in ('1', '2_3', '4_7', '8_mas')},
        'grupos_por_sistema': areas_con_sistema,
        'grupos_mixtos': areas_mixtas,
        'duplicados_agrupados': miembros_reconocidos - en_area,
    }

    return {
        'totales': {'elementos': total, 'ignorados': ignorados},
        'por_sistema': por_sistema,
        'por_tipo': por_tipo,
        'por_estado': por_estado,
        'fechas_declaradas': {
            'elementos_con_opening_date': con_opening,
            'elementos_con_start_date': con_start,
            'nota': 'las fechas se cuentan aparte y nunca cambian el estado ni prueban apertura',
        },
        'etiquetas': {k: etiquetas.get(k, 0) for k in sorted(ETIQUETAS_CONTADAS)},
        'conflictos_senales': {k: conflictos_senales[k] for k in sorted(conflictos_senales)},
        'stop_areas': stop_areas_res,
    }


def sha256_archivo(ruta):
    digest = hashlib.sha256()
    with open(ruta, 'rb') as archivo:
        for bloque in iter(lambda: archivo.read(1 << 20), b''):
            digest.update(bloque)
    return digest.hexdigest()


def version_pyosmium(osmium):
    from importlib import metadata
    try:
        return metadata.version('osmium')
    except Exception:
        return getattr(osmium, '__version__', None) or 'desconocida'


def calcular_contenido_sha256(documento):
    contenido = {k: documento[k] for k in CAMPOS_CONTENIDO}
    canonico = json.dumps(contenido, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    return hashlib.sha256(canonico.encode('utf-8')).hexdigest()


def cargar_osmium():
    try:
        import osmium
    except Exception as error:
        raise DatoInvalido('falta pyosmium (paquete osmium): %s' % error)
    return osmium


def fecha_utc(epoch):
    """Fecha ISO 8601 en UTC (AAAA-MM-DDTHH:MM:SSZ) a partir de un tiempo Unix."""
    return datetime.fromtimestamp(int(epoch), timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def leer_cabecera(ruta_pbf, osmium=None):
    """Devuelve los campos de replicación de la cabecera del PBF.

    Solo lee la cabecera, sin recorrer objetos. Una cabecera sin el campo o con
    un formato inesperado deja `None`; un archivo que no es un PBF válido lanza
    DatoInvalido. Nunca guarda la ruta completa, solo el nombre del archivo.
    """
    if osmium is None:
        osmium = cargar_osmium()
    bruto = {}
    try:
        lector = osmium.io.Reader(ruta_pbf)
        try:
            cabecera = lector.header()
            for campo, clave in CAMPOS_REPLICACION:
                bruto[campo] = cabecera.get(clave) or None
        finally:
            lector.close()
    except DatoInvalido:
        raise
    except Exception as error:
        raise DatoInvalido('no se pudo leer la cabecera del PBF: %s' % error)

    fecha = bruto.get('fecha_replicacion')
    secuencia = bruto.get('replicacion_secuencia')
    url = bruto.get('replicacion_url')
    return {
        'fecha_replicacion': fecha if isinstance(fecha, str) and FECHA_RE.match(fecha) else None,
        'replicacion_secuencia': int(secuencia) if isinstance(secuencia, str) and secuencia.isdigit() else None,
        'replicacion_url': url if isinstance(url, str) and url.startswith('https://') else None,
    }


def escanear(ruta_pbf):
    """Devuelve (elementos, stop_areas) leyendo el PBF por filtros C++.

    No usa localizaciones ni geometrías. De cada objeto solo se piden con get las
    claves de TAG_KEYS (ver leer_etiquetas): su lista de etiquetas nunca se recorre
    y los valores ajenos no se copian a objetos de Python ni a la salida.
    """
    osmium = cargar_osmium()
    from osmium.filter import EntityFilter, KeyFilter
    from osmium.osm import osm_entity_bits

    stop_areas = []
    elementos = []
    fp_rel = (osmium.FileProcessor(ruta_pbf)
              .with_filter(KeyFilter(*TAG_KEYS))
              .with_filter(EntityFilter(osm_entity_bits.RELATION)))
    for r in fp_rel:
        tags = leer_etiquetas(r.tags)
        if tags.get('type') == 'public_transport' and tags.get('public_transport') == 'stop_area':
            miembros = []
            for m in r.members:
                tipo = {'n': 'node', 'w': 'way', 'r': 'relation'}.get(m.type)
                if tipo is None:
                    continue
                miembros.append({'tipo': tipo, 'ref': m.ref, 'rol': m.role})
            stop_areas.append({'id': r.id, 'miembros': miembros})
        elif es_elemento(tags):
            tags.pop('type', None)
            elementos.append({'tipo_osm': 'relation', 'id': r.id, 'tags': tags})

    fp_nw = (osmium.FileProcessor(ruta_pbf)
             .with_filter(KeyFilter(*TAG_KEYS))
             .with_filter(EntityFilter(osm_entity_bits.NODE | osm_entity_bits.WAY)))
    for o in fp_nw:
        tags = leer_etiquetas(o.tags)
        if not es_elemento(tags):
            continue
        tipo = 'node' if isinstance(o, osmium.osm.Node) else 'way'
        elementos.append({'tipo_osm': tipo, 'id': o.id, 'tags': tags})
    return elementos, stop_areas


def main(argv=None):
    analizador = argparse.ArgumentParser(description='Cuenta paraderos y estaciones de transporte público desde un PBF local de OpenStreetMap. Escribe solo agregados con licencia ODbL 1.0.')
    analizador.add_argument('pbf', nargs='?', help='ruta al archivo co.osm.pbf local de solo lectura')
    analizador.add_argument('salida', nargs='?', help='ruta del JSON de agregados')
    analizador.add_argument('--espera-sha256', dest='espera', default=None, help='SHA-256 esperado del PBF; si no coincide, falla antes de leerlo')
    args = analizador.parse_args(argv)

    if not args.pbf or not args.salida:
        analizador.print_usage(sys.stderr)
        print('error: faltan las rutas del PBF y de la salida', file=sys.stderr)
        return 2
    if not os.path.isfile(args.pbf):
        print('error: no existe el PBF: %s' % args.pbf, file=sys.stderr)
        return 1
    carpeta = os.path.dirname(os.path.abspath(args.salida))
    if not os.path.isdir(carpeta):
        print('error: no existe la carpeta de salida: %s' % carpeta, file=sys.stderr)
        return 1
    if args.espera is not None:
        espera = args.espera.strip().lower()
        if len(espera) != 64 or any(c not in '0123456789abcdef' for c in espera):
            print('error: --espera-sha256 no es un SHA-256 hexadecimal válido', file=sys.stderr)
            return 1

    inicio = time.time()
    sha = sha256_archivo(args.pbf)
    if args.espera is not None and sha != espera:
        print('error: el SHA-256 del PBF no coincide: %s != %s' % (sha, espera), file=sys.stderr)
        return 1
    bytes_pbf = os.path.getsize(args.pbf)
    # Hora real del reloj UTC al empezar la extracción; no se puede fijar a mano.
    fecha_extraccion = fecha_utc(inicio)
    try:
        osmium = cargar_osmium()
        cabecera = leer_cabecera(args.pbf, osmium)
        elementos, stop_areas = escanear(args.pbf)
        version = version_pyosmium(osmium)
        agregados = agregar(elementos, stop_areas)
    except DatoInvalido as error:
        print('error: %s' % error, file=sys.stderr)
        return 1

    documento = {
        'fuente': FUENTE['fuente'],
        'url': FUENTE['url'],
        'autor': FUENTE['autor'],
        'atribucion': FUENTE['atribucion'],
        'licencia': FUENTE['licencia'],
        'licencia_url': FUENTE['licencia_url'],
        'filtro': FUENTE['filtro'],
        'fecha_extraccion': fecha_extraccion,
        'fecha_archivo': fecha_utc(os.path.getmtime(args.pbf)),
        'fecha_replicacion': cabecera['fecha_replicacion'],
        'replicacion_secuencia': cabecera['replicacion_secuencia'],
        'replicacion_url': cabecera['replicacion_url'],
        'archivo_origen': os.path.basename(args.pbf),
        'archivo_origen_bytes': bytes_pbf,
        'archivo_origen_sha256': sha,
        'pyosmium_version': version,
        'duracion_segundos': round(time.time() - inicio, 1),
        'totales': agregados['totales'],
        'por_sistema': agregados['por_sistema'],
        'por_tipo': agregados['por_tipo'],
        'por_estado': agregados['por_estado'],
        'fechas_declaradas': agregados['fechas_declaradas'],
        'etiquetas': agregados['etiquetas'],
        'conflictos_senales': agregados['conflictos_senales'],
        'stop_areas': agregados['stop_areas'],
    }
    documento['contenido_sha256'] = calcular_contenido_sha256(documento)
    with open(args.salida, 'w', encoding='utf-8') as archivo:
        json.dump(documento, archivo, ensure_ascii=False, indent=2, sort_keys=True)
        archivo.write('\n')
    print('escrito %s: %d elementos, %d stop_area, %d lugares' % (
        args.salida, documento['totales']['elementos'], documento['stop_areas']['relaciones_stop_area'], documento['stop_areas']['lugares']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
