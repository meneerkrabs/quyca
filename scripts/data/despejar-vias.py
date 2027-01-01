"""Recorta los edificios que invaden la calzada: OpenStreetMap y Open Buildings no coinciden del todo.

Uso: python scripts/data/despejar-vias.py [data/san-andres]
Se puede repetir: un archivo ya despejado no cambia.
"""
import json, os, sys
import numpy as np, shapely as s

MARGEN = .6  # metros libres junto al borde de la vía
SIN_CARROS = {'footway', 'path', 'pedestrian', 'steps', 'track', 'cycleway', 'runway', 'taxiway'}
MINIMO = 14  # m²; un resto menor ya no parece una casa

d = sys.argv[1] if len(sys.argv) > 1 else 'data/san-andres'
osm, geb = (json.load(open(os.path.join(d, f))) for f in ('osm.json', 'gebouwen.json'))
pares = lambda a: np.array(a, float).reshape(-1, 2)
vias = [s.LineString(pares(r['p'])).buffer(r['w'] / 2 + MARGEN, quad_segs=3) for r in osm['wegen'] if r['k'] not in SIN_CARROS]
arbol = s.STRtree(vias)
filas, recortados, quitados = [], 0, 0
for b in geb['gebouwen']:
    g = s.Polygon(pares(b[1:]))
    cerca = [vias[i] for i in arbol.query(g, predicate='intersects')]
    if not g.is_valid: g = g.buffer(0)
    zona = s.union_all(cerca) if cerca else None
    # Tolerancia de 0,2 m: el redondeo a decímetros no debe provocar otro recorte.
    if zona is None or g.intersection(zona.buffer(-.2)).area < .02: filas.append(b); continue
    q = g.difference(zona)
    # Un recorte fino puede dejar astillas: abrir 0,6 m las elimina sin volver a invadir la vía.
    q = q.buffer(-.6, join_style='mitre').buffer(.6, join_style='mitre').intersection(q)
    partes = [p for p in getattr(q, 'geoms', [q]) if p.geom_type == 'Polygon' and not p.is_empty]
    p = max(partes, key=lambda p: p.area, default=None)
    if p is None or p.area < max(MINIMO, .25 * g.area): quitados += 1; continue
    a = [round(float(v), 1) for v in np.array(p.simplify(.12).exterior.coords[:-1]).ravel()]
    if len(a) < 6: quitados += 1; continue
    filas.append([b[0], *[int(v) if v == int(v) else v for v in a]]); recortados += 1
geb['gebouwen'] = filas
json.dump(geb, open(os.path.join(d, 'gebouwen.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
print(dict(edificios=len(filas), recortados=recortados, quitados=quitados))
