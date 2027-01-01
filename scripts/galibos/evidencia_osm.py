#!/usr/bin/env python3
"""Evidencia de OpenStreetMap para las vías de galibos.json.

Lee un extracto PBF local (solo lectura) en tres pasadas acotadas por selección
explícita: primero las vías pedidas, después solo sus nodos y por último las
relaciones de rutas de autobús que las usan. No carga el país en memoria ni
descarga campos personales: solo etiquetas de vía, referencias de nodo,
coordenadas de esos nodos y etiquetas de relación.

Uso: python evidencia_osm.py EXTRACTO.osm.pbf ENTRADA.json SALIDA.json
ENTRADA.json: {"vias": ["123", ...]}.
"""
import json
import sys

import osmium


def main(pbf, entrada, salida):
    with open(entrada, encoding='utf-8') as f:
        peticion = json.load(f)
    objetivo = {int(v) for v in peticion['vias']}
    vias = {}
    refs = set()

    class Vias(osmium.SimpleHandler):
        def way(self, w):
            if w.id not in objetivo:
                return
            tags = {t.k: t.v for t in w.tags}
            nodos = [n.ref for n in w.nodes]
            vias[str(w.id)] = {'tags': tags, 'nodos': nodos}
            refs.update(nodos)

    Vias().apply_file(pbf, locations=False)
    faltan = objetivo - {int(k) for k in vias}
    puntos = {}

    class Nodos(osmium.SimpleHandler):
        def node(self, n):
            if n.id in refs:
                puntos[str(n.id)] = [round(n.location.lon, 7), round(n.location.lat, 7)]

    Nodos().apply_file(pbf, locations=False)
    rutas = {}

    class Rutas(osmium.SimpleHandler):
        def relation(self, r):
            tags = {t.k: t.v for t in r.tags}
            if tags.get('type') != 'route':
                return
            if tags.get('route') not in ('bus', 'trolleybus', 'share_taxi', 'minibus', 'coach'):
                return
            for m in r.members:
                if m.type == 'w' and m.ref in objetivo:
                    rutas.setdefault(str(m.ref), []).append({
                        'relacion': r.id,
                        'ruta': tags.get('route'),
                        'ref': tags.get('ref'),
                        'nombre': tags.get('name'),
                        'red': tags.get('network'),
                        'rol': m.role,
                    })

    Rutas().apply_file(pbf, locations=False)
    with open(salida, 'w', encoding='utf-8') as f:
        json.dump({'fuente': peticion.get('fuente'), 'vias': vias, 'nodos': puntos,
                   'rutas_bus': rutas, 'faltan': sorted(faltan)}, f, ensure_ascii=False)
    print(f'vías {len(vias)} de {len(objetivo)}, nodos {len(puntos)}, faltan {len(faltan)}, '
          f'vías en rutas de autobús {len(rutas)}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
