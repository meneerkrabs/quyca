"""Añade las paradas de bus de San Andrés al osm.json del juego, desde el PBF de Colombia.

Uso: python paradas.py CO.OSM.PBF DATA/SAN-ANDRES/OSM.JSON
Toma los nodos highway=bus_stop, public_transport=platform y amenity=bus_station dentro del
rectángulo de San Andrés y los guarda como `paradas` (id, tipo, nombre, x, z en metros desde el
origen del juego). Se ejecuta después de san-andres.py. Fuente y licencia son las de osm.json
(© OpenStreetMap contributors, ODbL 1.0).
"""
import json, os, sys
import osmium

LON, LAT, KX, KZ = -81.715, 12.54, 108680, -110630
WEST, SOUTH, EAST, NORTH = -81.76, 12.45, -81.6, 12.62
KINDS = ('highway=bus_stop', 'public_transport=platform', 'amenity=bus_station', 'public_transport=stop_position')


class Paradas(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.found = []

    def node(self, o):
        t = o.tags
        if not (WEST < o.lon < EAST and SOUTH < o.lat < NORTH):
            return
        k = next((f'{q}={t.get(q)}' for q in ('highway', 'public_transport', 'amenity') if f'{q}={t.get(q)}' in KINDS), None)
        if k:
            x, z = round((o.lon - LON) * KX, 1), round((o.lat - LAT) * KZ, 1)
            self.found.append({'id': f'n{o.id}', 'k': k, 'n': t.get('name', ''),
                               'x': int(x) if x.is_integer() else x, 'z': int(z) if z.is_integer() else z})


def main(pbf, target):
    handler = Paradas()
    handler.apply_file(pbf, locations=False)
    data = json.load(open(target, encoding='utf-8'))
    before = len(data.get('paradas', []))
    data['paradas'] = sorted(handler.found, key=lambda p: p['id'])
    with open(target, 'w', encoding='utf-8') as f:
        json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    print(dict(paradas=len(data['paradas']), antes=before, bytes=os.path.getsize(target)))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
