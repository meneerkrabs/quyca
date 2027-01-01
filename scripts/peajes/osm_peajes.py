"""Extrae casetas de peaje y pasos electrónicos del PBF local de Colombia.

Uso: python scripts/peajes/osm_peajes.py RUTA/co.osm.pbf scripts/peajes/datos/osm-casetas.json

Lee el PBF en dos pasadas con filtros C++ para no cargar el país en memoria.
Guarda un archivo aparte con atribución y licencia ODbL 1.0. Solo copia
etiquetas necesarias: no guarda teléfonos, contacto, sitios web ni importes.
"""
import hashlib
import json
import math
import os
import sys
import unicodedata
from importlib import metadata as importlib_metadata

import osmium
from osmium.filter import EntityFilter, IdFilter, TagFilter
from osmium.osm import osm_entity_bits


def version_pyosmium():
    try:
        return importlib_metadata.version('osmium')
    except Exception:
        return getattr(osmium, '__version__', None) or 'desconocida'


def sha256_archivo(ruta):
    digest = hashlib.sha256()
    with open(ruta, 'rb') as archivo:
        for bloque in iter(lambda: archivo.read(1 << 20), b''):
            digest.update(bloque)
    return digest.hexdigest()

TOLL_TAGS = [('barrier', 'toll_booth'), ('amenity', 'toll_booth'), ('highway', 'toll_gantry')]
CAMPOS_TAGS = (
    'barrier', 'amenity', 'highway', 'toll', 'fee', 'name', 'operator', 'ref', 'lanes',
    'covered', 'payment:cash', 'payment:colpass', 'payment:credit_cards',
    'payment:debit_cards', 'toll:motorcycle',
)
ROMANOS = {'I': '1', 'II': '2', 'III': '3', 'IV': '4', 'V': '5', 'VI': '6', 'VII': '7', 'VIII': '8', 'IX': '9'}
IGNORADAS = {'PEAJE', 'ESTACION', 'CASETA', 'PUNTO', 'DE'}


def normalizar(texto):
    return unicodedata.normalize('NFKD', texto or '').encode('ascii', 'ignore').decode('ascii').upper()


def clave(nombre):
    import re
    base = normalizar(nombre)
    base = re.sub(r'\([^)]*\)', ' ', base)
    limpio = re.sub(r'[^A-Z0-9]+', ' ', base).strip()
    salida = []
    for t in limpio.split():
        if t in IGNORADAS:
            continue
        salida.append(ROMANOS.get(t, re.sub(r'^0+(\d+)$', r'\1', t)))
    return ' '.join(salida)


def validar_coordenada(punto, etiqueta='punto'):
    lat, lon = punto.get('lat'), punto.get('lon')
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)) or \
            not math.isfinite(lat) or not math.isfinite(lon):
        raise ValueError(f'Coordenada inválida en {etiqueta}: lat y lon deben ser números finitos.')
    if lat < -90 or lat > 90 or lon < -180 or lon > 180:
        raise ValueError(f'Coordenada fuera de rango en {etiqueta}: lat={lat}, lon={lon}.')


def hav(a, b):
    validar_coordenada(a, 'origen')
    validar_coordenada(b, 'destino')
    radio = 6371000.0
    rad = math.pi / 180.0
    dlat = rad * (b['lat'] - a['lat'])
    dlon = rad * (b['lon'] - a['lon'])
    s = math.sin(dlat / 2) ** 2 + math.cos(rad * a['lat']) * math.cos(rad * b['lat']) * math.sin(dlon / 2) ** 2
    return 2 * radio * math.asin(math.sqrt(s))


def grupos500(puntos, radio=500.0):
    if not isinstance(puntos, list):
        raise ValueError('Se esperaba una lista de puntos para agrupar.')
    for i, punto in enumerate(puntos):
        validar_coordenada(punto, f'punto {i}')
    padre = list(range(len(puntos)))

    def find(i):
        while padre[i] != i:
            padre[i] = padre[padre[i]]
            i = padre[i]
        return i

    for i in range(len(puntos)):
        for j in range(i + 1, len(puntos)):
            if abs(puntos[i]['lat'] - puntos[j]['lat']) > 0.01 or abs(puntos[i]['lon'] - puntos[j]['lon']) > 0.01:
                continue
            if hav(puntos[i], puntos[j]) <= radio:
                a, b = find(i), find(j)
                if a != b:
                    padre[a] = b
    raices = {find(i) for i in range(len(puntos))}
    return len(raices)


def etiquetas(tags):
    return {k: tags[k] for k in CAMPOS_TAGS if k in tags}


class Booths(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.nodes = []
        self.ways = []

    def node(self, n):
        t = dict(n.tags)
        if t.get('barrier') == 'toll_booth' or t.get('amenity') == 'toll_booth' or t.get('highway') == 'toll_gantry':
            self.nodes.append({'id': n.id, 'lat': n.location.lat, 'lon': n.location.lon, 'tags': etiquetas(t)})

    def way(self, w):
        t = dict(w.tags)
        if t.get('barrier') == 'toll_booth' or t.get('amenity') == 'toll_booth' or t.get('highway') == 'toll_gantry':
            self.ways.append({'id': w.id, 'refs': [nd.ref for nd in w.nodes], 'tags': etiquetas(t)})


class Nodos(osmium.SimpleHandler):
    def __init__(self, necesarios):
        super().__init__()
        self.necesarios = necesarios
        self.coords = {}

    def node(self, n):
        if n.id in self.necesarios:
            self.coords[n.id] = (n.location.lat, n.location.lon)


def main(pbf, salida):
    reader = osmium.io.Reader(pbf)
    cabecera = reader.header()
    fecha_corte = cabecera.get('osmosis_replication_timestamp') or cabecera.get('timestamp')
    reader.close()

    h = Booths()
    h.apply_file(pbf, locations=False, filters=[TagFilter(*TOLL_TAGS),
                                               EntityFilter(osm_entity_bits.NODE | osm_entity_bits.WAY)])
    necesarios = sorted({r for w in h.ways for r in w['refs']})
    nh = Nodos(set(necesarios))
    if necesarios:
        nh.apply_file(pbf, locations=False,
                      filters=[IdFilter(necesarios), EntityFilter(osm_entity_bits.NODE)])

    casetas, pasos, vias = [], [], []
    for n in h.nodes:
        item = {'tipo': 'nodo', 'id': n['id'], 'lat': round(n['lat'], 7), 'lon': round(n['lon'], 7),
                'nombre': n['tags'].get('name'), 'tags': n['tags']}
        if n['tags'].get('highway') == 'toll_gantry':
            pasos.append(item)
        elif n['tags'].get('barrier') == 'toll_booth' or n['tags'].get('amenity') == 'toll_booth':
            casetas.append(item)
    for w in h.ways:
        pts = [nh.coords[r] for r in w['refs'] if r in nh.coords]
        if not pts:
            continue
        lat = round(sum(p[0] for p in pts) / len(pts), 7)
        lon = round(sum(p[1] for p in pts) / len(pts), 7)
        item = {'tipo': 'via', 'id': w['id'], 'lat': lat, 'lon': lon,
                'nombre': w['tags'].get('name'), 'tags': w['tags']}
        vias.append(item)
        if w['tags'].get('highway') == 'toll_gantry':
            pasos.append(item)
        else:
            casetas.append(item)

    casetas.sort(key=lambda c: (0 if c['tipo'] == 'nodo' else 1, c['id']))
    pasos.sort(key=lambda c: (0 if c['tipo'] == 'nodo' else 1, c['id']))
    conteo = {}
    for c in casetas:
        k = clave(c['nombre'])
        if k:
            conteo[k] = conteo.get(k, 0) + 1
    resultado = {
        'titulo': 'Casetas de peaje y pasos electrónicos de Colombia en OpenStreetMap',
        'bron': '© OpenStreetMap contributors',
        'autor': 'colaboradores de OpenStreetMap',
        'url': 'https://www.openstreetmap.org/copyright',
        'licencia': 'ODbL 1.0',
        'licencia_url': 'https://opendatacommons.org/licenses/odbl/1-0/',
        'atribucion': '© OpenStreetMap contributors',
        'fecha_corte': fecha_corte,
        'archivo_origen': os.path.basename(pbf),
        'archivo_origen_sha256': sha256_archivo(pbf),
        'pyosmium_version': version_pyosmium(),
        'consulta': 'barrier=toll_booth y highway=toll_gantry en nodos y vías, con filtros en streaming sobre el PBF local',
        'criterio': 'Solo conserva etiquetas necesarias; omite teléfonos, contacto, sitios web, importes y direcciones. Los centroides de vías son el promedio de sus nodos.',
        'campos_tags': list(CAMPOS_TAGS),
        'totales': {
            'casetas': len(casetas),
            'nodos': sum(1 for c in casetas if c['tipo'] == 'nodo'),
            'vias': sum(1 for c in casetas if c['tipo'] == 'via'),
            'pasos_electronicos': len(pasos),
            'con_nombre': sum(1 for c in casetas if c['nombre']),
            'sin_nombre': sum(1 for c in casetas if not c['nombre']),
            'claves_duplicadas': sum(1 for v in conteo.values() if v > 1),
            'grupos_500m': grupos500(casetas),
        },
        'casetas': casetas,
        'pasos_electronicos': pasos,
    }
    os.makedirs(os.path.dirname(os.path.abspath(salida)), exist_ok=True)
    with open(salida, 'w', encoding='utf8') as f:
        json.dump(resultado, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print(json.dumps(resultado['totales'], ensure_ascii=False))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('Uso: python osm_peajes.py CO.OSM.PBF SALIDA.json')
    main(sys.argv[1], sys.argv[2])
