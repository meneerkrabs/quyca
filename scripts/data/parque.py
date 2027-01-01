"""Extrae exclusivamente las geometrías de la maqueta. Uso: python parque.py colombia.osm.pbf"""
import hashlib
import json
from pathlib import Path
import sys
import osmium

pbf = Path(sys.argv[1])
with pbf.open('rb') as f:
    sha = hashlib.file_digest(f, 'sha256').hexdigest()
fecha = osmium.io.Reader(str(pbf)).header().get('osmosis_replication_timestamp')
ids = {502922936: 'parque', 60004884: 'taj', 655277742: 'castillo',
       60009141: 'riel', 655277743: 'mapa', 655277756: 'lago'}
datos = {'bron': '© OpenStreetMap contributors', 'licentie': 'ODbL 1.0', 'fecha': fecha, 'sha256': sha}
formas = osmium.FileProcessor(str(pbf)).with_locations().with_filter(
    osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.IdFilter(list(ids)))
for w in formas:
    clave = ids[w.id]
    if clave == 'riel':
        assert w.tags.get('railway') == 'monorail'
    else:
        assert w.is_closed()
    datos[clave] = dict(way=w.id, version=w.version, nombre=w.tags.get('name'),
                        puntos=[[n.lon, n.lat] for n in w.nodes])
assert set(ids.values()) <= datos.keys()
assert datos['parque']['nombre'] == 'Parque Jaime Duque'
Path('data/bogota/parque.json').write_text(json.dumps(datos, ensure_ascii=False) + '\n', encoding='utf8')
