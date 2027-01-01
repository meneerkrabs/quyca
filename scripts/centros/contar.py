#!/usr/bin/env python3
"""Cuenta centros comerciales shop=mall y cobertura agregada en Colombia.

Uso normal con el PBF local de solo lectura:
  python scripts/centros/contar.py --pbf CO.osm.pbf --salida scripts/centros/resultado.json

Uso de prueba sin PBF (geometría simple con biblioteca estándar):
  python scripts/centros/contar.py --entrada fixtures.json

No se leen nombres, contactos ni identificadores para la salida. Solo se publican
agregados nacionales. Datos de origen: © OpenStreetMap contributors, ODbL 1.0.

Los comercios dentro de los contornos excluyen shop=no y shop=vacant. Las sumas por
contorno no son elementos unicos y las senales de duplicado no son duplicados unicos;
ver LIMITACIONES.
"""
import argparse
import hashlib
import json
import math
import os
import sys
from collections import Counter
from pathlib import Path

ESQUEMA = 'quyca.centros.v1'
LICENCIA = 'ODbL 1.0'
ATRIBUCION = '© OpenStreetMap contributors, ODbL 1.0'
RADIO_DUPLICADO_M = 20.0
METROS_POR_GRADO = 111320.0
URL_FUENTE = 'https://download.geofabrik.de/south-america/colombia.html'
# shop=no y shop=vacant describen un local cerrado o vacante, no un comercio.
SHOPS_SIN_COMERCIO = ('no', 'vacant')

NOTA_SUMAS = (
    'Cada entrada, comercio y area cuenta una vez por cada contorno que lo contiene. '
    'Son sumas por contorno, no entradas, comercios o areas unicos: con contornos '
    'shop=mall solapados un mismo elemento suma en cada contorno.'
)
NOTA_SENALES = (
    'Senales espaciales, no duplicados unicos ni confirmados. Un nodo puede formar '
    'varios pares, un nodo dentro de un area tambien puede formar un par y, con '
    'contornos solapados, un mismo par o nodo suma en cada contorno.'
)

LIMITACIONES = [
    'Solo cuenta elementos con etiqueta shop=mall del extracto; los nodos no tienen contorno y no se incluyen en la cobertura de contornos.',
    'El contorno proviene de vias cerradas y relaciones multipoligono validas. Vias abiertas, relaciones type=site y geometrias invalidas o incompletas no cuentan como contorno; no se completan areas faltantes.',
    'Las pruebas de punto en poligono usan longitud y latitud sin proyeccion geodesica; la frontera cuenta como interior. Los anillos invalidos se reparan con make_valid y buffer(0), lo que puede alterar levemente el area o el borde.',
    'Las distancias de las senales de duplicado usan una aproximacion equirectangular de 111320 m por grado y coseno de la latitud; el umbral es de 20 m. Es una senal espacial, no una confirmacion.',
    'Las entradas solo se detectan en nodos con entrance distinto de no o building=entrance, dentro o sobre el contorno. Entradas en vias o relaciones, accesos privados y accesos no mapeados no se distinguen ni se cuentan.',
    'Los pisos solo se toman de building:levels numerico positivo en el mismo elemento shop=mall; no se infieren del edificio vecino, de roof:levels, de niveles subterraneos ni de otra fuente.',
    'Los comercios son nodos y vias cerradas con shop distinto de mall, shop=no y shop=vacant: un local cerrado o vacante no cuenta como comercio ni genera senales de duplicado. Valores genericos como shop=yes o shop=retail cuentan como comercio y no se distinguen de locales activos.',
    'sumas_por_contorno suma cada entrada, comercio y area una vez por cada contorno que lo contiene. No son entradas, comercios o areas unicos: cuando dos contornos shop=mall se solapan, un mismo elemento suma en ambos y puede haber doble conteo. Los contornos con entradas o comercios si se cuentan una sola vez cada uno.',
    'senales_de_duplicado son senales espaciales, no duplicados unicos ni confirmados: un mismo nodo puede formar varios pares, un nodo dentro de un area tambien puede formar un par y, con contornos solapados, un mismo par o nodo suma en cada contorno. Compara el valor shop y la geometria sin leer nombres; puede sobrecontar sucursales o etiquetas genericas y subcontar duplicados lejanos o con etiquetas distintas.',
    'otros_contornos_dentro cuenta puntos representativos de otros contornos shop=mall dentro de cada contorno e indica solape entre contornos, no duplicados.',
    'Los datos de OpenStreetMap pueden estar incompletos, desactualizados o contener duplicados y errores de etiquetado; las cifras describen el archivo con el SHA indicado y no la realidad comercial.',
    'Solo se publican agregados nacionales; no se leen ni publican nombres, contactos, identificadores, coordenadas ni posiciones individuales. No se mezclan fuentes externas ni listas de sucursales.',
    'La licencia ODbL 1.0 y la atribucion a OpenStreetMap contributors se aplican a los datos de origen; la salida es un resumen agregado y no una base de datos derivada de elementos individuales.',
]


def _es_comercio(shop):
    return bool(shop) and shop != 'mall' and shop not in SHOPS_SIN_COMERCIO


def _sha256_archivo(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        for bloque in iter(lambda: f.read(1 << 24), b''):
            h.update(bloque)
    return h.hexdigest()


def _pisos_conocidos(valor):
    if valor is None:
        return False
    texto = str(valor).strip().replace(',', '.')
    if not texto:
        return False
    try:
        numero = float(texto)
    except ValueError:
        return False
    return math.isfinite(numero) and numero > 0


class PuntoSimple:
    __slots__ = ('x', 'y')

    def __init__(self, x, y):
        self.x = float(x)
        self.y = float(y)


def _en_anillo(anillo, x, y):
    dentro = False
    n = len(anillo)
    for i in range(n):
        x1, y1 = anillo[i]
        x2, y2 = anillo[(i + 1) % n]
        cruz = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)
        if (abs(cruz) <= 1e-15
                and min(x1, x2) - 1e-15 <= x <= max(x1, x2) + 1e-15
                and min(y1, y2) - 1e-15 <= y <= max(y1, y2) + 1e-15):
            return True
        if (y1 > y) != (y2 > y):
            xcorte = (x2 - x1) * (y - y1) / (y2 - y1) + x1
            if x < xcorte:
                dentro = not dentro
    return dentro


class PoligonoSimple:
    """Poligono minimo para las pruebas sinteticas, con anillos exteriores y huecos."""

    def __init__(self, anillos):
        if anillos and isinstance(anillos[0][0], (int, float)):
            anillos = [anillos]
        self.anillos = [[(float(p[0]), float(p[1])) for p in a] for a in anillos]

    def covers(self, punto):
        x, y = punto.x, punto.y
        if not self.anillos or not _en_anillo(self.anillos[0], x, y):
            return False
        return not any(_en_anillo(hueco, x, y) for hueco in self.anillos[1:])

    def representative_point(self):
        anillo = self.anillos[0]
        area = 0.0
        cx = cy = 0.0
        n = len(anillo)
        for i in range(n):
            x1, y1 = anillo[i]
            x2, y2 = anillo[(i + 1) % n]
            cruce = x1 * y2 - x2 * y1
            area += cruce
            cx += (x1 + x2) * cruce
            cy += (y1 + y2) * cruce
        if abs(area) > 1e-18:
            punto = PuntoSimple(cx / (3.0 * area), cy / (3.0 * area))
            if self.covers(punto):
                return punto
        xs = [p[0] for p in anillo]
        ys = [p[1] for p in anillo]
        return PuntoSimple(sum(xs) / len(xs), sum(ys) / len(ys))


def _indice_puntos(puntos, usar_rtree):
    if usar_rtree:
        from shapely.strtree import STRtree
        return ('rtree', STRtree(puntos))
    return ('lista', list(puntos))


def _cubiertos(indice, poligono):
    tipo, obj = indice
    if tipo == 'rtree':
        return [int(i) for i in obj.query(poligono, predicate='covers')]
    return [i for i, punto in enumerate(obj) if poligono.covers(punto)]


def _distancia_metros(a, b):
    lat = math.radians((a.y + b.y) / 2.0)
    dx = (a.x - b.x) * METROS_POR_GRADO * math.cos(lat)
    dy = (a.y - b.y) * METROS_POR_GRADO
    return math.hypot(dx, dy)


def _porcentaje(parte, total):
    if not total:
        return 0.0
    return round(100.0 * parte / total, 1)


def agregar(malls, entradas, nodos_comercio, areas_comercio, usar_rtree=True):
    """Calcula los agregados nacionales a partir de elementos ya seleccionados.

    malls: dict(tipo, poly, niveles, nombre) por elemento shop=mall.
    entradas: puntos de nodos de entrada.
    nodos_comercio: dict(punto, shop) de nodos que cumplen _es_comercio.
    areas_comercio: dict(poly, shop) de vias cerradas que cumplen _es_comercio.

    Las sumas de entradas, comercios y areas se acumulan una vez por contorno; no se
    deduplican entre contornos solapados. Las senales de duplicado cuentan pares y
    casos, no elementos unicos.
    """
    por_tipo = Counter(m['tipo'] for m in malls)
    contornos = [m for m in malls if m['poly'] is not None]
    contornos_tipo = Counter(m['tipo'] for m in contornos)
    con_nombre = sum(1 for m in malls if m['nombre'])
    con_pisos = sum(1 for m in malls if m['niveles'])
    con_contorno_y_pisos = sum(1 for m in contornos if m['niveles'])

    indice_entradas = _indice_puntos(entradas, usar_rtree)
    puntos_comercio = [c['punto'] for c in nodos_comercio]
    indice_comercio = _indice_puntos(puntos_comercio, usar_rtree)
    reps_area = [a['poly'].representative_point() for a in areas_comercio]
    indice_reps_area = _indice_puntos(reps_area, usar_rtree)
    reps_contorno = [m['poly'].representative_point() for m in contornos]
    indice_reps_contorno = _indice_puntos(reps_contorno, usar_rtree)

    con_ingreso = 0
    ingresos = 0
    con_tiendas = 0
    tiendas = 0
    areas_dentro_total = 0
    pares_nodos = 0
    contornos_con_pares = 0
    nodos_en_area = 0
    contornos_con_nodo_en_area = 0
    contornos_con_casos = 0
    otros_contornos_dentro = 0
    contornos_con_otros_contornos = 0
    malls_con_contorno_sin_ingreso = 0
    malls_con_contorno_sin_tiendas = 0

    for indice_m, mall in enumerate(contornos):
        poly = mall['poly']

        idx_entradas = _cubiertos(indice_entradas, poly)
        n_entradas = len(idx_entradas)
        if n_entradas:
            con_ingreso += 1
            ingresos += n_entradas
        else:
            malls_con_contorno_sin_ingreso += 1

        idx_comercio = _cubiertos(indice_comercio, poly)
        n_comercio = len(idx_comercio)
        if n_comercio:
            con_tiendas += 1
            tiendas += n_comercio
        else:
            malls_con_contorno_sin_tiendas += 1

        idx_areas = _cubiertos(indice_reps_area, poly)
        areas_dentro_total += len(idx_areas)

        casos_mall = 0
        pares_mall = 0
        for a in range(n_comercio):
            ia = idx_comercio[a]
            for b in range(a + 1, n_comercio):
                ib = idx_comercio[b]
                if nodos_comercio[ia]['shop'] != nodos_comercio[ib]['shop']:
                    continue
                if _distancia_metros(puntos_comercio[ia], puntos_comercio[ib]) <= RADIO_DUPLICADO_M:
                    pares_mall += 1
        pares_nodos += pares_mall
        if pares_mall:
            contornos_con_pares += 1
            casos_mall += pares_mall

        nodos_area_mall = 0
        for idx_area in idx_areas:
            area = areas_comercio[idx_area]
            for idx_nodo in _cubiertos(indice_comercio, area['poly']):
                if nodos_comercio[idx_nodo]['shop'] == area['shop']:
                    nodos_area_mall += 1
        nodos_en_area += nodos_area_mall
        if nodos_area_mall:
            contornos_con_nodo_en_area += 1
            casos_mall += nodos_area_mall

        if casos_mall:
            contornos_con_casos += 1

        idx_reps = _cubiertos(indice_reps_contorno, poly)
        n_otros = sum(1 for j in idx_reps if j != indice_m)
        otros_contornos_dentro += n_otros
        if n_otros:
            contornos_con_otros_contornos += 1

    total = len(malls)
    total_contornos = len(contornos)
    resumen = {
        'shop_mall': {
            'elementos': total,
            'por_tipo': {
                'nodo': por_tipo.get('nodo', 0),
                'via': por_tipo.get('via', 0),
                'relacion': por_tipo.get('relacion', 0),
            },
            'con_nombre': con_nombre,
            'con_contorno': total_contornos,
            'contornos_por_tipo': {
                'via': contornos_tipo.get('via', 0),
                'relacion': contornos_tipo.get('relacion', 0),
            },
            'con_pisos': con_pisos,
            'con_contorno_y_pisos': con_contorno_y_pisos,
        },
        'contornos': {
            'total': total_contornos,
            'con_ingreso_mapeado': con_ingreso,
            'sin_ingreso_mapeado': malls_con_contorno_sin_ingreso,
            'con_tiendas_mapeadas': con_tiendas,
            'sin_tiendas_mapeadas': malls_con_contorno_sin_tiendas,
            'sumas_por_contorno': {
                'nota': NOTA_SUMAS,
                'entradas': ingresos,
                'comercios': tiendas,
                'areas_comerciales': areas_dentro_total,
            },
            'senales_de_duplicado': {
                'nota': NOTA_SENALES,
                'radio_metros': RADIO_DUPLICADO_M,
                'pares_nodos_mismo_comercio': pares_nodos,
                'contornos_con_pares_nodos': contornos_con_pares,
                'nodos_en_area_mismo_comercio': nodos_en_area,
                'contornos_con_nodo_en_area': contornos_con_nodo_en_area,
                'suma_de_senales': pares_nodos + nodos_en_area,
                'contornos_con_senales': contornos_con_casos,
                'otros_contornos_dentro': otros_contornos_dentro,
                'contornos_con_otros_contornos': contornos_con_otros_contornos,
            },
        },
        'cobertura': {
            'con_nombre': _porcentaje(con_nombre, total),
            'contorno': _porcentaje(total_contornos, total),
            'pisos': _porcentaje(con_pisos, total),
            'contorno_con_pisos': _porcentaje(con_contorno_y_pisos, total_contornos),
            'contorno_con_ingreso': _porcentaje(con_ingreso, total_contornos),
            'contorno_con_tiendas': _porcentaje(con_tiendas, total_contornos),
            'contorno_con_senales_de_duplicado': _porcentaje(contornos_con_casos, total_contornos),
        },
    }
    return resumen


def _resultado(fuente, resumen):
    return {
        'esquema': ESQUEMA,
        'fuente': fuente,
        'resumen': resumen,
        'limitaciones': LIMITACIONES,
    }


def _limpiar_geometria(geometria, shapely):
    if not geometria.is_valid:
        geometria = shapely.make_valid(geometria)
    geometria = geometria.buffer(0)
    return None if geometria.is_empty else geometria


def cargar_pbf(ruta):
    import osmium
    import shapely
    import shapely as sh
    from shapely.geometry import Point, Polygon, shape

    class Recolector(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.wkb = osmium.geom.WKBFactory()
            self.malls = []
            self.rel_ids = {}
            self.areas_rel = {}
            self.entradas = []
            self.nodos_comercio = []
            self.areas_comercio = []
            self.geometrias_descartadas = 0

        def anotar_mall(self, tipo, tags, poly):
            self.malls.append({
                'tipo': tipo,
                'poly': poly,
                'niveles': _pisos_conocidos(tags.get('building:levels')),
                'nombre': 'name' in tags,
            })

        def node(self, o):
            t = o.tags
            if t.get('shop') == 'mall':
                self.anotar_mall('nodo', t, None)
            if (t.get('entrance') not in (None, 'no', '')
                    or t.get('building') == 'entrance'):
                self.entradas.append(Point(o.location.lon, o.location.lat))
            shop = t.get('shop')
            if _es_comercio(shop):
                self.nodos_comercio.append({
                    'punto': Point(o.location.lon, o.location.lat),
                    'shop': shop,
                })

        def way(self, o):
            t = o.tags
            shop = t.get('shop')
            if shop == 'mall':
                poly = None
                if o.is_closed():
                    try:
                        coords = [(n.lon, n.lat) for n in o.nodes]
                        if len(coords) >= 4:
                            poly = _limpiar_geometria(Polygon(coords), shapely)
                    except Exception:
                        self.geometrias_descartadas += 1
                self.anotar_mall('via', t, poly)
            elif _es_comercio(shop) and o.is_closed():
                try:
                    coords = [(n.lon, n.lat) for n in o.nodes]
                    if len(coords) >= 4:
                        poly = _limpiar_geometria(Polygon(coords), shapely)
                        if poly is not None:
                            self.areas_comercio.append({'poly': poly, 'shop': shop})
                except Exception:
                    self.geometrias_descartadas += 1

        def relation(self, o):
            t = o.tags
            if t.get('shop') == 'mall':
                if t.get('type') == 'multipolygon':
                    self.rel_ids[o.id] = len(self.malls)
                self.anotar_mall('relacion', t, None)

        def area(self, o):
            t = o.tags
            if t.get('shop') != 'mall' or o.from_way():
                return
            try:
                poly = shape(sh.from_wkb(self.wkb.create_multipolygon(o)))
                poly = _limpiar_geometria(poly, shapely)
            except Exception:
                self.geometrias_descartadas += 1
                poly = None
            self.areas_rel[o.orig_id()] = poly

    recolector = Recolector()
    recolector.apply_file(str(ruta), locations=True, idx='flex_mem')
    for rel_id, indice in recolector.rel_ids.items():
        if rel_id in recolector.areas_rel:
            recolector.malls[indice]['poly'] = recolector.areas_rel[rel_id]

    lector = osmium.io.Reader(str(ruta))
    try:
        cabecera = lector.header()
        fecha = (cabecera.get('osmosis_replication_timestamp')
                 or cabecera.get('timestamp') or '')
    finally:
        lector.close()

    bytes_archivo = os.path.getsize(ruta)
    fuente = {
        'dataset': 'OpenStreetMap, extracto de Colombia de Geofabrik',
        'url': URL_FUENTE,
        'autor': '© OpenStreetMap contributors',
        'fecha': str(fecha),
        'licencia': LICENCIA,
        'atribucion': ATRIBUCION,
        'sha256': _sha256_archivo(ruta),
        'bytes': bytes_archivo,
    }
    resumen = agregar(
        recolector.malls,
        recolector.entradas,
        recolector.nodos_comercio,
        recolector.areas_comercio,
        usar_rtree=True,
    )
    return _resultado(fuente, resumen)


def cargar_entrada(ruta):
    with open(ruta, encoding='utf-8') as f:
        datos = json.load(f)
    malls = []
    for mall in datos.get('malls', []):
        tipo = mall['tipo']
        etiquetas = mall.get('etiquetas', {})
        poly = None
        if tipo == 'via':
            anillo = mall.get('anillo')
            poly = PoligonoSimple([anillo]) if anillo else None
        elif tipo == 'relacion':
            anillos = mall.get('anillos')
            poly = PoligonoSimple(anillos) if anillos else None
        malls.append({
            'tipo': tipo,
            'poly': poly,
            'niveles': _pisos_conocidos(etiquetas.get('building:levels')),
            'nombre': 'name' in etiquetas,
        })
    entradas = [PuntoSimple(p[0], p[1]) for p in datos.get('entradas', [])]
    nodos_comercio = [
        {'punto': PuntoSimple(c['posicion'][0], c['posicion'][1]), 'shop': c['shop']}
        for c in datos.get('comercios', [])
        if c['tipo'] == 'nodo' and _es_comercio(c['shop'])
    ]
    areas_comercio = [
        {'poly': PoligonoSimple([c['anillo']]), 'shop': c['shop']}
        for c in datos.get('comercios', [])
        if c['tipo'] == 'area' and c.get('anillo') and _es_comercio(c['shop'])
    ]
    bytes_archivo = os.path.getsize(ruta)
    fuente = {
        'dataset': 'entrada sintetica de prueba',
        'url': 'local',
        'autor': 'prueba local',
        'fecha': 'prueba',
        'licencia': LICENCIA,
        'atribucion': ATRIBUCION,
        'sha256': _sha256_archivo(ruta),
        'bytes': bytes_archivo,
    }
    resumen = agregar(malls, entradas, nodos_comercio, areas_comercio, usar_rtree=False)
    return _resultado(fuente, resumen)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Agregados nacionales de shop=mall en OpenStreetMap')
    origen = parser.add_mutually_exclusive_group(required=True)
    origen.add_argument('--pbf', help='archivo OSM PBF local de solo lectura')
    origen.add_argument('--entrada', help='JSON sintetico para pruebas sin PBF')
    parser.add_argument('--salida', help='archivo JSON de salida; sin el se imprime en stdout')
    args = parser.parse_args(argv)
    resultado = cargar_pbf(args.pbf) if args.pbf else cargar_entrada(args.entrada)
    texto = json.dumps(resultado, ensure_ascii=False, sort_keys=True, indent=2) + '\n'
    if args.salida:
        destino = Path(args.salida)
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(texto, encoding='utf-8')
    else:
        sys.stdout.write(texto)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
