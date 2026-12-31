"""Maakt de spelbestanden van San Andrés uit lokaal opgehaalde open data.

Gebruik: python san-andres.py BRONMAP UITMAP
BRONMAP bevat osm.json, google.csv.gz, g3_88001_*.geojson, g12_88001_*.geojson, 12.tif en sabenthic.geojson.
Coordinaten: meters vanaf (-81,715; 12,54), x naar het oosten, z naar het zuiden.
"""
import csv, glob, gzip, json, os, re, sys
import numpy as np, rasterio, shapely as s
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from shapely.ops import polygonize

src, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
LON, LAT, KX, KZ = -81.715, 12.54, 108680, -110630
xy = lambda a: np.round((np.array(a)[:, :2] - [LON, LAT]) * [KX, KZ], 1)
read = lambda f: json.load(open(os.path.join(src, f)))
flat = lambda a: [int(v) if float(v).is_integer() else float(v) for v in np.asarray(a).ravel()]
def save(name, obj):
    json.dump(obj, open(os.path.join(out, name), 'w'), separators=(',', ':'), ensure_ascii=False)

osm = [(i, t, a) for i, _, t, a in read('osm.json') if i[0] != 'r' and a and a[0][0] < -81.6 and a[0][1] < 12.7]
ways = [(i, t, a) for i, t, a in osm if i[0] == 'w' and len(a) > 1]
coast = sorted((g for g in polygonize([s.LineString(a) for _, t, a in ways if t.get('natural') == 'coastline']) if g.centroid.x < -81.6), key=lambda g: -g.area)
closed = lambda a: len(a) > 3 and a[0] == a[-1]

# OSM-laag (ODbL)
WIDTH = dict(trunk=9, primary=9, secondary=8, tertiary=6.5, unclassified=5, residential=5, living_street=4.5, service=4, track=3, pedestrian=4, footway=1.8, path=1.5, cycleway=2, steps=1.8)
roads = []
for i, t, a in ways:
    k = t.get('highway', '').replace('_link', '')
    if t.get('aeroway') in ('runway', 'taxiway'): k = t['aeroway']
    w = {'runway': 45, 'taxiway': 15}.get(k) or WIDTH.get(k)
    if not w or t.get('area') == 'yes': continue
    roads.append({'id': i, 'k': k, 'w': w, 'n': t.get('name', ''), 'o': {'yes': 1, '-1': -1}.get(t.get('oneway'), 1 if t.get('junction') == 'roundabout' else 0), 'b': int(t.get('bridge', 'no') != 'no'), 's': t.get('surface', ''), 'p': flat(xy(a))})
KEYS = ('amenity', 'shop', 'tourism', 'leisure', 'historic', 'aeroway', 'natural', 'man_made', 'office', 'craft', 'place', 'sport')
pois, areas, trees = [], [], []
for i, t, a in osm:
    if t.get('natural') == 'tree': trees += flat(xy(a))[:2]; continue
    k = next((f'{q}={t[q]}' for q in KEYS if q in t), None)
    if k and k != 'natural=coastline' and (t.get('name') or t.get('amenity')):
        g = s.Polygon(a) if closed(a) else s.LineString(a) if len(a) > 1 else s.Point(a[0])
        c = g.centroid.coords[0]
        pois.append({'id': i, 'k': k, 'n': t.get('name', ''), 'x': flat(xy([c]))[0], 'z': flat(xy([c]))[1]})
    area = next((f'{q}={t[q]}' for q in ('landuse', 'natural', 'leisure', 'aeroway', 'amenity') if q in t), None)
    if area and closed(a) and area != 'natural=coastline': areas.append({'k': area, 'n': t.get('name', ''), 'p': flat(xy(a[:-1]))})
land = [flat(xy(g.exterior.coords[:-1])) for g in coast]
save('osm.json', {'licentie': 'ODbL 1.0', 'bron': '© OpenStreetMap contributors', 'land': land, 'wegen': roads, 'plekken': pois, 'vlakken': areas, 'bomen': trees})

# Gebouwen: Google-contouren, verdiepingen uit IGAC waar die ruimtelijk past
igac = [f for p in ('g3', 'g12') for q in sorted(glob.glob(os.path.join(src, p + '_88001_*.geojson'))) for f in json.load(open(q))['features'] if f.get('geometry')]
shapes = [s.geometry.shape(f['geometry']) for f in igac]
tree = s.STRtree(shapes)
main = coast[0].union(s.union_all(coast)); s.prepare(main)
strips = s.union_all([s.LineString(np.array(r['p']).reshape(-1, 2)).buffer(r['w'] / 2) for r in roads if r['k'] in ('runway', 'taxiway')])
rows, dropped = [], 0
for r in csv.reader(gzip.open(os.path.join(src, 'google.csv.gz'), 'rt')):  # lat, lon, m2, zekerheid, wkt, pluscode
    y, x = float(r[0]), float(r[1])
    if float(r[3]) < .7 or not (-81.76 < x < -81.6 and 12.45 < y < 12.62): continue
    g = s.from_wkt(r[4])
    if g.geom_type == 'MultiPolygon': g = max(g.geoms, key=lambda q: q.area)
    if not main.contains(g.centroid): dropped += 1; continue
    p = s.Polygon(xy(g.simplify(4e-6).exterior.coords))
    if p.intersects(strips): dropped += 1; continue
    lv = max((int(igac[j]['properties'].get('NUMERO_PISOS') or 0) for j in tree.query(g.centroid, predicate='intersects')), default=0)
    rows.append([lv if lv <= 12 else 0, *flat(p.exterior.coords[:-1])])
save('gebouwen.json', {'licentie': 'CC BY-SA 4.0', 'bron': 'Google Open Buildings v3 (CC BY 4.0), verdiepingen IGAC november 2026 (CC BY-SA 4.0)', 'uitleg': '[verdiepingen of 0 = onbekend, x1, z1, x2, z2, ...]', 'gebouwen': rows})

# Hoogte: Copernicus GLO-30, 385 x 513 punten, stap 32 m, int16 in decimeters
dem = rasterio.open(os.path.join(src, '12.tif')); z = dem.read(1)
gx, gz = np.meshgrid(np.arange(-6144, 6145, 32), np.arange(-8192, 8193, 32))
c, r = (~dem.transform) * (LON + gx / KX, LAT + gz / KZ)
c, r = c - .5, r - .5; ci, ri = np.floor(c).astype(int), np.floor(r).astype(int); u, v = c - ci, r - ri
h = z[ri, ci] * (1 - u) * (1 - v) + z[ri, ci + 1] * u * (1 - v) + z[ri + 1, ci] * (1 - u) * v + z[ri + 1, ci + 1] * u * v
np.rint(np.maximum(h, 1) * 10).astype('<i2').tofile(os.path.join(out, 'hoogte.bin'))

def raster(items, w, hh, step):
    return rasterize(items, out_shape=(hh, w), transform=from_bounds(LON - w * step / 2 / KX, LAT + hh * step / 2 / KZ, LON + w * step / 2 / KX, LAT - hh * step / 2 / KZ, w, hh), dtype='uint8')
beach = [(s.Polygon(a), 2) for _, t, a in ways if t.get('natural') == 'beach' and closed(a)]
Image.fromarray(raster([(g, 1) for g in coast] + beach, 3072, 4096, 4)).save(os.path.join(out, 'grond.png'), optimize=True)
CL = {'Sand': 1, 'Coral/Algae': 2, 'Seagrass': 3, 'Rock': 4, 'Rubble': 5, 'Microalgal Mats': 6}
Image.fromarray(raster([(f['geometry'], CL.get(f['properties']['class_name'], 1)) for f in read('sabenthic.geojson')['features']], 2400, 2400, 10)).save(os.path.join(out, 'rif.png'), optimize=True)
print(dict(wegen=len(roads), plekken=len(pois), vlakken=len(areas), bomen=len(trees) // 2, land=len(land), gebouwen=len(rows), metVerdiepingen=sum(q[0] > 0 for q in rows), overgeslagen=dropped))
