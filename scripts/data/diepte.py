"""python scripts/data/diepte.py BRONMAP (numpy, pillow, rasterio)."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from rasterio.features import rasterize
from rasterio.transform import from_bounds

src = Path(sys.argv[1])
out = Path('data/san-andres')
w, h = 768, 1024
x, z = np.meshgrid((np.arange(w)+.5)*16-6144, (np.arange(h)+.5)*16-8192)
mx, mz = 111320*np.cos(np.radians(12.54)), 110600
lon, lat = x/mx-81.715, 12.54-z/mz
transform = from_bounds(-81.715-6144/mx, 12.54-8192/mz,
                        -81.715+6144/mx, 12.54+8192/mz, w, h)


def atlas(layer, codes, count):
    features = json.loads((src/f'sa{layer}.geojson').read_text())['features']
    assert len(features) == count
    return rasterize(((f['geometry'], codes.get(f['properties']['class_name'], 0))
                      for f in features), out_shape=(h, w), transform=transform)


habitat = atlas('benthic', {'Sand': 1, 'Seagrass': 2, 'Coral/Algae': 3}, 3796)
zone = atlas('geomorphic', {'Reef Crest': 1, 'Inner Reef Flat': 2,
             'Outer Reef Flat': 2, 'Shallow Lagoon': 3, 'Deep Lagoon': 9,
             'Reef Slope': 16, 'Sheltered Reef Slope': 12, 'Back Reef Slope': 7,
             'Plateau': 10}, 903)
# Bilineaire Terrarium-samples rond pixelcentra.
image = np.vstack([np.hstack([np.array(Image.open(src/f'8-{i}-{j}.png').convert('RGB'), float)
                             for i in [69, 70]]) for j in [118, 119]])
sea = 32768-image @ [256, 1, 1/256]
u = ((lon+180)/360*256-69)*256-.5
v = ((1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)*128-118)*256-.5
assert min(u.min(), v.min()) >= 0 and max(u.max(), v.max()) < 511
i, j = u.astype(int), v.astype(int)
a, b = u-i, v-j
raw = ((1-a)*sea[j,i]+a*sea[j,i+1])*(1-b)+((1-a)*sea[j+1,i]+a*sea[j+1,i+1])*b
# Afstand in acht richtingen tot land, tot 960 m.
mask = Image.new('L', (w,h))
for ring in json.loads((out/'osm.json').read_text())['land']:
    ImageDraw.Draw(mask).polygon([((x+6144)/16,(z+8192)/16) for x,z in zip(ring[::2],ring[1::2])], fill=1)
d = np.where(np.array(mask), 0., 960.)
for _ in range(60):
    p = np.pad(d, 1, mode='edge')
    for dx,dz in [(1,0),(0,1),(1,1),(1,-1)]:
        for sign in [-1,1]:
            l, k = 1+sign*dx, 1+sign*dz
            np.minimum(d,p[k:k+h,l:l+w]+16*np.hypot(dx,dz),out=d)
west = np.clip((-x-300)/1000,0,1)
shelf = 2+d*.014+west*np.maximum(d-125,0)*.095
model = np.where(zone, zone*.72+shelf*.28, shelf)
depth = model + np.clip(raw,0,70)*np.minimum(d/850,1)*np.where(zone,.05,.36)
depth = np.minimum(depth, 1.5+d*.15)
habitat[zone==1] = 3
packed = (np.clip(np.rint(depth),1,63).astype('uint8') | (habitat.astype('uint8')<<6))
(out/'diepte.bin').write_bytes(b'QW1\0'+packed.tobytes())
(out/'diepte.json').write_text(json.dumps({
    'doel':'Speldiepte, geen navigatiekaart. Not for navigation.',
    'licentie': 'ODbL 1.0 (kust), CC BY 4.0 (rif), publiek domein (NOAA, USGS)', 'indeling':'QW1 + nulbyte, daarna 768x1024 vanaf NW (-6144,-8192), cel 16 m. Lage 6 bits meters, hoge 2 onbekend/zand/zeegras/rif.',
    'kust':'© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright',
    'rif':'Allen Coral Atlas (CC BY 4.0), https://allencoralatlas.org/ (benthos en geomorfologie gerasterd en gemodelleerd)',
    'tiles':'AWS Terrain Tiles, Mapzen/Tilezen z8 https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
    'bron':'Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. DOC/NOAA/NESDIS/NCEI > National Centers for Environmental Information, NESDIS, NOAA, U.S. Department of Commerce. GMTED2010 and SRTM data courtesy of the U.S. Geological Survey. U.S. government material not subject to copyright protection in the United States.'
}, ensure_ascii=False, indent=2)+'\n')