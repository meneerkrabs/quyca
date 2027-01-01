#!/usr/bin/env python3
"""Extrae estaciones de servicio (amenity=fuel) del extracto local de OpenStreetMap.

Solo lee el PBF indicado, no escribe en la fuente y no descarga la red.
Selecciona de forma explícita únicamente etiquetas útiles para el vínculo textual:
no toma teléfonos, correos ni otros datos de contacto.

Si falta pyosmium o shapely, si la relación del límite de Bogotá no es la esperada o
si el polígono reconstruido no es válido, el script falla: nunca omite el límite.
El resultado es ODbL 1.0 y se guarda aparte del archivo CC BY-SA 4.0 del PRI histórico.
"""

import argparse
import hashlib
import json
import math
import os
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from importlib import import_module, metadata

RELACION_BOGOTA = 12893646
WIKIDATA_BOGOTA = 'Q2841'
AREA_LIMITE_KM2 = (1000.0, 2500.0)
BBOX_COLOMBIA = (-82.0, -66.0, -5.0, 16.0)
RADIO_TIERRA_M = 6371008.8
TIPOS_OSM = ('node', 'way', 'relation')
ORDEN_TIPOS = {'node': 0, 'way': 1, 'relation': 2}
ETIQUETAS_PERMITIDAS = (
    'name',
    'alt_name',
    'brand',
    'operator',
    'addr:street',
    'addr:housenumber',
    'addr:city',
    'addr:state',
)
ETIQUETAS_GEOMETRIA = ('amenity', 'boundary', 'name', 'type', 'wikidata')
# Los anillos interiores (rol inner) se rechazan de forma explícita: el límite
# reconstruido usa solo vías outer y nunca recorta huecos.
ROLES_MIEMBRO = (('w', 'outer'), ('n', 'admin_centre'), ('n', 'label'))
TOLERANCIA_LIMITE = 0.0001
FUENTE = {
    'bron': 'OpenStreetMap, extracto local co.osm.pbf',
    'url': 'https://www.openstreetmap.org/copyright',
    'autor': 'OpenStreetMap contributors',
    'atribucion': '© OpenStreetMap contributors',
    'licencia': 'ODbL 1.0',
    'licencia_url': 'https://www.openstreetmap.org/copyright',
    'filtro': 'amenity=fuel',
}


class DatoInvalido(Exception):
    """Un elemento OSM del extracto no cumple el formato esperado."""


class LimiteInvalido(Exception):
    """El límite de Bogotá no se pudo reconstruir desde la relación esperada."""


def version(paquete):
    try:
        return metadata.version(paquete)
    except metadata.PackageNotFoundError:
        return None


def requerir(paquete):
    try:
        return import_module(paquete)
    except ImportError as exc:
        raise SystemExit(f'Error: falta el paquete {paquete} ({exc}); instálalo, por ejemplo con '
                         f'pip install {paquete}. La extracción no se degrada ni omite el límite.')


def requerir_shapely():
    """Devuelve (shapely.geometry, shapely.ops) o termina con error; nunca se omite el límite."""
    try:
        geometry = import_module('shapely.geometry')
        ops = import_module('shapely.ops')
    except ImportError as exc:
        raise SystemExit(f'Error: se necesita shapely para reconstruir el límite de Bogotá ({exc}); '
                         'instálalo con pip install shapely. El límite no se omite.')
    return geometry, ops


def _numero(valor):
    return isinstance(valor, (int, float)) and not isinstance(valor, bool) and math.isfinite(valor)


def _rad(grados):
    return math.radians(grados)


def _area_anillo_m2(anillo):
    total = 0.0
    for (lon1, lat1), (lon2, lat2) in zip(anillo, anillo[1:]):
        total += _rad(lon2 - lon1) * (2 + math.sin(_rad(lat1)) + math.sin(_rad(lat2)))
    return abs(total * RADIO_TIERRA_M ** 2 / 2)


def area_km2(geometria):
    """Área geodésica aproximada en km² de un Polygon o MultiPolygon GeoJSON."""
    if not isinstance(geometria, dict) or not isinstance(geometria.get('coordinates'), list):
        return 0.0
    tipo = geometria.get('type')
    if tipo == 'Polygon':
        poligonos = [geometria['coordinates']]
    elif tipo == 'MultiPolygon':
        poligonos = geometria['coordinates']
    else:
        return 0.0
    metros = 0.0
    for poligono in poligonos:
        if not isinstance(poligono, list) or not poligono:
            continue
        metros += _area_anillo_m2(poligono[0]) - sum(_area_anillo_m2(h) for h in poligono[1:])
    return metros / 1e6


def punto_en_anillo(lon, lat, anillo):
    dentro = False
    j = len(anillo) - 1
    for i in range(len(anillo)):
        xi, yi = anillo[i]
        xj, yj = anillo[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            dentro = not dentro
        j = i
    return dentro


def punto_en_poligono(lon, lat, geometria):
    if not isinstance(geometria, dict) or lon is None or lat is None:
        return False
    tipo = geometria.get('type')
    if tipo == 'Polygon':
        poligonos = [geometria.get('coordinates')]
    elif tipo == 'MultiPolygon':
        poligonos = geometria.get('coordinates') or []
    else:
        return False
    for anillos in poligonos:
        if not anillos:
            continue
        if punto_en_anillo(lon, lat, anillos[0]) and not any(punto_en_anillo(lon, lat, h) for h in anillos[1:]):
            return True
    return False


def validar_etiquetas_limite(tags):
    if tags.get('boundary') != 'administrative':
        raise LimiteInvalido(f'La relación del límite no es boundary=administrative: {tags.get("boundary")!r}')
    nombre = tags.get('name', '')
    if not nombre.lower().startswith('bogot'):
        raise LimiteInvalido(f'La relación del límite no se llama Bogotá: {nombre!r}')
    wikidata = tags.get('wikidata')
    if wikidata != WIKIDATA_BOGOTA:
        raise LimiteInvalido(f'La relación del límite debe tener wikidata exactamente {WIKIDATA_BOGOTA}: {wikidata!r}')
    return {'nombre': nombre, 'wikidata': wikidata}


def validar_miembros_limite(miembros):
    """Devuelve el número de vías outer; rechaza anillos inner, sub-relaciones y roles no soportados."""
    vias_outer = 0
    for tipo, _ref, role in miembros:
        if role == 'inner':
            raise LimiteInvalido(f'La relación del límite trae un miembro inner (tipo {tipo!r}); '
                                 'los anillos interiores se rechazan explícitamente y no se reconstruyen')
        if (tipo, role) not in ROLES_MIEMBRO:
            raise LimiteInvalido(f'Miembro no soportado en la relación del límite: tipo {tipo!r} con rol {role!r}; '
                                 'las sub-relaciones no se reconstruyen')
        if (tipo, role) == ('w', 'outer'):
            vias_outer += 1
    if not vias_outer:
        raise LimiteInvalido('La relación del límite no tiene vías outer')
    return vias_outer


def validar_limite(limite, centro_administrativo, relacion_esperada=RELACION_BOGOTA):
    """Comprueba relación, anillos cerrados, área plausible y centro administrativo dentro."""
    if not isinstance(limite, dict):
        raise LimiteInvalido('Falta el límite de Bogotá')
    relacion = limite.get('relacion_id')
    if isinstance(relacion, bool) or relacion != relacion_esperada:
        raise LimiteInvalido(f'El límite debe venir de la relación OSM {relacion_esperada}, no de {relacion!r}')
    if limite.get('wikidata') != WIKIDATA_BOGOTA:
        raise LimiteInvalido(f'El límite debe tener wikidata exactamente {WIKIDATA_BOGOTA}, '
                             f'no {limite.get("wikidata")!r}')
    geometria = limite.get('geometria')
    if not isinstance(geometria, dict):
        raise LimiteInvalido('El límite no trae geometría')
    tipo = geometria.get('type')
    coords = geometria.get('coordinates')
    if tipo == 'Polygon' and isinstance(coords, list):
        poligonos = [coords]
    elif tipo == 'MultiPolygon' and isinstance(coords, list):
        poligonos = coords
    else:
        poligonos = None
    if not poligonos:
        raise LimiteInvalido('La geometría del límite debe ser Polygon o MultiPolygon con coordenadas')
    vertices = 0
    for anillos in poligonos:
        if not isinstance(anillos, list) or not anillos:
            raise LimiteInvalido('El polígono del límite no tiene anillos')
        if len(anillos) > 1:
            raise LimiteInvalido('El límite de Bogotá no admite anillos interiores (huecos); '
                                 'se rechazan explícitamente y solo se aceptan polígonos exteriores')
        for anillo in anillos:
            if not isinstance(anillo, list) or len(anillo) < 4:
                raise LimiteInvalido('Un anillo del límite tiene menos de cuatro puntos')
            for punto in anillo:
                if not (isinstance(punto, (list, tuple)) and len(punto) >= 2 and _numero(punto[0]) and _numero(punto[1])):
                    raise LimiteInvalido('Un anillo del límite tiene coordenadas no finitas')
            if anillo[0][0] != anillo[-1][0] or anillo[0][1] != anillo[-1][1]:
                raise LimiteInvalido('Un anillo del límite no está cerrado')
            vertices += len(anillo)
    area = area_km2(geometria)
    if not AREA_LIMITE_KM2[0] <= area <= AREA_LIMITE_KM2[1]:
        raise LimiteInvalido(f'El área del límite ({area:.0f} km²) queda fuera de {AREA_LIMITE_KM2[0]:.0f} a '
                             f'{AREA_LIMITE_KM2[1]:.0f} km²: la relación {relacion_esperada} no se reconstruyó bien')
    if centro_administrativo is None:
        raise LimiteInvalido('La relación del límite no tiene nodo admin_centre con coordenadas')
    if not punto_en_poligono(centro_administrativo[0], centro_administrativo[1], geometria):
        raise LimiteInvalido(f'El centro administrativo {centro_administrativo} queda fuera del límite reconstruido')
    return {'relacion_id': relacion_esperada, 'nombre': limite.get('nombre'), 'area_km2': round(area), 'vertices': vertices}


def validar_estacion(estacion):
    e = estacion
    if not isinstance(e, dict) or e.get('tipo') not in TIPOS_OSM:
        raise DatoInvalido(f'Tipo de elemento OSM inválido: {e.get("tipo") if isinstance(e, dict) else e!r}; '
                           'debe ser node, way o relation')
    ident = e.get('id')
    if isinstance(ident, bool) or not isinstance(ident, int) or ident <= 0:
        raise DatoInvalido(f'Identificador OSM inválido para {e["tipo"]}: {ident!r}')
    etiquetas = e.get('etiquetas')
    if etiquetas is not None and not isinstance(etiquetas, dict):
        raise DatoInvalido(f'Las etiquetas de {e["tipo"]} {ident} deben ser un diccionario')
    lat, lon = e.get('lat'), e.get('lon')
    if lat is None and lon is None:
        if e['tipo'] != 'relation':
            raise DatoInvalido(f'Coordenadas ausentes en {e["tipo"]} {ident}')
        return
    if not (_numero(lat) and _numero(lon)):
        raise DatoInvalido(f'Coordenadas inválidas en {e["tipo"]} {ident}: {lat!r}, {lon!r}')
    if not (BBOX_COLOMBIA[0] <= lon <= BBOX_COLOMBIA[1] and BBOX_COLOMBIA[2] <= lat <= BBOX_COLOMBIA[3]):
        raise DatoInvalido(f'Coordenadas fuera de Colombia en {e["tipo"]} {ident}: {lat}, {lon}')


def etiquetas_filtradas(tags):
    return {t.k: t.v for t in tags if t.k in ETIQUETAS_PERMITIDAS}


def sha256_archivo(ruta):
    digestor = hashlib.sha256()
    total = 0
    with open(ruta, 'rb') as f:
        for bloque in iter(lambda: f.read(1 << 20), b''):
            digestor.update(bloque)
            total += len(bloque)
    return digestor.hexdigest(), total


VOLATILES = ('fecha_extraccion', 'segundos')
# La fecha de modificación del PBF (mtime) se guarda como procedencia, pero no entra
# en el hash de contenido: el mismo archivo con otro mtime produce el mismo hash.


def ordenar_estaciones(estaciones):
    """Orden total determinista por tipo (node, way, relation) y después por id."""
    return sorted(estaciones, key=lambda e: (ORDEN_TIPOS.get(e.get('tipo'), len(ORDEN_TIPOS)), e.get('id', 0)))


def _canonico(resultado):
    estable = {k: v for k, v in resultado.items() if k not in VOLATILES and k != 'contenido_sha256'}
    if isinstance(estable.get('pbf'), dict):
        estable['pbf'] = {k: v for k, v in estable['pbf'].items() if k != 'fecha_archivo'}
    estaciones = estable.get('estaciones')
    if isinstance(estaciones, list) and all(isinstance(e, dict) and 'tipo' in e and 'id' in e for e in estaciones):
        estable['estaciones'] = ordenar_estaciones(estaciones)
    return estable


def contenido_sha256(resultado):
    """Hash canónico: ignora fecha, duración y mtime; ordena las estaciones de forma total."""
    texto = json.dumps(_canonico(resultado), ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(texto.encode('utf8')).hexdigest()


def extraer(ruta_pbf, relacion_esperada):
    """Dos pasadas de solo lectura: relaciones primero, luego nodos y vías con coordenadas."""
    osmium = requerir('osmium')
    shapely_geometry, shapely_ops = requerir_shapely()
    inicio = time.time()

    class Relaciones(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.limite = None
            self.relaciones_combustible = {}

        def relation(self, r):
            tags = {t.k: t.v for t in r.tags if t.k in ETIQUETAS_GEOMETRIA}
            if r.id == relacion_esperada:
                self.limite = {'relacion_id': r.id, 'etiquetas': tags,
                               'miembros': [(m.type, m.ref, m.role) for m in r.members]}
            if tags.get('amenity') == 'fuel':
                self.relaciones_combustible[r.id] = {
                    'etiquetas': etiquetas_filtradas(r.tags),
                    'miembros': [(m.type, m.ref, m.role) for m in r.members],
                }

    rel = Relaciones()
    rel.apply_file(ruta_pbf, locations=False)
    if rel.limite is None:
        raise LimiteInvalido(f'La relación OSM {relacion_esperada} del límite de Bogotá no está en el extracto')
    etiquetas_limite = validar_etiquetas_limite(rel.limite['etiquetas'])
    vias_outer = validar_miembros_limite(rel.limite['miembros'])
    vias_limite = {ref for tipo, ref, role in rel.limite['miembros'] if (tipo, role) == ('w', 'outer')}
    centro_ref = next((ref for tipo, ref, role in rel.limite['miembros'] if (tipo, role) == ('n', 'admin_centre')), None)
    vias_relacion = {ref for r in rel.relaciones_combustible.values() for tipo, ref, _ in r['miembros'] if tipo == 'w'}
    nodos_relacion = {ref for r in rel.relaciones_combustible.values() for tipo, ref, _ in r['miembros'] if tipo == 'n'}

    class Estaciones(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.coords_limite = {}
            self.coords_nodos_relacion = {}
            self.centroides_vias_relacion = {}
            self.centro = None
            self.estaciones = []

        @staticmethod
        def _coords_via(w):
            coords = []
            for nr in w.nodes:
                try:
                    coords.append((nr.lon, nr.lat))
                except Exception:
                    continue
            return coords

        def node(self, n):
            if n.tags.get('amenity') == 'fuel':
                loc = n.location
                self.estaciones.append({'tipo': 'node', 'id': n.id, 'lat': loc.lat, 'lon': loc.lon,
                                        'etiquetas': etiquetas_filtradas(n.tags), 'geometria': 'punto'})
            if n.id == centro_ref:
                loc = n.location
                self.centro = (loc.lon, loc.lat)
            if n.id in nodos_relacion:
                loc = n.location
                self.coords_nodos_relacion[n.id] = (loc.lon, loc.lat)

        def way(self, w):
            necesario = w.id in vias_limite or w.id in vias_relacion or w.tags.get('amenity') == 'fuel'
            if not necesario:
                return
            coords = self._coords_via(w)
            if w.id in vias_limite:
                self.coords_limite[w.id] = coords
            centroide = None
            if coords:
                centroide = (sum(p[0] for p in coords) / len(coords), sum(p[1] for p in coords) / len(coords))
            if w.id in vias_relacion and centroide:
                self.centroides_vias_relacion[w.id] = centroide
            if w.tags.get('amenity') == 'fuel':
                self.estaciones.append({'tipo': 'way', 'id': w.id, 'lat': centroide[1] if centroide else None,
                                        'lon': centroide[0] if centroide else None,
                                        'etiquetas': etiquetas_filtradas(w.tags), 'geometria': 'centroide_via'})

    est = Estaciones()
    est.apply_file(ruta_pbf, locations=True, idx='sparse_mem_array')

    for rid in sorted(rel.relaciones_combustible):
        relacion = rel.relaciones_combustible[rid]
        puntos = []
        for tipo, ref, _ in relacion['miembros']:
            if tipo == 'n' and ref in est.coords_nodos_relacion:
                puntos.append(est.coords_nodos_relacion[ref])
            elif tipo == 'w' and ref in est.centroides_vias_relacion:
                puntos.append(est.centroides_vias_relacion[ref])
        puntos.sort(key=lambda p: (p[0], p[1]))
        if puntos:
            lon = sum(p[0] for p in puntos) / len(puntos)
            lat = sum(p[1] for p in puntos) / len(puntos)
        else:
            lon = lat = None
        est.estaciones.append({'tipo': 'relation', 'id': rid, 'lat': lat, 'lon': lon,
                               'etiquetas': relacion['etiquetas'],
                               'geometria': 'centroide_aproximado' if puntos else 'sin_geometria'})

    incompletas = sorted(wid for wid in vias_limite if len(est.coords_limite.get(wid, [])) < 2)
    if incompletas:
        raise LimiteInvalido(f'{len(incompletas)} vías outer de la relación {relacion_esperada} no tienen al menos '
                             'dos nodos con coordenadas en el extracto')
    lineas = [shapely_geometry.LineString(est.coords_limite[wid]) for wid in sorted(vias_limite)]
    poligonos = list(shapely_ops.polygonize(lineas))
    if not poligonos:
        raise LimiteInvalido(f'Las {vias_outer} vías outer de la relación {relacion_esperada} no forman ningún polígono cerrado')
    geometria = shapely_ops.unary_union(poligonos).simplify(TOLERANCIA_LIMITE, preserve_topology=True)
    if geometria.is_empty:
        raise LimiteInvalido('El polígono del límite quedó vacío tras la unión')
    if not geometria.is_valid:
        raise LimiteInvalido('El polígono del límite no es válido: tiene auto-intersecciones')
    geojson = json.loads(json.dumps(shapely_geometry.mapping(geometria)))
    limite = {
        'relacion_id': relacion_esperada,
        'nombre': etiquetas_limite['nombre'],
        'wikidata': etiquetas_limite['wikidata'],
        'metodo': 'polygonize de las vías outer de la relación con shapely y simplificación topológica',
        'vias_outer': vias_outer,
        'centro_administrativo': list(est.centro) if est.centro else None,
        'geometria': geojson,
    }
    info = validar_limite(limite, est.centro, relacion_esperada)
    limite['area_km2'] = info['area_km2']
    limite['vertices'] = info['vertices']

    for estacion in est.estaciones:
        validar_estacion(estacion)
    estaciones = ordenar_estaciones(est.estaciones)
    en_bogota = sum(1 for e in estaciones if e['lat'] is not None and punto_en_poligono(e['lon'], e['lat'], geojson))
    return {'limite_bogota': limite, 'estaciones': estaciones, 'en_bogota': en_bogota,
            'segundos': round(time.time() - inicio, 1)}


def main(argv=None):
    parser = argparse.ArgumentParser(
        description='Extrae amenity=fuel del PBF local a un JSON ODbL 1.0 separado de otras fuentes.')
    parser.add_argument('pbf', help='Ruta al extracto co.osm.pbf de solo lectura')
    parser.add_argument('salida', help='Ruta del JSON de salida, por ejemplo estaciones-osm.json')
    parser.add_argument('--relacion-bogota', type=int, default=RELACION_BOGOTA,
                        help=f'Relación OSM del límite de Bogotá (por defecto {RELACION_BOGOTA})')
    parser.add_argument('--espera-sha256', help='Suma sha256 que debe tener el PBF; si no coincide, falla')
    args = parser.parse_args(argv)
    if not os.path.isfile(args.pbf):
        parser.error(f'No existe el PBF: {os.path.basename(args.pbf)}')
    if not os.path.isdir(os.path.dirname(os.path.abspath(args.salida))):
        parser.error('La carpeta de salida no existe')
    requerir('osmium')
    requerir_shapely()
    sha256, bytes_pbf = sha256_archivo(args.pbf)
    if args.espera_sha256 and sha256 != args.espera_sha256.strip().lower():
        sys.exit(f'Error: la suma sha256 del PBF ({sha256}) no coincide con la esperada ({args.espera_sha256.strip().lower()})')
    try:
        extraido = extraer(args.pbf, args.relacion_bogota)
    except (LimiteInvalido, DatoInvalido) as exc:
        sys.exit(f'Error: {exc}')

    por_tipo = Counter(e['tipo'] for e in extraido['estaciones'])
    relaciones = [e for e in extraido['estaciones'] if e['tipo'] == 'relation']
    resultado = {
        **FUENTE,
        'campos_seleccionados': list(ETIQUETAS_PERMITIDAS),
        'nota_privacidad': 'Se omiten teléfonos, correos, sitios web y cualquier campo de contacto.',
        'pbf': {
            'nombre': os.path.basename(args.pbf),
            'bytes': bytes_pbf,
            'sha256': sha256,
            'fecha_archivo': datetime.fromtimestamp(os.path.getmtime(args.pbf), timezone.utc).replace(microsecond=0).isoformat(),
        },
        'herramientas': {
            'python': sys.version.split()[0],
            'osmium': version('osmium'),
            'shapely': version('shapely'),
        },
        'relacion_bogota': args.relacion_bogota,
        'fecha_extraccion': datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        'segundos': extraido['segundos'],
        'estadisticas': {
            'total': len(extraido['estaciones']),
            'nodos': por_tipo.get('node', 0),
            'vias': por_tipo.get('way', 0),
            'relaciones': por_tipo.get('relation', 0),
            'relaciones_con_geometria': sum(1 for e in relaciones if e['lat'] is not None),
            'relaciones_sin_geometria': sum(1 for e in relaciones if e['lat'] is None),
            'sin_nombre': sum(1 for e in extraido['estaciones'] if not e['etiquetas'].get('name')),
            'sin_nombre_ni_marca': sum(1 for e in extraido['estaciones']
                                       if not e['etiquetas'].get('name') and not e['etiquetas'].get('brand')
                                       and not e['etiquetas'].get('operator')),
            'en_bogota': extraido['en_bogota'],
        },
        'limite_bogota': extraido['limite_bogota'],
        'estaciones': extraido['estaciones'],
    }
    resultado['contenido_sha256'] = contenido_sha256(resultado)
    with open(args.salida, 'w', encoding='utf8') as f:
        json.dump(resultado, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    limite = extraido['limite_bogota']
    print(json.dumps({
        'salida': os.path.basename(args.salida),
        'segundos': resultado['segundos'],
        'contenido_sha256': resultado['contenido_sha256'],
        'pbf': resultado['pbf'],
        'estadisticas': resultado['estadisticas'],
        'limite_bogota': {'relacion_id': limite['relacion_id'], 'nombre': limite['nombre'],
                          'vias_outer': limite['vias_outer'], 'area_km2': limite['area_km2'],
                          'vertices': limite['vertices']},
    }, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
