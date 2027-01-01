#!/usr/bin/env python3
"""Informe reproducible de espacios culturales: MinCultura te39-v28f y OSM.

Compara las dos fuentes solo en memoria y escribe únicamente resultados
agregados. No redistribuye una base fusionada ni descarga campos de contacto,
descripción o dirección. Campos excluidos: descripci_n y direcci_n_f_sica
(Descripción y dirección física). Del documento de metadatos de datos.gov.co
no se consulta nada: la fuente, la licencia y la atribución de MinCultura se
toman de una lista blanca histórica verificada en el informe existente o en
la caché, con fecha explícita y como determinación manual; no se hace una
comprobación actual automática ni se descargan contactos, propietarios o
correos.

Reproducibilidad: el informe guarda el SHA256 de las columnas seleccionadas de
MinCultura y del PBF local. Con --cache se guarda una copia temporal, fuera
del repositorio, con solo esas columnas y los metadatos de licencia en lista
blanca; con --offline se reutiliza sin red tras comprobar su SHA256. La fuente
y la licencia de MinCultura son una determinación manual histórica con fecha.

Uso (desde la raíz del repositorio; Python 3.9 o superior y pyosmium):
  python scripts/cultura/informe.py --pbf co.osm.pbf --salida scripts/cultura/informe.json
  python scripts/cultura/informe.py --solo-entradas
  python scripts/cultura/informe.py --offline --pbf co.osm.pbf
"""
import argparse
import collections
import datetime
import json
import math
import os
import re
import sys
import tempfile
import urllib.parse
import urllib.request

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nucleo  # noqa: E402

URL_DATASET = 'https://www.datos.gov.co/d/te39-v28f'
URL_API = 'https://www.datos.gov.co/resource/te39-v28f.json'
URL_OSM_COPYRIGHT = 'https://www.openstreetmap.org/copyright'
URL_OSM_DESCARGA = 'https://download.geofabrik.de/south-america/colombia.html'
URL_PNLEOB = 'https://bibliotecaeduardocarranza.gov.co/wp-content/uploads/2026/09/Plan-Nacional-de-Lectura-Escritura-Oralidad-y-Bibliotecas-PNLEOB-2026-2031.pdf'
DATASET = 'te39-v28f'

AUTOR_MIN = 'Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C.'
TIPOS_MC = ['Biblioteca', 'Casa de Cultura', 'Sala de Cine', 'Espacio para las Artes Escénicas']
CAMPOS_MC = [
    'tipo_lugar', 'divipola', 'departamento', 'municipio',
    'nombre_del_lugar', 'latitud', 'longitud', 'fuente',
]
WHERE_MC = "tipo_lugar in('Biblioteca','Casa de Cultura','Sala de Cine','Espacio para las Artes Escénicas')"
LIMITE_PAGINA = 1000
# Lista blanca de metadatos: solo campos institucionales y de licencia; sin
# contactos, propietarios ni correos. Incluye la determinación manual histórica.
CAMPOS_META = [
    'titulo', 'autor', 'atribucion', 'licencia', 'licencia_id', 'licencia_nombre_api',
    'licencia_comprobada', 'fecha_actualizacion_datos', 'rows_updated_at',
    'attribution_link', 'fecha_consulta', 'determinacion', 'fecha_determinacion',
    'origen_determinacion',
]
# Determinación manual histórica verificada en scripts/cultura/informe.json y
# en la caché local del 2027-01-01. No se consulta el documento completo de
# metadatos ni se hace una comprobación actual automática de MinCultura.
FECHA_DETERMINACION_MIN = '2027-01-01'
ORIGEN_DETERMINACION_MIN = 'lista blanca histórica verificada en el informe existente o la caché'
META_MIN_HISTORICA = {
    'titulo': 'Espacios de las Artes, las Culturas y los Saberes',
    'autor': AUTOR_MIN,
    'atribucion': AUTOR_MIN,
    'licencia': 'CC BY-SA 4.0',
    'licencia_id': 'CC_40_BY_SA',
    'licencia_nombre_api': 'Creative Commons Attribution | Share Alike 4.0 International',
    'licencia_comprobada': True,
    'fecha_actualizacion_datos': '2027-01-01',
    'rows_updated_at': 1798780733,
    'attribution_link': 'https://www.sinic.gov.co/',
    'fecha_consulta': FECHA_DETERMINACION_MIN,
    'determinacion': 'manual',
    'fecha_determinacion': FECHA_DETERMINACION_MIN,
    'origen_determinacion': ORIGEN_DETERMINACION_MIN,
}
TIPO_A_OSM = {
    'Biblioteca': 'biblioteca',
    'Casa de Cultura': 'casa_cultura',
    'Sala de Cine': 'cine',
    'Espacio para las Artes Escénicas': 'teatro',
}
CATEGORIAS_OSM = ['biblioteca', 'teatro', 'cine', 'centro_cultural', 'casa_cultura']
PRIORITARIOS = [
    ('Biblioteca Virgilio Barco', 'Biblioteca', r'virgilio\s+barco'),
    ('Biblioteca España', 'Biblioteca', r'biblioteca\s+espa|parque\s+biblioteca\s+espa'),
    ('Teatro Colón', 'Espacio para las Artes Escénicas', r'teatro\s+col[oó]n\b'),
    ('Teatro Heredia', 'Espacio para las Artes Escénicas', r'teatro\s+heredia|teatro\s+adolfo\s+mej[ií]a'),
    ('Teatro Jorge Eliécer Gaitán', 'Espacio para las Artes Escénicas', r'teatro.*gait[aá]n|gait[aá]n.*teatro'),
    ('Cinemateca de Bogotá', 'Sala de Cine', r'cinemateca.*(bogot|distrital)|cinemateca\s+de\s+bogot'),
]
PBF_POR_DEFECTO = os.path.expanduser('~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf')
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA_POR_DEFECTO = os.path.join(RAIZ, 'scripts', 'cultura', 'informe.json')
# Colombia no tiene horario de verano: la fecha de consulta va en hora local (UTC-5).
ZONA_COLOMBIA = datetime.timezone(datetime.timedelta(hours=-5), 'COT')
ESTADOS_MUESTRA = [
    'sospecha_centro_municipal',
    'coincidencia_corroborada',
    'punto_compartido',
    'cerca_mismo_tipo',
    'lejos_mismo_tipo',
    'sin_referencia',
]
CACHE_FILAS = 'mincultura-%s.json' % DATASET
CACHE_META = 'mincultura-%s.meta.json' % DATASET
CACHE_OSM = 'osm-licencia.json'
RE_FECHA = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def cache_por_defecto():
    return os.path.join(os.environ.get('TMPDIR') or tempfile.gettempdir(), 'cultura-186', 'cache')


def fecha_colombia(ts=None):
    momento = (
        datetime.datetime.now(ZONA_COLOMBIA) if ts is None
        else datetime.datetime.fromtimestamp(int(ts), ZONA_COLOMBIA)
    )
    return momento.strftime('%Y-%m-%d')


def pedir_json(url, timeout=120):
    req = urllib.request.Request(url, headers={'User-Agent': 'quyca-cultura/1.0 (analisis de datos abiertos)'})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def pedir_texto(url, timeout=60):
    req = urllib.request.Request(url, headers={'User-Agent': 'quyca-cultura/1.0 (analisis de datos abiertos)'})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode('utf-8', 'replace')


def citar(texto, safe='', encoding=None, errors=None):
    """Codifica un parámetro de consulta dejando comas y dos puntos legibles."""
    return urllib.parse.quote(texto, safe=safe + ',$:', encoding=encoding or 'utf-8', errors=errors or 'strict')


def url_consulta(offset=None):
    """URL de la consulta con selección explícita; sin paginación se documenta sola."""
    params = {'$select': ','.join(CAMPOS_MC), '$where': WHERE_MC, '$order': ':id'}
    if offset is not None:
        params['$limit'] = str(LIMITE_PAGINA)
        params['$offset'] = str(offset)
    return URL_API + '?' + urllib.parse.urlencode(params, quote_via=citar)


def validar_metadatos(meta):
    """Exige la licencia CC BY-SA 4.0 y la atribución institucional esperadas."""
    lic_id = meta.get('licencia_id')
    lic_nombre = meta.get('licencia_nombre_api') or ''
    atribucion = meta.get('atribucion') or ''
    if lic_id != 'CC_40_BY_SA' or 'Creative Commons Attribution' not in lic_nombre or 'Share Alike' not in lic_nombre:
        raise SystemExit('La licencia de MinCultura no es la esperada (CC BY-SA 4.0): %r / %r' % (lic_id, lic_nombre))
    if 'Ministerio de las Culturas' not in atribucion:
        raise SystemExit('La atribución de MinCultura no coincide con la institucional esperada')
    if meta.get('licencia_comprobada') is not True:
        raise SystemExit('La lista blanca histórica no confirma la licencia de MinCultura')
    return meta


def fecha_determinacion_mincultura(meta):
    return meta.get('fecha_determinacion') or meta.get('fecha_consulta') or FECHA_DETERMINACION_MIN


def metadatos_historicos():
    """Toma la lista blanca histórica verificada; no consulta metadatos completos."""
    return validar_metadatos(dict(META_MIN_HISTORICA))


def obtener_mincultura():
    """Descarga paginada con $select explícito; solo las columnas seleccionadas."""
    filas = []
    offset = 0
    while True:
        lote = pedir_json(url_consulta(offset))
        for r in lote:
            filas.append({c: r.get(c) for c in CAMPOS_MC})
        if len(lote) < LIMITE_PAGINA:
            break
        offset += LIMITE_PAGINA
    return filas


def verificar_licencia_osm():
    try:
        texto = pedir_texto(URL_OSM_COPYRIGHT)
    except Exception as exc:
        raise SystemExit('No se pudo comprobar la licencia de OpenStreetMap: %s' % exc)
    if 'Open Database License' not in texto and 'ODbL' not in texto:
        raise SystemExit('La página de derechos de OpenStreetMap no confirma ODbL')
    return {'odbl_confirmado': True, 'fecha_verificacion': fecha_colombia(), 'url': URL_OSM_COPYRIGHT}


def escribir_json(ruta, doc):
    tmp = ruta + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, ruta)


def leer_json(ruta):
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def guardar_cache(cache_dir, filas, url, meta, lic_osm):
    """Caché temporal fuera del repositorio: columnas seleccionadas y licencias."""
    os.makedirs(cache_dir, exist_ok=True)
    doc = {
        'esquema': nucleo.ESQUEMA_CACHE,
        'dataset': DATASET,
        'fecha_consulta': meta['fecha_consulta'],
        'campos': list(CAMPOS_MC),
        'url_consulta': url,
        'sha256_columnas_seleccionadas': nucleo.sha256_columnas(filas, CAMPOS_MC),
        'filas': filas,
    }
    escribir_json(os.path.join(cache_dir, CACHE_FILAS), doc)
    escribir_json(os.path.join(cache_dir, CACHE_META), meta)
    escribir_json(os.path.join(cache_dir, CACHE_OSM), lic_osm)


def cargar_cache(cache_dir):
    """Lee la caché, comprueba el SHA256 y rechaza columnas o claves no permitidas."""
    rutas = {CACHE_FILAS: os.path.join(cache_dir, CACHE_FILAS),
             CACHE_META: os.path.join(cache_dir, CACHE_META),
             CACHE_OSM: os.path.join(cache_dir, CACHE_OSM)}
    faltantes = [n for n, p in rutas.items() if not os.path.isfile(p)]
    if faltantes:
        raise SystemExit(
            'Modo offline sin caché completa: falta %s. Consulte primero sin --offline '
            'para guardar la caché temporal.' % ', '.join(faltantes))
    doc = leer_json(rutas[CACHE_FILAS])
    meta = leer_json(rutas[CACHE_META])
    lic = leer_json(rutas[CACHE_OSM])
    if doc.get('esquema') != nucleo.ESQUEMA_CACHE:
        raise SystemExit('La caché temporal tiene otro esquema (%r); bórrela y consulte de nuevo' % (doc.get('esquema'),))
    if doc.get('campos') != CAMPOS_MC:
        raise SystemExit('La caché temporal tiene otras columnas; bórrela y consulte de nuevo')
    filas = [{c: r.get(c) for c in CAMPOS_MC} for r in doc.get('filas', [])]
    sha = nucleo.sha256_columnas(filas, CAMPOS_MC)
    if sha != doc.get('sha256_columnas_seleccionadas'):
        raise SystemExit('La caché temporal está corrupta: el SHA256 de las columnas seleccionadas no coincide')
    extra = sorted(set(meta) - set(CAMPOS_META))
    if extra:
        raise SystemExit('La caché de metadatos contiene claves no permitidas: %s' % ', '.join(extra))
    validar_metadatos(meta)
    if lic.get('odbl_confirmado') is not True:
        raise SystemExit('La caché no confirma la licencia ODbL de OpenStreetMap')
    return {'filas': filas, 'meta': meta, 'licencia_osm': lic, 'sha256_columnas': sha,
            'url_consulta': doc.get('url_consulta', '')}


def cargar_entradas(cfg):
    """Consulta en línea (y guarda la caché) o reutiliza la caché sin red."""
    modo = 'offline' if cfg.offline else 'enlinea'
    if modo == 'offline':
        cargado = cargar_cache(cfg.cache)
        meta, filas, lic = cargado['meta'], cargado['filas'], dict(cargado['licencia_osm'])
        if cfg.consultado and cfg.consultado != meta.get('fecha_consulta'):
            raise SystemExit(
                '--consultado %s no coincide con la fecha de la caché (%s): los datos se consultaron ese día'
                % (cfg.consultado, meta.get('fecha_consulta')))
        lic['verificacion'] = 'cache'
        url = cargado['url_consulta']
    else:
        meta = metadatos_historicos()
        filas = obtener_mincultura()
        lic = dict(verificar_licencia_osm(), verificacion='en vivo')
        meta['fecha_consulta'] = cfg.consultado or fecha_colombia()
        url = url_consulta()
        guardar_cache(cfg.cache, filas, url, meta, {k: v for k, v in lic.items() if k != 'verificacion'})
    return {
        'modo': modo,
        'filas': filas,
        'meta': meta,
        'licencia_osm': lic,
        'sha256_columnas': nucleo.sha256_columnas(filas, CAMPOS_MC),
        'url_consulta': url,
    }


def resumen_entradas(entradas):
    return {
        'modo': entradas['modo'],
        'fecha_consulta': entradas['meta']['fecha_consulta'],
        'fecha_ejecucion': fecha_colombia(),
        'dataset': DATASET,
        'url_consulta': entradas['url_consulta'],
        'campos': list(CAMPOS_MC),
        'filas': len(entradas['filas']),
        'sha256_columnas_seleccionadas': entradas['sha256_columnas'],
        'forma_canonica': nucleo.FORMA_CANONICA,
        'licencia_mincultura': {
            'id': entradas['meta']['licencia_id'],
            'comprobada': entradas['meta']['licencia_comprobada'],
            'determinacion': entradas['meta'].get('determinacion', 'manual'),
            'fecha_determinacion': fecha_determinacion_mincultura(entradas['meta']),
        },
        'licencia_osm': entradas['licencia_osm'],
    }


def version_osmium():
    try:
        import importlib.metadata as md
        return md.version('osmium')
    except Exception:
        return None


def leer_osm(pbf):
    import osmium
    header = osmium.io.Reader(pbf).header()
    fecha = header.get('osmosis_replication_timestamp') or header.get('timestamp') or ''
    conteo = collections.Counter()

    class Lector(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.filas = []
            self.relaciones = []
            self.lugares = []
            self.elementos = set()

        def clasificar(self, o):
            tags = o.tags
            nombre = tags.get('name', '') or ''
            amen = tags.get('amenity', '') or ''
            cats = []
            if amen == 'library':
                cats.append('biblioteca')
            if amen == 'theatre':
                cats.append('teatro')
            if amen == 'cinema':
                cats.append('cine')
            if amen == 'arts_centre':
                cats.append('centro_cultural')
            if nucleo.es_casa_cultura(nombre):
                cats.append('casa_cultura')
            if not cats and tags.get('place') not in ('city', 'town', 'village'):
                return
            if cats:
                for c in cats:
                    conteo[c] += 1
                self.elementos.add((o.type_str(), o.id))
                registro = {
                    'id': o.id,
                    'tipo_osm': o.type_str(),
                    'cats': cats,
                    'nombre': nombre,
                    'amenity': amen,
                }
                if o.is_node():
                    if o.location.valid():
                        registro['lat'] = o.location.lat
                        registro['lon'] = o.location.lon
                        self.filas.append(registro)
                elif o.is_way():
                    try:
                        pts = [(n.location.lat, n.location.lon) for n in o.nodes if n.location.valid()]
                    except Exception:
                        pts = []
                    if pts:
                        registro['lat'] = sum(p[0] for p in pts) / len(pts)
                        registro['lon'] = sum(p[1] for p in pts) / len(pts)
                        self.filas.append(registro)
                elif o.is_relation():
                    registro['miembros'] = [(m.type, m.ref) for m in o.members]
                    self.relaciones.append(registro)
            if o.is_node() and tags.get('place') in ('city', 'town', 'village'):
                if nombre and o.location.valid():
                    self.lugares.append({
                        'tipo': tags.get('place'),
                        'nombre': nombre,
                        'lat': o.location.lat,
                        'lon': o.location.lon,
                    })

        def node(self, n):
            self.clasificar(n)

        def way(self, w):
            self.clasificar(w)

        def relation(self, r):
            self.clasificar(r)

    lector = Lector()
    lector.apply_file(pbf, locations=True, idx='flex_mem')
    total_elementos = len(lector.elementos)

    pendientes = lector.relaciones
    resueltas = 0
    if pendientes:
        need_w = set()
        need_n = set()
        for rel in pendientes:
            for tipo, ref in rel.get('miembros', []):
                if tipo in ('w', 'way'):
                    need_w.add(ref)
                elif tipo in ('n', 'node'):
                    need_n.add(ref)

        class Resolver(osmium.SimpleHandler):
            def __init__(self):
                super().__init__()
                self.ways = {}
                self.nodes = {}

            def node(self, n):
                if n.id in need_n and n.location.valid():
                    self.nodes[n.id] = (n.location.lat, n.location.lon)

            def way(self, w):
                if w.id in need_w:
                    try:
                        pts = [(n.location.lat, n.location.lon) for n in w.nodes if n.location.valid()]
                    except Exception:
                        pts = []
                    if pts:
                        self.ways[w.id] = pts

        res = Resolver()
        res.apply_file(pbf, locations=True, idx='flex_mem')
        geo_rel = {}
        restantes = list(pendientes)
        for _ in range(5):
            quedan = []
            avance = False
            for rel in restantes:
                pts = []
                for tipo, ref in rel.get('miembros', []):
                    if tipo in ('w', 'way') and ref in res.ways:
                        pts.extend(res.ways[ref])
                    elif tipo in ('n', 'node') and ref in res.nodes:
                        pts.append(res.nodes[ref])
                    elif tipo in ('r', 'relation') and ref in geo_rel:
                        pts.append(geo_rel[ref])
                if pts:
                    lat = sum(p[0] for p in pts) / len(pts)
                    lon = sum(p[1] for p in pts) / len(pts)
                    rel['lat'] = lat
                    rel['lon'] = lon
                    geo_rel[rel['id']] = (lat, lon)
                    lector.filas.append(rel)
                    resueltas += 1
                    avance = True
                else:
                    quedan.append(rel)
            restantes = quedan
            if not restantes or not avance:
                break

    return {
        'fecha': fecha,
        'conteo': dict(conteo),
        'filas': lector.filas,
        'lugares': lector.lugares,
        'relaciones_resueltas': resueltas,
        'total_elementos': total_elementos,
        'sin_coordenadas': total_elementos - len(lector.filas),
        'archivo': os.path.basename(pbf),
    }


def asignar_sedes(mc, lugares):
    """Empareja cada municipio DIVIPOLA con un nodo place de OpenStreetMap.

    Prioridad de nombre exacto (nucleo.emparejar_sede). La sede es una
    deducción a partir del nombre del municipio y del centro de sus registros;
    OpenStreetMap no marca la cabecera municipal y un nombre exacto puede ser
    un homónimo. Además de las sedes devuelve un resumen: emparejadas por
    nombre exacto, aproximadas, ambiguas, sin sede, cuántas cambiarían sin la
    prioridad y a qué distancia del centro de los registros quedan.
    """
    por_div = collections.defaultdict(list)
    nombres_div = collections.defaultdict(set)
    for r in mc:
        por_div[r['divipola']].append(r)
        nombres_div[r['divipola']].add(r['municipio'])
    indice = nucleo.indexar_lugares(lugares)
    sedes = {}
    alternativas = 0
    distancias = []
    for div, filas in por_div.items():
        center_lat = sum(r['lat'] for r in filas) / len(filas)
        center_lon = sum(r['lon'] for r in filas) / len(filas)
        nt = nucleo.tokens_nombre(sorted(nombres_div[div])[0])
        if not nt:
            continue
        e = nucleo.emparejar_sede(nt, center_lat, center_lon, indice)
        if e is None:
            continue
        p = e['lugar']
        sedes[div] = {
            'distancia_centro_m': e['distancia_centro_m'],
            'nombre_osm': p['nombre'],
            'tipo_osm': p['tipo'],
            'lat': p['lat'],
            'lon': p['lon'],
            'emparejamiento': e['emparejamiento'],
            'ambigua': e['ambigua'],
        }
        distancias.append(e['distancia_centro_m'])
        sin_prioridad = nucleo.emparejar_sede(nt, center_lat, center_lon, indice, prioridad_exacta=False)
        if sin_prioridad is not None and sin_prioridad['lugar'] is not p:
            alternativas += 1
    resumen = {
        'municipios': len(por_div),
        'emparejadas': len(sedes),
        'exactas': sum(1 for s in sedes.values() if s['emparejamiento'] == 'exacto'),
        'aproximadas': sum(1 for s in sedes.values() if s['emparejamiento'] == 'aproximado'),
        'ambiguas': sum(1 for s in sedes.values() if s['ambigua']),
        'sin_sede': len(por_div) - len(sedes),
        'divipolas_con_varios_nombres': sum(1 for v in nombres_div.values() if len(v) > 1),
        'cambian_sin_prioridad': alternativas,
        'distancia_centro_maxima_m': round(max(distancias, default=0.0)),
        'sede_dentro_1km': sum(1 for d in distancias if d <= 1000),
        'sede_entre_1km_y_5km': sum(1 for d in distancias if 1000 < d <= 5000),
        'sede_mas_de_5km': sum(1 for d in distancias if d > 5000),
    }
    return sedes, resumen


def estadisticas_radio(filas, radio, dividir_por='divipola'):
    puntos = []
    for r in filas:
        if r.get('lat') is None or r.get('lon') is None:
            continue
        puntos.append((r[dividir_por], r['lat'], r['lon'], r))
    clusters = nucleo.agrupar_por_radio(puntos, radio)
    multi = [c for c in clusters if len(c) > 1]
    diametros = []
    for c in multi:
        ds = []
        for i in range(len(c)):
            for j in range(i + 1, len(c)):
                ds.append(nucleo.distancia_m(c[i]['lat'], c[i]['lon'], c[j]['lat'], c[j]['lon']))
        diametros.append(max(ds) if ds else 0.0)
    return {
        'clusters': clusters,
        'multi': multi,
        'resumen': {
            'grupos': len(multi),
            'filas_en_grupos': sum(len(c) for c in multi),
            'exceso': sum(len(c) - 1 for c in multi),
            'tamano_maximo': max((len(c) for c in multi), default=0),
            'diametro_mediano_m': round(nucleo.mediana(diametros) or 0.0, 1),
        },
    }


def analizar(entradas, osm):
    meta = entradas['meta']
    lic_osm = entradas['licencia_osm']
    fecha_consulta = meta['fecha_consulta']
    fecha_ejecucion = fecha_colombia()

    mc = []
    sin_coord_mc = 0
    for r in entradas['filas']:
        lat = r.get('latitud')
        lon = r.get('longitud')
        try:
            latf, lonf = float(lat), float(lon)
            valido = math.isfinite(latf) and math.isfinite(lonf) and -90 <= latf <= 90 and -180 <= lonf <= 180
        except (TypeError, ValueError):
            latf = lonf = None
            valido = False
        if not valido:
            sin_coord_mc += 1
            continue
        fila = {
            'tipo_lugar': r.get('tipo_lugar', ''),
            'divipola': r.get('divipola', ''),
            'departamento': r.get('departamento', ''),
            'municipio': r.get('municipio', ''),
            'nombre_del_lugar': r.get('nombre_del_lugar', ''),
            'fuente': r.get('fuente') or '',
            'lat': latf,
            'lon': lonf,
            'latitud_texto': lat,
            'longitud_texto': lon,
        }
        mc.append(fila)

    osm_filas = [r for r in osm['filas'] if r.get('lat') is not None and r.get('lon') is not None]

    sedes, sedes_resumen = asignar_sedes(mc, osm['lugares'])

    # Duplicados por tolerancia (el float32 introduce jitter de pocos metros).
    d25 = estadisticas_radio(mc, 25.0)
    d50 = estadisticas_radio(mc, 50.0)
    d100 = estadisticas_radio(mc, 100.0)

    exactos = collections.defaultdict(list)
    for r in mc:
        exactos[(r['latitud_texto'], r['longitud_texto'])].append(r)
    grupos_exactos = [v for v in exactos.values() if len(v) > 1]

    info = {}
    for r in mc:
        info[id(r)] = {
            'compartido': False,
            'compartido_diff': False,
            'cluster_tipos': (),
            'cluster_tamano': 1,
        }
    for c in d50['multi']:
        tipos = tuple(sorted(set(x['tipo_lugar'] for x in c)))
        for r in c:
            info[id(r)]['compartido'] = True
            info[id(r)]['compartido_diff'] = len(tipos) > 1
            info[id(r)]['cluster_tipos'] = tipos
            info[id(r)]['cluster_tamano'] = len(c)

    # Índices OSM por categoría.
    by_cat = collections.defaultdict(list)
    for o in osm_filas:
        for c in o['cats']:
            by_cat[c].append(o)

    # Comparación en memoria y clasificación por fila.
    estados = []
    d_tipo_por_fila = {}
    nombre_match_por_fila = {}
    for r in mc:
        cat = TIPO_A_OSM.get(r['tipo_lugar'])
        p_lat, p_lon = r['lat'], r['lon']
        dmin = math.inf
        for o in by_cat[cat] if cat else []:
            d = nucleo.distancia_m(p_lat, p_lon, o['lat'], o['lon'])
            if d < dmin:
                dmin = d
        d_nombre = math.inf
        for o in by_cat[cat] if cat else []:
            if abs(o['lat'] - p_lat) > 0.07:
                continue
            if not nucleo.coincide_nombre(r['nombre_del_lugar'], o['nombre']):
                continue
            d = nucleo.distancia_m(p_lat, p_lon, o['lat'], o['lon'])
            if d < d_nombre:
                d_nombre = d
        nombre_match = d_nombre <= nucleo.RADIO_COINCIDENCIA_M
        d_tipo_por_fila[id(r)] = None if math.isinf(dmin) else dmin
        nombre_match_por_fila[id(r)] = nombre_match

        sede = sedes.get(r['divipola'])
        d_sede = None
        if sede:
            d_sede = nucleo.distancia_m(p_lat, p_lon, sede['lat'], sede['lon'])
        fi = info[id(r)]
        fuerte = (
            fi['compartido_diff']
            and d_sede is not None
            and d_sede <= nucleo.RADIO_CERCA_SEDE_M
            and (d_tipo_por_fila[id(r)] is None or d_tipo_por_fila[id(r)] > 100)
            and not nombre_match
        )
        if fuerte:
            estado = 'sospecha_centro_municipal'
        elif nombre_match:
            estado = 'coincidencia_corroborada'
        elif fi['compartido']:
            estado = 'punto_compartido'
        elif d_tipo_por_fila[id(r)] is not None and d_tipo_por_fila[id(r)] <= 150:
            estado = 'cerca_mismo_tipo'
        elif d_tipo_por_fila[id(r)] is not None and d_tipo_por_fila[id(r)] <= 500:
            estado = 'lejos_mismo_tipo'
        else:
            estado = 'sin_referencia'
        r['_info'] = {
            'estado': estado,
            'd_sede': d_sede,
            'd_tipo': d_tipo_por_fila[id(r)],
            'nombre_match': nombre_match,
            'fuerte': fuerte,
            'cat': cat,
        }
        estados.append(estado)

    clasificacion = collections.Counter(estados)
    clas_out = {
        'sospecha_centro_municipal': clasificacion['sospecha_centro_municipal'],
        'referencia_osm': clasificacion['coincidencia_corroborada'],
        'punto_compartido': clasificacion['punto_compartido'],
        'cerca_mismo_tipo': clasificacion['cerca_mismo_tipo'],
        'lejos_mismo_tipo': clasificacion['lejos_mismo_tipo'],
        'sin_referencia': clasificacion['sin_referencia'],
    }
    clas_out['resto'] = (
        clas_out['cerca_mismo_tipo'] + clas_out['lejos_mismo_tipo'] + clas_out['sin_referencia']
    )

    # Conteos por tipo y departamento de MinCultura.
    por_tipo_mc = collections.Counter(r['tipo_lugar'] for r in mc)
    genericos_cine = sum(
        1 for r in mc if r['tipo_lugar'] == 'Sala de Cine'
        and (r['nombre_del_lugar'] or '').strip().lower() == 'sala de cine'
    )
    por_depto = {}
    for r in mc:
        d = r['departamento']
        if d not in por_depto:
            por_depto[d] = {'total': 0, **{t: 0 for t in TIPOS_MC}}
        por_depto[d][r['tipo_lugar']] += 1
        por_depto[d]['total'] += 1

    # Comparación nacional por tipo.
    comp_por_tipo = {}
    for tipo in TIPOS_MC:
        cat = TIPO_A_OSM[tipo]
        filas_tipo = [r for r in mc if r['tipo_lugar'] == tipo]
        ds = [d_tipo_por_fila[id(r)] for r in filas_tipo if d_tipo_por_fila[id(r)] is not None]
        ds_ord = sorted(ds)
        osm_cat = [o for o in osm_filas if cat in o['cats']]
        # Cobertura inversa: elementos OSM de esta categoría cerca de un lugar MC.
        osm_cercanos = 0
        mc_puntos = [(r['lat'], r['lon']) for r in filas_tipo]
        for o in osm_cat:
            cerca = False
            for la, lo in mc_puntos:
                if abs(la - o['lat']) > 0.02:
                    continue
                if nucleo.distancia_m(o['lat'], o['lon'], la, lo) <= 100:
                    cerca = True
                    break
            if cerca:
                osm_cercanos += 1
        umbrales = [50, 100, 150, 250, 500, 1000]
        cifras = {
            'mincultura': len(filas_tipo),
            'osm': len(osm_cat),
            'osm_con_mincultura_100m': osm_cercanos,
            'coincidencia_nombre_150m': sum(1 for r in filas_tipo if nombre_match_por_fila[id(r)]),
            'sin_osm_500m': sum(1 for r in filas_tipo if (d_tipo_por_fila[id(r)] is not None and d_tipo_por_fila[id(r)] > 500)),
            'mediana_distancia_m': round(nucleo.mediana(ds_ord) or 0.0, 1),
            'p25_distancia_m': round(nucleo.cuantil(ds_ord, 0.25) or 0.0, 1),
            'p75_distancia_m': round(nucleo.cuantil(ds_ord, 0.75) or 0.0, 1),
            'p90_distancia_m': round(nucleo.cuantil(ds_ord, 0.90) or 0.0, 1),
        }
        for u in umbrales:
            cifras['mismo_tipo_%dm' % u] = sum(1 for d in ds if d <= u)
        comp_por_tipo[tipo] = cifras

    # Duplicados y centros municipales comparados con la referencia OSM.
    filas_multi_50 = [r for c in d50['multi'] for r in c]
    filas_multi_cerca_sede = [
        r for r in filas_multi_50
        if r['_info']['d_sede'] is not None and r['_info']['d_sede'] <= nucleo.RADIO_CERCA_SEDE_M
    ]
    grupos_cerca_sede = []
    for c in d50['multi']:
        sede0 = sedes.get(c[0]['divipola'])
        if not sede0:
            continue
        if all(
            nucleo.distancia_m(x['lat'], x['lon'], sede0['lat'], sede0['lon']) <= nucleo.RADIO_CERCA_SEDE_M
            for x in c
        ):
            grupos_cerca_sede.append(c)

    mezclas = collections.Counter()
    for c in d50['multi']:
        tipos = ' + '.join(sorted(set(x['tipo_lugar'] for x in c)))
        mezclas[tipos] += 1

    # Muestra aleatoria reproducible de 100 lugares.
    clave = lambda r: (
        r['tipo_lugar'], r['divipola'], r['nombre_del_lugar'],
        r['latitud_texto'], r['longitud_texto'], r['fuente'],
    )
    muestra = nucleo.muestra_aleatoria(mc, 100, nucleo.SEMILLA_MUESTRA, clave)
    filas_muestra = []
    for i, r in enumerate(muestra, 1):
        inf = r['_info']
        d = inf['d_tipo']
        filas_muestra.append({
            'indice': i,
            'departamento': r['departamento'],
            'tipo_lugar': r['tipo_lugar'],
            'estado': inf['estado'],
            'distancia_m': -1 if d is None else round(d, 1),
            'coincide_nombre': inf['nombre_match'],
            'punto_compartido': info[id(r)]['compartido'],
            'sospecha_centro_municipal': inf['estado'] == 'sospecha_centro_municipal',
        })
    conteo_estados = collections.Counter(f['estado'] for f in filas_muestra)
    errores = {}
    for estado in ESTADOS_MUESTRA:
        k = conteo_estados.get(estado, 0)
        w = nucleo.intervalo_wilson(k, 100)
        errores[estado] = {
            'k': k,
            'p': w['p'],
            'ic95': [w['bajo'], w['alto']],
            'margen_pp': w['margen_pp'],
            'margen_fpc_pp': nucleo.margen_fpc_pp(k, 100, len(mc)),
        }
    dist_muestra = sorted(f['distancia_m'] for f in filas_muestra if f['distancia_m'] >= 0)
    desplazamiento = {
        'cantidad_con_osm': len(dist_muestra),
        'p25': round(nucleo.cuantil(dist_muestra, 0.25) or 0.0, 1),
        'mediana': round(nucleo.mediana(dist_muestra) or 0.0, 1),
        'p75': round(nucleo.cuantil(dist_muestra, 0.75) or 0.0, 1),
        'p90': round(nucleo.cuantil(dist_muestra, 0.90) or 0.0, 1),
    }
    muestra_por_tipo = dict(collections.Counter(f['tipo_lugar'] for f in filas_muestra))

    # Lugares prioritarios del issue. El nombre se busca en todas las categorías
    # de OpenStreetMap, pero la distancia y el estado usan solo los elementos
    # del mismo tipo (osm_tipo_hits): un parque o un edificio con el mismo
    # nombre no cuentan como biblioteca, teatro o cine.
    prioritarios = []
    for nombre, tipo, patron in PRIORITARIOS:
        rx = re.compile(patron, re.IGNORECASE)
        mc_nombre = [r for r in mc if rx.search(r['nombre_del_lugar'] or '')]
        mc_hits = [r for r in mc_nombre if r['tipo_lugar'] == tipo]
        cat = TIPO_A_OSM[tipo]
        osm_hits = [o for o in osm_filas if rx.search(o['nombre'] or '')]
        osm_tipo_hits = [o for o in osm_hits if cat in o['cats']]
        dist = nucleo.distancia_minima(mc_hits, osm_tipo_hits)
        prioritarios.append({
            'nombre': nombre,
            'tipo_buscado': tipo,
            'en_mincultura': len(mc_nombre) > 0,
            'en_mincultura_mismo_tipo': len(mc_hits) > 0,
            'registros_mincultura_mismo_tipo': len(mc_hits),
            'en_mincultura_otro_tipo': len(mc_nombre) > len(mc_hits),
            'en_osm': len(osm_hits) > 0,
            'en_osm_mismo_tipo': len(osm_tipo_hits) > 0,
            'registros_osm_mismo_tipo': len(osm_tipo_hits),
            'en_osm_otro_tipo': len(osm_hits) > len(osm_tipo_hits),
            'distancia_m': None if dist is None else round(dist, 1),
            'estado': nucleo.estado_prioritario(len(mc_hits) > 0, len(osm_tipo_hits) > 0),
        })

    por_tipo_osm = {}
    for c in CATEGORIAS_OSM:
        if c == 'casa_cultura':
            por_tipo_osm['casa_cultura_por_nombre'] = osm['conteo'].get('casa_cultura', 0)
        else:
            por_tipo_osm[c] = osm['conteo'].get(c, 0)

    n_cine = por_tipo_mc.get('Sala de Cine', 0)
    informe = {
        'titulo': 'Espacios culturales de Colombia: MinCultura te39-v28f frente a OpenStreetMap',
        'fecha_consulta': fecha_consulta,
        'fecha_ejecucion': fecha_ejecucion,
        'entorno': {
            'python': sys.version.split()[0],
            'osmium': version_osmium(),
            'dependencias': 'Python 3.9 o superior; pyosmium (pip install osmium) para leer el PBF; el resto es biblioteca estándar. Node 24 solo para la prueba.',
        },
        'fuentes': {
            'mincultura': {
                'titulo': meta['titulo'],
                'url': URL_DATASET,
                'url_api': URL_API,
                'autor': meta['autor'],
                'fecha_consulta': fecha_consulta,
                'fecha_actualizacion_datos': meta['fecha_actualizacion_datos'],
                'licencia': meta['licencia'],
                'licencia_id': meta['licencia_id'],
                'licencia_nombre_api': meta['licencia_nombre_api'],
                'licencia_comprobada': meta['licencia_comprobada'],
                'licencia_determinacion': meta.get('determinacion', 'manual'),
                'licencia_fecha_determinacion': fecha_determinacion_mincultura(meta),
                'licencia_origen_determinacion': meta.get('origen_determinacion', ORIGEN_DETERMINACION_MIN),
                'atribucion': meta['atribucion'],
                'modo_de_consulta': entradas['modo'],
            },
            'osm': {
                'archivo': '%s (lectura local; no se copia al repositorio)' % osm['archivo'],
                'url': URL_OSM_DESCARGA,
                'url_licencia': URL_OSM_COPYRIGHT,
                'autor': '© OpenStreetMap contributors',
                'fecha': osm['fecha'],
                'bytes': osm['bytes'],
                'sha256': osm['sha256'],
                'licencia': 'ODbL 1.0',
                'licencia_comprobada': bool(lic_osm.get('odbl_confirmado')),
                'licencia_verificacion': lic_osm.get('verificacion'),
                'licencia_fecha_verificacion': lic_osm.get('fecha_verificacion'),
                'atribucion': '© OpenStreetMap contributors, ODbL 1.0',
            },
        },
        'entradas': {
            'mincultura': {
                'dataset': DATASET,
                'url_consulta': entradas['url_consulta'],
                'campos': list(CAMPOS_MC),
                'filas': len(entradas['filas']),
                'fecha_consulta': fecha_consulta,
                'sha256_columnas_seleccionadas': entradas['sha256_columnas'],
                'forma_canonica': nucleo.FORMA_CANONICA,
                'modo': entradas['modo'],
            },
            'pbf': {
                'archivo': osm['archivo'],
                'bytes': osm['bytes'],
                'sha256': osm['sha256'],
                'timestamp_osmosis': osm['fecha'],
            },
        },
        'metodo': {
            'licencias': {
                'separacion': 'Las dos fuentes se procesan por separado. No se publica una base fusionada ni se redistribuyen registros de OpenStreetMap junto con MinCultura.',
                'comparacion': 'La comparación se hace en memoria y solo se publican conteos, distancias y clasificaciones agregadas.',
                'base_fusionada_publicada': False,
                'metadatos': 'La fuente, la licencia y la atribución de MinCultura se toman de una lista blanca histórica verificada en el informe existente o en la caché, con fecha %s y como determinación manual. No se consulta el documento completo de metadatos de datos.gov.co ni se hace una comprobación actual automática; nunca se conservan contactos, correos ni propietarios.' % FECHA_DETERMINACION_MIN,
                'consulta_metadatos_completa': False,
            },
            'filtros': {
                'mincultura': 'tipo_lugar en Biblioteca, Casa de Cultura, Sala de Cine y Espacio para las Artes Escénicas. Selección explícita de columnas; se excluyen descripción, dirección y datos de contacto.',
                'osm': 'amenity=library, theatre, cinema, arts_centre; Casa de Cultura por nombre con la expresión casa de (la) cultura en cualquier elemento.',
            },
            'tolerancias': {
                'duplicado_m': int(nucleo.RADIO_DUPLICADO_M),
                'cerca_sede_m': int(nucleo.RADIO_CERCA_SEDE_M),
                'coincidencia_m': int(nucleo.RADIO_COINCIDENCIA_M),
            },
            'sede_municipal': (
                'Nodo place=city, town o village de OpenStreetMap emparejado por nombre normalizado del municipio DIVIPOLA '
                'y proximidad al centro de sus registros (50 km), con prioridad de nombre exacto sobre la contención de palabras. '
                'Cobertura: %d de %d municipios: %d por nombre exacto, %d aproximados y %d ambiguos (varios candidatos del mismo grado a 50 km o menos). '
                'Sin la prioridad, %d sedes serían otras. La sede queda a 1 km o menos del centro de los registros en %d municipios, '
                'entre 1 y 5 km en %d y a más de 5 km en %d (máximo %.1f km). '
                'Es una deducción: OpenStreetMap no marca la cabecera municipal y un nombre exacto puede ser un homónimo.'
                % (sedes_resumen['emparejadas'], sedes_resumen['municipios'], sedes_resumen['exactas'],
                   sedes_resumen['aproximadas'], sedes_resumen['ambiguas'], sedes_resumen['cambian_sin_prioridad'],
                   sedes_resumen['sede_dentro_1km'], sedes_resumen['sede_entre_1km_y_5km'], sedes_resumen['sede_mas_de_5km'],
                   sedes_resumen['distancia_centro_maxima_m'] / 1000.0)
            ),
            'sedes': sedes_resumen,
            'sospecha_centro_municipal': 'Registro en un grupo de 50 m con al menos dos tipos distintos, a 250 m o menos de la sede municipal de OpenStreetMap, sin coincidencia de nombre y tipo a 150 m y sin un lugar OSM del mismo tipo a 100 m o menos.',
            'muestra': 'Muestra aleatoria simple sin reemplazo de 100 registros de MinCultura, ordenada por clave estable y semilla fija. Intervalos de Wilson al 95 % y semiancho con corrección por población finita.',
            'n_muestra': nucleo.N_MUESTRA,
            'semilla_muestra': nucleo.SEMILLA_MUESTRA,
            'prioritarios': 'El nombre se busca en todas las categorías de OpenStreetMap y en todos los tipos de MinCultura, pero la distancia entre fuentes y el estado usan solo los registros del mismo tipo en las dos fuentes.',
            'reproducibilidad': {
                'columnas_seleccionadas': nucleo.FORMA_CANONICA,
                'pbf': 'SHA256 del archivo PBF local leído por bloques; se guarda el nombre del archivo, su tamaño y la fecha de replicación, no la ruta del equipo.',
                'fechas': 'fecha_consulta es el día de la consulta de las filas de MinCultura en hora de Colombia (UTC-5), tomado de la ejecución en línea o de la caché en modo offline; fecha_ejecucion es el día en que se generó este informe. La determinación manual de fuente y licencia de MinCultura tiene su propia fecha en licencia_fecha_determinacion.',
                'offline': 'Con --cache se guarda fuera del repositorio una copia temporal con solo las columnas seleccionadas, los metadatos de licencia en lista blanca y la fecha de verificación de la licencia de OSM. Con --offline se reutiliza sin red tras comprobar su SHA256; en ese modo la licencia de OSM se da por verificada en la fecha guardada. La fuente y la licencia de MinCultura son una determinación manual histórica con fecha y no una consulta actual.',
            },
        },
        'mincultura': {
            'total': len(mc),
            'por_tipo': {t: por_tipo_mc.get(t, 0) for t in TIPOS_MC},
            'por_departamento': dict(sorted(por_depto.items())),
            'sin_coordenadas': sin_coord_mc,
            'salas_de_cine_con_nombre_generico': genericos_cine,
            'duplicados': {
                'grupos_exactos': len(grupos_exactos),
                'filas_exactas': sum(len(g) for g in grupos_exactos),
                'exceso_exacto': sum(len(g) - 1 for g in grupos_exactos),
                'grupos_25m': d25['resumen']['grupos'],
                'filas_en_grupos_25m': d25['resumen']['filas_en_grupos'],
                'exceso_25m': d25['resumen']['exceso'],
                'grupos_50m': d50['resumen']['grupos'],
                'filas_en_grupos_50m': d50['resumen']['filas_en_grupos'],
                'exceso_50m': d50['resumen']['exceso'],
                'tamano_maximo_50m': d50['resumen']['tamano_maximo'],
                'diametro_mediano_m': d50['resumen']['diametro_mediano_m'],
                'grupos_100m': d100['resumen']['grupos'],
                'filas_en_grupos_100m': d100['resumen']['filas_en_grupos'],
                'exceso_100m': d100['resumen']['exceso'],
                'mezclas_50m': [
                    {'tipos': k, 'grupos': v} for k, v in mezclas.most_common()
                ],
            },
            'clasificacion': clas_out,
        },
        'osm': {
            'por_tipo': por_tipo_osm,
            'total_elementos': osm['total_elementos'],
            'relaciones_resueltas': osm['relaciones_resueltas'],
            'sin_coordenadas': osm['sin_coordenadas'],
            'lugares_sede': {
                'total': len(osm['lugares']),
                'por_tipo': dict(collections.Counter(p['tipo'] for p in osm['lugares'])),
            },
        },
        'comparacion': {
            'por_tipo': comp_por_tipo,
            'clasificacion': clas_out,
            'duplicados': {
                'grupos_50m': d50['resumen']['grupos'],
                'filas_en_grupos_50m': d50['resumen']['filas_en_grupos'],
                'exceso_50m': d50['resumen']['exceso'],
                'cerca_sede_250m': {
                    'grupos': len(grupos_cerca_sede),
                    'filas': len(filas_multi_cerca_sede),
                },
                'con_osm_mismo_tipo_100m': {
                    'filas': sum(
                        1 for r in filas_multi_50
                        if r['_info']['d_tipo'] is not None and r['_info']['d_tipo'] <= 100
                    ),
                },
                'sospecha_fuerte_filas': clas_out['sospecha_centro_municipal'],
            },
            'referencia_bibliotecas_pnleob': {
                'fuente': 'Plan Nacional de Lectura, Escritura, Oralidad y Bibliotecas PNLEOB 2026-2031',
                'url': URL_PNLEOB,
                'autor': 'Ministerio de las Culturas, las Artes y los Saberes',
                'fecha': 'mayo de 2026',
                'bibliotecas_publicas': 1568,
                'mincultura_biblioteca': por_tipo_mc.get('Biblioteca', 0),
                'coincide': por_tipo_mc.get('Biblioteca', 0) == 1568,
                'nota': 'Ambas cifras pueden compartir origen en el registro del ministerio, así que no es una validación independiente de ubicaciones.',
            },
            'prioritarios': prioritarios,
        },
        'muestra': {
            'semilla': nucleo.SEMILLA_MUESTRA,
            'n': nucleo.N_MUESTRA,
            'poblacion': len(mc),
            'por_tipo': muestra_por_tipo,
            'errores': errores,
            'desplazamiento_m': desplazamiento,
            'filas': filas_muestra,
        },
        'limitaciones': [
            'OpenStreetMap no trae un campo de departamento; se publican conteos nacionales de OSM y conteos por departamento solo de MinCultura. La asignación territorial de OSM requeriría polígonos administrativos que no se cargan en RAM.',
            'La ausencia de un lugar en OpenStreetMap no prueba que no exista: OSM tiene cobertura desigual. La coincidencia de nombre es más difícil en Salas de Cine: %d de %d registros de MinCultura se llaman genéricamente Sala de Cine.'
            % (genericos_cine, n_cine),
            'Las coordenadas de MinCultura tienen ruido de precisión float32; los duplicados se detectan por tolerancia de 50 m y no solo por igualdad exacta.',
            'La sede municipal se deduce del nodo place de OpenStreetMap con el nombre del municipio más cercano al centro de sus registros, con prioridad de nombre exacto (%d de %d municipios; %d aproximados por contención de palabras, %d ambiguos y %d cambiarían sin la prioridad). '
            'El centro de los registros puede estar lejos de la cabecera cuando el municipio tiene sedes rurales: la sede queda a más de 1 km en %d municipios. '
            'Un nombre exacto puede ser un homónimo, así que la regla no confirma la cabecera municipal ni la dirección exacta de cada lugar.'
            % (sedes_resumen['emparejadas'], sedes_resumen['municipios'], sedes_resumen['aproximadas'], sedes_resumen['ambiguas'],
               sedes_resumen['cambian_sin_prioridad'], sedes_resumen['sede_entre_1km_y_5km'] + sedes_resumen['sede_mas_de_5km']),
            'La sospecha de centro municipal es una regla conservadora basada en cercanía a la sede deducida y puntos compartidos; no confirma la dirección exacta de cada lugar.',
            'El estado actual de daños o cierres, en particular tras el terremoto de agosto de 2026, no se puede deducir de estos dos conjuntos de datos.',
            'Los conteos de OpenStreetMap pueden variar respecto de consultas Overpass hechas en otra fecha o con otro filtro; aquí corresponden al extracto local con fecha de replicación %s (SHA256 en entradas.pbf).' % osm['fecha'],
            'La licencia de OpenStreetMap se comprobó %s%s; una comprobación en caché corresponde a esa fecha y no a la de esta ejecución.'
            % ('en vivo' if lic_osm.get('verificacion') == 'en vivo' else 'desde la caché el ', '' if lic_osm.get('verificacion') == 'en vivo' else lic_osm.get('fecha_verificacion')),
            'La fuente y la licencia de MinCultura son una determinación manual histórica del %s tomada de la lista blanca verificada en el informe o la caché; no se consultó el documento completo de metadatos ni se hace una comprobación actual automática.'
            % fecha_determinacion_mincultura(meta),
        ],
    }
    return informe


def main():
    parser = argparse.ArgumentParser(description='Informe comparativo de espacios culturales')
    parser.add_argument('--pbf', default=PBF_POR_DEFECTO, help='Ruta local de co.osm.pbf de solo lectura')
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO, help='Ruta del informe JSON agregado')
    parser.add_argument('--cache', default=cache_por_defecto(),
                        help='Carpeta temporal de caché con solo las columnas seleccionadas y las licencias '
                             '(por defecto $TMPDIR/cultura-186/cache)')
    parser.add_argument('--offline', action='store_true',
                        help='No usar la red: leer la caché de --cache y fallar si falta o no coincide su SHA256')
    parser.add_argument('--consultado', default=None,
                        help='Fecha de consulta de MinCultura AAAA-MM-DD; por defecto hoy en hora de Colombia, '
                             'o la fecha de la caché en modo offline')
    parser.add_argument('--solo-entradas', action='store_true',
                        help='Solo consultar o cargar las entradas, guardar la caché e imprimir sus SHA256; no lee el PBF')
    cfg = parser.parse_args()
    if cfg.consultado and not RE_FECHA.match(cfg.consultado):
        parser.error('--consultado debe tener el formato AAAA-MM-DD')

    entradas = cargar_entradas(cfg)
    resumen = resumen_entradas(entradas)
    resumen['cache'] = cfg.cache
    if cfg.solo_entradas:
        print(json.dumps(resumen, ensure_ascii=False, indent=2))
        return

    osm = leer_osm(cfg.pbf)
    osm['bytes'] = os.path.getsize(cfg.pbf)
    osm['sha256'] = nucleo.sha256_archivo(cfg.pbf)
    informe = analizar(entradas, osm)
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        json.dump(informe, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(json.dumps({
        'informe': os.path.basename(cfg.salida),
        'bytes': os.path.getsize(cfg.salida),
        'modo': resumen['modo'],
        'fecha_consulta': resumen['fecha_consulta'],
        'fecha_ejecucion': resumen['fecha_ejecucion'],
        'filas_mincultura': resumen['filas'],
        'sha256_columnas_seleccionadas': resumen['sha256_columnas_seleccionadas'],
        'pbf': osm['archivo'],
        'sha256_pbf': osm['sha256'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
