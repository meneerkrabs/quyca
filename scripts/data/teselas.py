"""Teselas de Colombia a partir de OpenStreetMap y Copernicus GLO-30: mide tamaños y tiempos.

Uso desde la raíz del proyecto (numpy, rasterio, shapely y osmium):
  python scripts/data/teselas.py download [CARPETA]
      descarga las cuatro hojas DEM de 1° que cubren las muestras y comprueba su suma de comprobación.
  python scripts/data/teselas.py cuenta --pbf CO.osm.pbf [--tierra CARPETA] [--salida dist/teselas]
      recorre todo el país y cuenta por celda de 0,1° edificios, km de vías, lugares, zonas, árboles y costa.
  python scripts/data/teselas.py muestra --pbf CO.osm.pbf --dem CARPETA [--salida dist/teselas] [--datos data/teselas]
      construye las cuatro muestras en tres rejillas y dos formatos, mide y escribe medicion.json.
  python scripts/data/teselas.py estimar [--salida dist/teselas]
      extrapola el país entero a partir de medicion.json y recuento.json (medido frente a estimado).

Marco nacional: equirectangular, metros desde la esquina NO (-81,9; 13,5), x al este, z al sur.
La retícula de alturas es la de Copernicus GLO-30 (3600 muestras por grado), así las teselas vecinas
comparten exactamente la misma muestra en el borde. El resto de la rejilla está en grados.
"""
import argparse, hashlib, json, math, struct, sys, time, urllib.request, zlib
from pathlib import Path
import numpy as np, rasterio, shapely as s
import osmium
from rasterio.features import rasterize
from rasterio.transform import from_origin
from shapely.geometry import shape
from shapely.ops import polygonize

LON0, LAT0 = -81.9, 13.5
KX, KZ = 110585.9, 111195.1   # m por grado: esfera autálica de WGS84 (6371007,18 m), paralelo estándar de 6°
GLO = 3600                    # muestras por grado del DEM
REJILLAS = (0.05, 0.1, 0.25)
NIVEL = 6                     # nivel general de deflate y gzip; edificios QTS1 a nivel 9
PREDICTOR = True              # alturas como diferencias zigzag antes de deflate
MUESTRAS = [                  # nombre, lon y lat del punto de anclaje, hoja DEM
    ('ciudad', -74.0721, 4.5981, 'N04_00_W075_00'),    # Bogotá, Plaza de Bolívar (La Candelaria)
    ('pueblo', -75.571, 4.638, 'N04_00_W076_00'),      # Salento y Boquía, Valle de Cocora
    ('montanas', -75.3877, 4.6637, 'N04_00_W076_00'),   # Nevado del Tolima y el páramo de Letras
    ('costa', -75.534, 10.423, 'N10_00_W076_00'),      # Cartagena, ciudad amurallada
]
HOJAS = {                     # sha256 de cada COG de 1° en copernicus-dem-30m.s3.amazonaws.com
    'N04_00_W074_00': '22a459964b0a233acf6263c409d97d7a468ae339b241905db655d37e54e34cca',
    'N04_00_W075_00': '01434300ecd2be4a226fb863b9a88df15e01e42c07ba02bf8aed2125049d1da8',
    'N04_00_W076_00': 'f820c6b03d629d3d4bfd8728412b24b754a621799fad0e1a8afd6e01b0c4f547',
    'N10_00_W076_00': 'a937438ce2d2899d080427f264f8c0472519e490a1c07e1a1a9b5e1459e61e65',
}
BRON_OSM = '© OpenStreetMap contributors, extracto de Geofabrik'
BRON_DEM = ('Relieve de San Andrés (data/san-andres/hoogte.bin) y de las teselas (data/teselas), sin aval oficial: '
            'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. '
            'The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.')
LICENCIA_OSM = 'ODbL 1.0'
LICENCIA_DEM = 'https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf'
ANCHO = dict(trunk=9, primary=9, secondary=8, tertiary=6.5, unclassified=5, residential=5, living_street=4.5,
             service=4, track=3, pedestrian=4, footway=1.8, path=1.5, cycleway=2, steps=1.8, runway=45, taxiway=15)
CLASES = {k: i for i, k in enumerate(ANCHO)}
SUPERFICIE = ['asphalt', 'paved', 'unpaved', 'gravel', 'concrete', 'dirt', 'compacted', 'paving_stones',
              'cobblestone', 'ground', 'sand', 'grass', 'metal', 'wood', 'sett', 'concrete:plates']
CLAVES_LUGAR = ('amenity', 'shop', 'tourism', 'leisure', 'historic', 'aeroway', 'natural', 'man_made', 'office', 'craft', 'place', 'sport')
CLAVES_ZONA = ('landuse', 'natural', 'leisure', 'aeroway', 'amenity')
SECCIONES = ['alturas', 'nombres', 'vias', 'edificios', 'lugares', 'zonas', 'arboles', 'costa']
CAPAS_CUENTA = ['edificios', 'vias_km', 'lugares', 'zonas', 'arboles', 'costa_km']
TIERRA_GRUESA = None          # tierra de Natural Earth 10m, si se dio --tierra: clasifica las caras de la costa


def sha256(datos):
    return hashlib.sha256(datos).hexdigest()


def sha_archivo(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        for bloque in iter(lambda: f.read(1 << 24), b''):
            h.update(bloque)
    return h.hexdigest()


def celda(lon, lat, g):
    return math.floor(lon / g), math.floor(lat / g)


def tesela(ix, iz, g):
    """Geometría de una tesela: esquina NO en metros, retícula nativa del DEM, paso en metros."""
    lon0, lat0 = ix * g, iz * g
    n = round(g * GLO)
    W, H = KX * g, KZ * g
    return dict(ix=ix, iz=iz, g=g, lon0=lon0, lat0=lat0, nx=n, nz=n, dx=W / n, dz=H / n,
                X0=KX * (lon0 - LON0), Z0=KZ * (LAT0 - lat0 - g), W=W, H=H)


def archivo(ix, iz):
    return f't{ix}_{iz}.tesela'


# ---------------------------------------------------------------- fuentes
def download(carpeta):
    carpeta = Path(carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    for hoja, suma in HOJAS.items():
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{hoja}_DEM/Copernicus_DSM_COG_10_{hoja}_DEM.tif'
        destino = carpeta / f'{hoja}.tif'
        if destino.exists() and sha_archivo(destino) == suma:
            print(hoja, 'ya presente')
            continue
        inicio = time.monotonic()
        with urllib.request.urlopen(url, timeout=120) as r:
            datos = r.read()
        if sha256(datos) != suma:
            raise ValueError('versión desconocida del DEM; revisa la fuente')
        destino.write_bytes(datos)
        print(hoja, len(datos), f'{time.monotonic() - inicio:.1f} s')


# ---------------------------------------------------------------- OSM: un solo recorrido
class Recolector(osmium.SimpleHandler):
    """Cuenta por celda de 0,1° (sin recuadro) o reúne la geometría de un recuadro (lon w, lat n, lon e, lat s)."""

    def __init__(self, recuadro=None):
        super().__init__()
        self.recuadro = recuadro
        self.cuentas = {}
        self.vias, self.edificios, self.lugares, self.zonas, self.arboles, self.costa = [], [], [], [], [], []
        self.descartadas = 0
        self.colombia = None
        self.wkb = osmium.geom.WKBFactory()

    def cuenta(self, lon, lat, capa, cantidad=1):
        k = celda(lon, lat, 0.1)
        self.cuentas.setdefault(k, [0.0] * len(CAPAS_CUENTA))[CAPAS_CUENTA.index(capa)] += cantidad

    def dentro(self, lon, lat, margen):
        if not self.recuadro: return False
        w, n, e, s_ = self.recuadro
        return w - margen <= lon <= e + margen and s_ - margen <= lat <= n + margen

    def caja(self):
        w, n, e, s_ = self.recuadro
        return s.box(w, s_, e, n)

    def node(self, o):
        if not len(o.tags): return
        lon, lat = o.location.lon, o.location.lat
        if o.tags.get('natural') == 'tree':
            if self.recuadro:
                if self.dentro(lon, lat, 0): self.arboles.append((lon, lat))
            else:
                self.cuenta(lon, lat, 'arboles')
            return
        k = next((f'{q}={o.tags[q]}' for q in CLAVES_LUGAR if q in o.tags), None)
        if not k or not (o.tags.get('name') or o.tags.get('amenity')): return
        if self.recuadro:
            if self.dentro(lon, lat, 0): self.lugares.append((k, o.tags.get('name', ''), lon, lat))
        else:
            self.cuenta(lon, lat, 'lugares')

    def geometria(self, fn, o):
        """WKB a shapely; las relaciones incompletas del extracto se descartan."""
        try:
            return s.from_wkb(fn(o))
        except (RuntimeError, osmium.InvalidLocationError, s.errors.ShapelyError):
            self.descartadas += 1
            return None

    def way(self, o):
        # La costa, cerrada (islas) o no, y las vías abiertas; el resto de vías cerradas llega como área por area().
        t = o.tags
        if not len(t): return
        if t.get('natural') == 'coastline':
            # Pocas vías en todo el país: se guardan todas, sin recuadro, para cerrar la tierra de cada tesela.
            if self.recuadro:
                g = self.geometria(self.wkb.create_linestring, o)
                if g is not None: self.costa.append(g)
            else:
                self.cuenta(o.nodes[0].lon, o.nodes[0].lat, 'costa_km', osmium.geom.haversine_distance(o.nodes) / 1000)
            return
        if o.is_closed(): return
        if 'highway' in t and t.get('area') != 'yes':
            k = t.get('highway').replace('_link', '')
            if k not in ANCHO: return
        elif t.get('aeroway') in ('runway', 'taxiway'):
            k = t['aeroway']
        else:
            return
        if not o.nodes: return
        lon, lat = o.nodes[0].lon, o.nodes[0].lat
        if self.recuadro:
            if not self.dentro(lon, lat, 0.02): return
            g = self.geometria(self.wkb.create_linestring, o)
            if g is None or not self.caja().intersects(g): return
            self.vias.append((o.id, k, ANCHO[k], t.get('name', ''),
                              {'yes': 1, '-1': -1}.get(t.get('oneway'), 1 if t.get('junction') == 'roundabout' else 0),
                              int(t.get('bridge', 'no') != 'no') | int(t.get('tunnel', 'no') != 'no') << 1,
                              SUPERFICIE.index(t['surface']) + 1 if t.get('surface') in SUPERFICIE else 0, g))
        else:
            self.cuenta(lon, lat, 'vias_km', osmium.geom.haversine_distance(o.nodes) / 1000)

    def area(self, o):
        # Toda vía cerrada y toda relación multipolígono, como área.
        t = o.tags
        ident = o.orig_id if o.from_way else o.id
        if t.get('ISO3166-1') == 'CO' and t.get('admin_level') == '2':
            # El límite del país decide qué celdas de 0,1° son de Colombia y no de sus vecinos.
            self.colombia = self.geometria(self.wkb.create_multipolygon, o)
        elif 'building' in t and t['building'] != 'no':
            g = self.geometria(self.wkb.create_multipolygon, o)
            if g is not None: self.area_simple(ident, t, g)
        else:
            k = next((f'{q}={t[q]}' for q in CLAVES_ZONA if q in t), None)
            if k and k != 'natural=coastline':
                g = self.geometria(self.wkb.create_multipolygon, o)
                if g is not None: self.area_simple(ident, t, g, k)

    def area_simple(self, ident, t, g, clase=None):
        if g.is_empty: self.descartadas += 1; return
        x, y = g.representative_point().coords[0]
        if clase is None:
            nivel = int(t['building:levels']) if t.get('building:levels', '').isdigit() else 0
            if self.recuadro:
                if self.dentro(x, y, 0.02) and self.caja().intersects(g): self.edificios.append((nivel, g))
            else:
                self.cuenta(x, y, 'edificios')
        else:
            if self.recuadro:
                if self.dentro(x, y, 0.02) and self.caja().intersects(g): self.zonas.append((clase, t.get('name', ''), g))
            else:
                self.cuenta(x, y, 'zonas')


def recorrer(pbf, manejador):
    inicio = time.perf_counter()
    manejador.apply_file(str(pbf), idx='flex_mem', locations=True)
    return time.perf_counter() - inicio


def cargar_tierra(carpeta):
    """Natural Earth 10m land y minor islands (dominio público): qué celdas de 0,1° tienen tierra."""
    shapes = []
    for nombre in ('ne_10m_land.geojson', 'ne_10m_minor_islands.geojson'):
        d = json.loads((Path(carpeta) / nombre).read_text())
        shapes += [shape(f['geometry']) for f in d['features']]
    return s.union_all(shapes).intersection(s.box(-81.9, -4.4, -66.8, 13.5))


def contar(args):
    r = Recolector()
    segundos = recorrer(args.pbf, r)
    tierra = cargar_tierra(args.tierra) if args.tierra else None
    if tierra is not None and r.colombia is not None and not r.colombia.is_empty:
        # Solo Colombia: el recuadro del país incluye trozos de Venezuela, Brasil, Perú, Ecuador y Panamá.
        tierra = tierra.intersection(s.make_valid(r.colombia).buffer(0))
    celdas = {}
    for (ix, iz), valores in r.cuentas.items():
        t = tierra.intersects(s.Point(ix * .1 + .05, iz * .1 + .05)) if tierra is not None else None
        celdas[f'{ix},{iz}'] = dict(ix=ix, iz=iz, tierra=t, **{k: round(v, 3) for k, v in zip(CAPAS_CUENTA, valores)})
    if tierra is not None:
        # Las celdas con tierra pero sin nada de OSM también necesitan tesela de alturas.
        minx, miny, maxx, maxy = tierra.bounds
        for ix in range(math.floor(minx / .1), math.floor(maxx / .1) + 1):
            for iz in range(math.floor(miny / .1), math.floor(maxy / .1) + 1):
                if f'{ix},{iz}' not in celdas and tierra.intersects(s.Point(ix * .1 + .05, iz * .1 + .05)):
                    celdas[f'{ix},{iz}'] = dict(ix=ix, iz=iz, tierra=True, **{k: 0 for k in CAPAS_CUENTA})
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    resumen = resumen_celdas(celdas)
    resumen.update(limites_osm=r.colombia is not None, limites_km2=round(r.colombia.area * 111.2 * 111.2, 0) if r.colombia is not None else None)
    informe = dict(pbf=Path(args.pbf).name, bytes=Path(args.pbf).stat().st_size, sha256=sha_archivo(args.pbf),
                   segundos=round(segundos, 1), rejilla=0.1, celdas=celdas, resumen=resumen)
    (salida / 'recuento.json').write_text(json.dumps(informe, separators=(',', ':')))
    print(f'recorrido {segundos:.0f} s, {len(celdas)} celdas con datos o tierra, límite OSM {"sí" if r.colombia is not None else "no"}')
    print(json.dumps(resumen, indent=1))


def resumen_celdas(celdas):
    clases = {'ciudad': (5000, math.inf), 'pueblo': (500, 5000), 'rural': (0, 500)}
    out = {}
    for nombre, (lo, hi) in clases.items():
        filas = [c for c in celdas.values() if c['tierra'] and lo <= c['edificios'] < hi]
        out[nombre] = dict(celdas=len(filas), **{k: round(sum(c[k] for c in filas), 1) for k in CAPAS_CUENTA})
    out['con_costa'] = sum(1 for c in celdas.values() if c['tierra'] and c['costa_km'] > 0)
    out['total_tierra'] = sum(1 for c in celdas.values() if c['tierra'])
    out['sin_tierra_con_datos'] = sum(1 for c in celdas.values() if not c['tierra'])
    return out


# ---------------------------------------------------------------- DEM y costa
def leer_alturas(dems, t, carpeta):
    """Muestras nativas GLO-30 de la tesela (nx+1 × nz+1, fila 0 al norte) en decímetros desde la base.
    La fila j está en lat0 + g - j·g/nz: el índice de píxel disminuye hacia el sur y la fila del ráster aumenta."""
    col0, fila0 = round(t['lon0'] * GLO), round((t['lat0'] + t['g']) * GLO)
    z = np.empty((t['nz'] + 1, t['nx'] + 1), dtype=np.float32)
    for cq in {math.floor(c / GLO) for c in (col0, col0 + t['nx'])}:
        cs = [c for c in range(col0, col0 + t['nx'] + 1) if math.floor(c / GLO) == cq]
        for fq in {math.floor(f / GLO) for f in (fila0, fila0 - t['nz'])}:
            hoja = f'N{fq:02d}_00_W{-cq:03d}_00'
            if hoja not in dems:
                dems[hoja] = rasterio.open(Path(carpeta) / f'{hoja}.tif')
            js = [j for j in range(t['nz'] + 1) if math.floor((fila0 - j) / GLO) == fq]
            fila_raster = (fq + 1) * GLO - (fila0 - js[0])
            ventana = dems[hoja].read(1, window=rasterio.windows.Window(cs[0] % GLO, fila_raster, len(cs), len(js)))
            z[np.ix_(js, [c - col0 for c in cs])] = ventana
    if not np.isfinite(z).all():
        raise ValueError('altura ausente en el DEM')
    dm = np.rint(np.maximum(z, 1) * 10)
    base = int(dm.min())
    if dm.max() - base > 65535:
        raise ValueError('relieve mayor que 6553,5 m en una tesela')
    return base, (dm - base).astype('<u2'), float(z.max()), float(z.min())


def poligonos_tierra(lineas, caja, puntos, tierra_gruesa=None):
    """Caras cerradas con el borde del recuadro. Es tierra la cara cuyo punto representativo está en la
    tierra de Natural Earth, o un anillo cerrado con edificios (islotes que Natural Earth no trae)."""
    tramos = [g for g in (l.intersection(caja) for l in lineas) if not g.is_empty]
    if not tramos: return []
    caras = list(polygonize(tramos + [caja.exterior]))
    if not caras: return []
    tierra = []
    arbol = s.STRtree(caras)
    con_edificios = set()
    for x, y in puntos:
        con_edificios.update(int(i) for i in arbol.query(s.Point(x, y), predicate='within'))
    for i, cara in enumerate(caras):
        p = cara.representative_point()
        if tierra_gruesa is not None and tierra_gruesa.covers(p):
            tierra.append(cara)
        elif cara.boundary.intersection(caja.boundary).length == 0 and i in con_edificios:
            tierra.append(cara)
    return tierra


def raster_costa(geoms, W, H, paso):
    """Distancia con signo a la costa en unidades de píxel, 128 = costa; tierra positiva, mar negativa.
    La fila 0 es el norte (z = 0) y la última el sur, como el resto de la tesela."""
    w, h = round(W / paso), round(H / paso)
    # Las capas van en decímetros; el ráster, en metros.
    norte = s.transform(np.array(geoms, dtype=object), lambda c: np.column_stack([c[:, 0] / 10, -c[:, 1] / 10]))
    mask = rasterize([(g, 1) for g in norte], out_shape=(h, w), transform=from_origin(0, 0, paso, paso), dtype='uint8').astype(bool)
    borde = np.zeros_like(mask)
    borde[:, 1:] |= mask[:, 1:] != mask[:, :-1]
    borde[:, :-1] |= mask[:, 1:] != mask[:, :-1]
    borde[1:, :] |= mask[1:, :] != mask[:-1, :]
    borde[:-1, :] |= mask[1:, :] != mask[:-1, :]
    d = np.full((h, w), 1e6)
    d[borde] = 0
    xs = np.arange(w, dtype=float)
    D = math.sqrt(2)
    def pasa(prev, cur):
        cur = np.minimum(cur, prev + 1)
        cur[1:] = np.minimum(cur[1:], prev[:-1] + D)
        cur[:-1] = np.minimum(cur[:-1], prev[1:] + D)
        return cur
    for i in range(1, h):
        d[i] = np.minimum.accumulate(pasa(d[i - 1], d[i]) - xs) + xs
    for i in range(h - 2, -1, -1):
        cur = pasa(d[i + 1], d[i])[::-1]
        d[i] = (np.minimum.accumulate(cur - xs) + xs)[::-1]
    d = np.minimum(d, 126)
    return (128 + np.where(mask, d, -d)).astype('uint8'), w, h


# ---------------------------------------------------------------- codificación
def varints(valores):
    """Zigzag y LEB128 de un vector de enteros (x0, z0, x1, z1, ...)."""
    z = np.asarray(valores, dtype=np.int64)
    z = (z << 1) ^ (z >> 63)
    largo = 1 + (z >= 1 << 7) + (z >= 1 << 14) + (z >= 1 << 21)
    idx = np.arange(4)[None, :]
    cols = [(z >> (7 * i)) & 0x7F for i in range(4)]
    bytes_ = np.stack([np.where(largo > i, (cols[i] | np.where(largo > i + 1, 0x80, 0)).astype(np.uint8), 0) for i in range(4)], axis=1)
    return bytes_[idx < largo[:, None]].tobytes()


def deltas(coords, empieza):
    """Diferencias dentro de cada figura; el primer punto de cada figura es absoluto."""
    d = coords.copy()
    d[1:] -= coords[:-1]
    d[empieza[1:]] = coords[empieza[1:]]
    return d.reshape(-1)


def anillos(geoms, simplificar=0):
    """Coordenadas en dm (N, 2), inicio de cada anillo y número de anillos por figura."""
    coords, empieza, cuenta, largos = [], [], [], []
    k = 0
    for g in geoms:
        if simplificar:
            g = s.simplify(g, simplificar)
        n = 0
        for p in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])):
            for ring in [p.exterior, *p.interiors]:
                c = np.asarray(ring.coords)[:-1]
                coords.append(c); empieza.append(k); largos.append(len(c)); k += len(c); n += 1
        cuenta.append(n)
    if not coords:
        return np.zeros((0, 2), dtype=np.int64), np.zeros(0, int), cuenta, largos
    return np.vstack(coords), np.array(empieza), cuenta, largos


def lineas(geoms):
    coords, empieza, largos = [], [], []
    k = 0
    for g in geoms:
        for p in ([g] if g.geom_type == 'LineString' else getattr(g, 'geoms', [])):
            if p.geom_type != 'LineString': continue
            c = np.asarray(p.coords)
            coords.append(c); empieza.append(k); largos.append(len(c)); k += len(c)
    if not coords:
        return np.zeros((0, 2), dtype=np.int64), np.zeros(0, int), largos
    return np.vstack(coords), np.array(empieza), largos


def exteriores(geoms):
    for g in geoms:
        for p in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])):
            yield np.asarray(p.exterior.coords)[:-1]


def codificar_json(capas):
    """El esquema de San Andrés con diferencias en decímetros por eje, como src/compact.js."""
    def delta(c):
        c = np.asarray(c, dtype=np.int64).copy(); c[1:] -= c[:-1]
        return c.reshape(-1).tolist()
    osm = dict(bron=BRON_OSM, licentie=LICENCIA_OSM, tierra=[delta(c) for c in exteriores(capas['tierra'])],
               wegen=[dict(id=v[0], k=v[1], w=v[2], n=v[3], o=v[4], b=v[5] >> 1, s=SUPERFICIE[v[6] - 1] if v[6] else '', p=delta(np.asarray(v[7].coords)))
                      for v in capas['vias']],
               plekken=[dict(k=k, n=n, x=x, z=z) for k, n, x, z in capas['lugares']],
               vlakken=[dict(k=k, n=n, p=delta(c)) for (k, n, _), c in zip(capas['zonas'], exteriores([g for _, _, g in capas['zonas']]))],
               bomen=delta(capas['arboles']) if len(capas['arboles']) else [])
    geb = dict(bron=BRON_OSM, licentie=LICENCIA_OSM, gebouwen=[[lv, *delta(c)] for (lv, _), c in zip(capas['edificios'], exteriores([g for _, g in capas['edificios']]))])
    return (json.dumps(osm, separators=(',', ':'), ensure_ascii=False) + json.dumps(geb, separators=(',', ':'), ensure_ascii=False)).encode('utf-8')


def codificar_binario(t, capas, alturas, predictor=PREDICTOR):
    """Formato QTS1: cabecera de 40 bytes, tabla de ocho secciones y cada sección con deflate propio."""
    base, muestras = alturas
    nombres, texto = {}, bytearray()
    def nombre(n):
        if not n: return 0xFFFF
        if n not in nombres:
            nombres[n] = len(nombres)
            b = n.encode('utf-8'); texto.extend(struct.pack('<H', len(b))); texto.extend(b)
        return nombres[n]
    secciones = [None] * 8
    plano = muestras.reshape(-1).astype(np.int64)
    secciones[0] = struct.pack('<i', base) + (varints(np.concatenate([[plano[0]], plano[1:] - plano[:-1]])) if predictor else muestras.tobytes())
    vias = capas['vias']
    for v in vias: nombre(v[3])
    for l in capas['lugares']: nombre(l[0]); nombre(l[1])
    for z in capas['zonas']: nombre(z[0]); nombre(z[1])
    secciones[1] = bytes(texto)
    coords, empieza, largos = lineas([v[7] for v in vias])
    cuerpo = bytearray(struct.pack('<I', len(vias)))
    for v, n in zip(vias, largos):
        cuerpo += struct.pack('<QBBbbBHH', v[0], CLASES[v[1]], round(v[2] * 2), v[4], v[5], v[6], nombre(v[3]), n)
    if len(coords): cuerpo += varints(deltas(coords, empieza))
    secciones[2] = bytes(cuerpo)
    coords, empieza, cuenta, largos = anillos([g for _, g in capas['edificios']], 2)
    cuerpo = bytearray(struct.pack('<I', len(cuenta)))
    for (lv, _), n in zip(capas['edificios'], cuenta): cuerpo += struct.pack('<BB', min(lv, 255), n)
    for n in largos: cuerpo += struct.pack('<H', n)
    if len(coords): cuerpo += varints(deltas(coords, empieza))
    secciones[3] = bytes(cuerpo)
    cuerpo = bytearray(struct.pack('<I', len(capas['lugares'])))
    for k, n, _, _ in capas['lugares']: cuerpo += struct.pack('<HH', nombre(k), nombre(n))
    if capas['lugares']: cuerpo += varints(np.array([(x, z) for _, _, x, z in capas['lugares']], dtype=np.int64).reshape(-1))
    secciones[4] = bytes(cuerpo)
    coords, empieza, cuenta, largos = anillos([g for _, _, g in capas['zonas']], 2)
    cuerpo = bytearray(struct.pack('<I', len(cuenta)))
    for (k, n, _), c in zip(capas['zonas'], cuenta): cuerpo += struct.pack('<HHB', nombre(k), nombre(n), c)
    for n in largos: cuerpo += struct.pack('<I', n)
    if len(coords): cuerpo += varints(deltas(coords, empieza))
    secciones[5] = bytes(cuerpo)
    secciones[6] = struct.pack('<I', len(capas['arboles'])) + (varints(capas['arboles'].reshape(-1)) if len(capas['arboles']) else b'')
    if capas.get('raster') is not None:
        r, w, h = capas['raster']
        secciones[7] = struct.pack('<HHB', w, h, capas['paso_raster']) + r.tobytes()
    flags = int(predictor) | (2 if capas.get('raster') is not None else 0)
    cabecera = struct.pack('<4sHHiiHHiiHHB7x', b'QTS1', 2, round(t['g'] * 1000), t['ix'], t['iz'], t['nx'], t['nz'],
                           round(t['X0'] * 100), round(t['Z0'] * 100), 0, 0, flags)
    tabla, comprimido = b'', []
    for nombre_capa, crudo in zip(SECCIONES, secciones):
        nivel = 9 if nombre_capa == 'edificios' else NIVEL
        z = zlib.compress(crudo, nivel) if crudo is not None else b''
        comprimido.append(z)
        tabla += struct.pack('<II', len(crudo) if crudo is not None else 0, len(z))
    return cabecera + tabla + b''.join(comprimido), [len(c) if c is not None else 0 for c in secciones], [len(z) for z in comprimido]


# ---------------------------------------------------------------- muestra
def proyecta(geoms, X0, Z0):
    """De grados a decímetros locales (x al este, z al sur desde la esquina NO de la tesela)."""
    geoms = np.array(geoms, dtype=object)
    c = s.get_coordinates(geoms)
    return s.set_coordinates(geoms, np.column_stack([np.rint((KX * (c[:, 0] - LON0) - X0) * 10), np.rint((KZ * (LAT0 - c[:, 1]) - Z0) * 10)]))


def recorta(geoms, caja):
    """Recorta cada polígono con el recuadro (1 a 1); devuelve también qué filas quedan no vacías."""
    geoms = np.array(geoms, dtype=object)
    dentro = s.within(geoms, caja)
    if not dentro.all():
        mejores = []
        for g in s.intersection(geoms[~dentro], caja):
            if g.geom_type == 'Polygon': mejores.append(g)
            elif hasattr(g, 'geoms'):
                partes = [p for p in g.geoms if p.geom_type == 'Polygon']
                mejores.append(max(partes, key=lambda p: p.area) if partes else g)
            else: mejores.append(g)
        geoms[~dentro] = np.array(mejores, dtype=object)
    viva = (s.get_type_id(geoms) == 3) & ~s.is_empty(geoms)
    return geoms, viva


def partes(g):
    """Los polígonos de una figura: las áreas de OSM llegan como multipolígonos."""
    if g.geom_type == 'Polygon': return [g]
    return [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']


def indices(r):
    """Índices espaciales del recorrido: sin ellos cada tesela compara contra el millón de edificios."""
    geoms = lambda lista: np.array(lista, dtype=object) if lista else np.array([], dtype=object)
    return dict(vias=s.STRtree(geoms([v[7] for v in r.vias])), edificios=s.STRtree(geoms([g for _, g in r.edificios])),
                zonas=s.STRtree(geoms([g for _, _, g in r.zonas])), costa=s.STRtree(geoms(r.costa)) if r.costa else None)


def preparar(t, r, ind):
    """Recorta al recuadro de la tesela, proyecta a dm locales y separa por capa."""
    escala = round(1 / t['g'])
    ix, iz = t['ix'], t['iz']
    # Ambos recortes deben recibir exactamente la misma coordenada de frontera.
    caja = s.box(ix / escala, iz / escala, (ix + 1) / escala, (iz + 1) / escala)
    X0, Z0 = t['X0'], t['Z0']
    capas = {}
    vias = []
    for i in ind['vias'].query(caja, predicate='intersects'):
        v = r.vias[i]; g = v[7]
        if caja.covers(g): partes_ = [g]
        else:
            g = g.intersection(caja)
            partes_ = [g] if g.geom_type == 'LineString' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'LineString']
        vias += [(*v[:7], p) for p in partes_]
    # Redondear en el marco nacional antes de restar el ancla en dm.
    origen = np.array([(round(m * 100) + 5) // 10 for m in (X0, Z0)])
    lineas_via = np.array([v[7] for v in vias], dtype=object)
    c = s.get_coordinates(lineas_via)
    mundo = np.column_stack([KX * (c[:, 0] - LON0), KZ * (LAT0 - c[:, 1])])
    locales = s.set_coordinates(lineas_via, np.floor(mundo * 10 + 0.5) - origen)
    capas['vias'] = [(*v[:7], g) for v, g in zip(vias, locales)]
    edificios = [(r.edificios[i][0], p) for i in ind['edificios'].query(caja, predicate='intersects') for p in partes(r.edificios[i][1])]
    # El centro de la envolvente asigna cada polígono completo, incluidos sus patios.
    limites = s.bounds(np.array([p for _, p in edificios], dtype=object))
    # OSM almacena grados en unidades de 1e-7; evita que un empate cambie por redondeo.
    doble_centro = np.rint((limites[:, :2] + limites[:, 2:]) * 1e7)
    propios = np.all(np.floor(doble_centro * escala / 2e7) == [ix, iz], axis=1)
    seleccion = [e for e, propio in zip(edificios, propios) if propio]
    geoms = proyecta([p for _, p in seleccion], X0, Z0)
    capas['edificios'] = [(e[0], g) for e, g in zip(seleccion, geoms)]
    zonas = [(r.zonas[i][0], r.zonas[i][1], p) for i in ind['zonas'].query(caja, predicate='intersects') for p in partes(r.zonas[i][2])]
    geoms, viva = recorta([z[2] for z in zonas], caja)
    geoms = proyecta(geoms[viva], X0, Z0)
    capas['zonas'] = [(z[0], z[1], g) for z, g in zip([z for z, v in zip(zonas, viva) if v], geoms)]
    puntos = [(x, y) for g in edificios[:20000] for x, y in s.get_coordinates(g[1])[:1]]
    costera = ind['costa'] is not None and len(ind['costa'].query(caja)) > 0
    tierra = poligonos_tierra(r.costa, s.box(t['lon0'] - .05, t['lat0'] - .05, t['lon0'] + t['g'] + .05, t['lat0'] + t['g'] + .05), puntos, TIERRA_GRUESA) if costera else [caja]
    gruesa = TIERRA_GRUESA.intersection(caja) if (costera and TIERRA_GRUESA is not None) else None
    if gruesa is not None and not gruesa.is_empty and (sum(g.area for g in tierra) < 0.8 * gruesa.area or any(g.area > 2.5 * gruesa.area for g in tierra)):
        # La costa de OSM tiene cabos sueltos (hoy en la bahía de Cartagena) y el mar se une a la tierra en una sola cara:
        # la tierra grosera de Natural Earth evita un mar donde hay ciudad o una ciudad donde hay mar.
        tierra = [gruesa]
    if not tierra: tierra = [caja]
    capas['tierra'] = list(proyecta([g.intersection(caja) for g in tierra if not g.is_empty], X0, Z0))
    def dentro(pts):
        # El borde cuenta para las dos teselas: los nodos importados suelen redondear al grado exacto.
        return s.intersects_xy(caja, pts[:, 0], pts[:, 1]) if len(pts) else np.zeros(0, dtype=bool)
    lugares = np.array([(lon, lat) for _, _, lon, lat in r.lugares], dtype=float).reshape(-1, 2)
    capas['lugares'] = [(k, n, round((KX * (lon - LON0) - X0) * 10), round((KZ * (LAT0 - lat) - Z0) * 10))
                        for (k, n, lon, lat), m in zip(r.lugares, dentro(lugares)) if m]
    puntos_arboles = np.array(r.arboles, dtype=float).reshape(-1, 2)
    arboles = puntos_arboles[dentro(puntos_arboles)]
    if len(arboles):
        x = np.rint((KX * (arboles[:, 0] - LON0) - X0) * 10)
        z = np.rint((KZ * (LAT0 - arboles[:, 1] - Z0)) * 10)
        arboles = np.column_stack([x, z]).astype(np.int64)
    else:
        arboles = np.zeros((0, 2), dtype=np.int64)
    capas['arboles'] = arboles[np.lexsort((arboles[:, 0], arboles[:, 1]))] if len(arboles) else arboles
    return capas


def medir(args):
    global TIERRA_GRUESA
    TIERRA_GRUESA = cargar_tierra(args.tierra) if args.tierra else None
    salida = Path(args.salida)
    salida.mkdir(parents=True, exist_ok=True)
    datos = Path(args.datos) if args.datos else None
    if datos: datos.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()
    t25 = [tesela(*celda(lon, lat, .25), .25) for _, lon, lat, _ in MUESTRAS]
    w = min(t['lon0'] for t in t25) - .02; e = max(t['lon0'] + .25 for t in t25) + .02
    s_ = min(t['lat0'] for t in t25) - .02; n = max(t['lat0'] + .25 for t in t25) + .02
    r = Recolector((w, n, e, s_))
    segundos_osm = recorrer(args.pbf, r)
    print(f'OSM: {segundos_osm:.0f} s, {len(r.edificios)} edificios, {len(r.vias)} vías, {len(r.lugares)} lugares, {len(r.zonas)} zonas, {len(r.arboles)} árboles, {r.descartadas} geometrías inválidas', flush=True)
    dems = {}
    ind = indices(r)
    filas = []
    # La vecina solo se publica para verificar el borde; no cambia las doce mediciones.
    vecina = ('vecina', -75.45, 4.65, 'N04_00_W076_00')
    publicadas = []
    for nombre, lon, lat, hoja in MUESTRAS + ([vecina] if datos else []):
        for g in ((0.1,) if nombre == 'vecina' else REJILLAS):
            ix, iz = celda(lon, lat, g)
            t = tesela(ix, iz, g)
            ini = time.perf_counter(); alturas = leer_alturas(dems, t, args.dem); t_alt = time.perf_counter() - ini
            ini = time.perf_counter(); capas = preparar(t, r, ind); t_prep = time.perf_counter() - ini
            ini = time.perf_counter(); capas['raster'] = raster_costa(capas['tierra'], t['W'], t['H'], 8); capas['paso_raster'] = 8; t_costa = time.perf_counter() - ini
            fila = dict(muestra=nombre, rejilla=g, ix=ix, iz=iz, hoja=hoja, km2=round(t['W'] * t['H'] / 1e6, 1), alturas_m=[alturas[3], alturas[2]], base_dm=alturas[0],
                        edificios=len(capas['edificios']), vias=len(capas['vias']), vias_km=round(sum(v[7].length for v in capas['vias']) / 1e4, 2),
                        lugares=len(capas['lugares']), zonas=len(capas['zonas']), arboles=len(capas['arboles']), tierra=len(capas['tierra']),
                        t_alturas=round(t_alt, 3), t_preparar=round(t_prep, 3), t_costa=round(t_costa, 3))
            ini = time.perf_counter(); js = codificar_json(capas); t_json = time.perf_counter() - ini
            ini = time.perf_counter(); gz = zlib.compress(js, NIVEL); t_gz = time.perf_counter() - ini
            # El esquema de JSON de San Andrés lleva las alturas aparte (hoogte.bin, int16 con base).
            hoogte = struct.pack('<i', alturas[0]) + alturas[1].tobytes()
            hoz = zlib.compress(hoogte, NIVEL)
            # Variantes de diseño: alturas a paso doble (60 m) y raster de costa a 4 m.
            sub = alturas[1][::2, ::2].reshape(-1).astype(np.int64)
            fila['alturas_60m'] = len(zlib.compress(struct.pack('<i', alturas[0]) + varints(np.concatenate([[sub[0]], sub[1:] - sub[:-1]])), NIVEL))
            fila['costa_4m'] = len(zlib.compress(raster_costa(capas['tierra'], t['W'], t['H'], 4)[0].tobytes(), NIVEL))
            fila.update(json_bytes=len(gz) + len(hoz), json_crudo=len(js) + len(hoogte), json_vectores_gzip=len(gz), hoogte_gzip=len(hoz), t_json=round(t_json, 3), t_gzip=round(t_gz, 3))
            for predictor, clave in ((False, 'binario_plano'), (True, 'binario')):
                ini = time.perf_counter(); bin_, crudo, comprimido = codificar_binario(t, capas, alturas[:2], predictor); t_bin = time.perf_counter() - ini
                fila[clave] = dict(bytes=sum(comprimido) + 104, crudo=104 + sum(crudo), t=round(t_bin, 3),
                                   secciones={k: v for k, v in zip(SECCIONES, comprimido)}, crudo_secciones={k: v for k, v in zip(SECCIONES, crudo)})
                if predictor == PREDICTOR and datos and g == 0.1:
                    (datos / archivo(ix, iz)).write_bytes(bin_)
                    fila['sha256'] = sha256(bin_)
                    publicadas.append(fila)
            if nombre != 'vecina': filas.append(fila)
            print(f"{nombre:9s} {g:5}  json {fila['json_crudo'] / 1e6:8.2f} MB crudo {fila['json_bytes'] / 1e6:7.3f} MB gzip {t_json + t_gz:6.2f} s | "
                  f"bin {fila['binario']['crudo'] / 1e6:8.2f} MB crudo {fila['binario']['bytes'] / 1e6:7.3f} MB {t_bin:6.2f} s | "
                  f"plano {fila['binario_plano']['bytes'] / 1e6:7.3f} MB | prep {t_prep:5.2f} s alt {t_alt:4.2f} s costa {t_costa:4.2f} s", flush=True)
    informe = dict(pbf=Path(args.pbf).name, bytes=Path(args.pbf).stat().st_size, sha256=sha_archivo(args.pbf), osm_segundos=round(segundos_osm, 1),
                   hojas=HOJAS, marco=dict(lon0=LON0, lat0=LAT0, KX=KX, KZ=KZ), maquina=sys.platform, python=sys.version.split()[0],
                   total_segundos=round(time.perf_counter() - t0, 1), filas=filas)
    (salida / 'medicion.json').write_text(json.dumps(informe, indent=1, ensure_ascii=False))
    if datos:
        escribir_indice(datos, publicadas, args)


def escribir_indice(datos, filas, args):
    indice = dict(formato='QTS1', version=2, rejilla=0.1, reticula='Copernicus GLO-30, 3600 muestras por grado, compartidas en los bordes',
                  marco=dict(lon0=LON0, lat0=LAT0, KX=KX, KZ=KZ), generado=time.strftime('%Y-%m-%d'),
                  fuentes=dict(osm=dict(pbf=Path(args.pbf).name, bytes=Path(args.pbf).stat().st_size, sha256=sha_archivo(args.pbf)), dem=HOJAS),
                  bron=f'{BRON_OSM}; {BRON_DEM}', licentie=f'Vectores y costa: {LICENCIA_OSM}; relieve: {LICENCIA_DEM}',
                  teselas=[dict(id=f"{f['ix']}_{f['iz']}", ix=f['ix'], iz=f['iz'], archivo=archivo(f['ix'], f['iz']), muestra=f['muestra'],
                                bytes=f['binario']['bytes'], sha256=f['sha256'], alturas_m=f['alturas_m'], edificios=f['edificios'],
                                vias_km=f['vias_km'], lugares=f['lugares'], zonas=f['zonas'], arboles=f['arboles']) for f in filas])
    (datos / 'indice.json').write_text(json.dumps(indice, indent=1, ensure_ascii=False))


def estimar(args):
    """Extrapolación nacional: bytes por unidad medidos en las muestras de 0,1° por los recuentos de cada celda."""
    salida = Path(args.salida)
    m = json.loads((salida / 'medicion.json').read_text())
    rc = json.loads((salida / 'recuento.json').read_text())
    filas = {f['muestra']: f for f in m['filas'] if f['rejilla'] == 0.1}

    def unidad(f):
        q = f['binario']['secciones']
        return dict(edificios=q['edificios'] / f['edificios'], vias=q['vias'] / f['vias_km'], lugares=q['lugares'] / max(f['lugares'], 1),
                    zonas=q['zonas'] / max(f['zonas'], 1), arboles=q['arboles'] / max(f['arboles'], 1), nombres=q['nombres'],
                    alturas=q['alturas'], alturas_60m=f['alturas_60m'], costa=q['costa'], costa_4m=f['costa_4m'],
                    hoogte=f['hoogte_gzip'],
                    t=f['t_preparar'] + f['t_alturas'] + f['t_costa'] + f['binario']['t'])
    u = {k: unidad(f) for k, f in filas.items()}
    celdas = [c for c in rc['celdas'].values() if c['tierra']]
    def clase(c): return 'ciudad' if c['edificios'] >= 5000 else 'pueblo' if c['edificios'] >= 500 else 'rural'
    por_clase = {}
    for c in celdas:
        d = por_clase.setdefault(clase(c), dict(celdas=0, edificios=0, vias_km=0, lugares=0, zonas=0, arboles=0, costa=0))
        d['celdas'] += 1; d['costa'] += c['costa_km'] > 0
        for k in ('edificios', 'vias_km', 'lugares', 'zonas', 'arboles'): d[k] += c[k]
    CLASE_MUESTRA = {'ciudad': 'ciudad', 'pueblo': 'pueblo', 'rural': 'montanas'}
    tiempo, vectores_clase = 0.0, {}
    for nombre, d in por_clase.items():
        q = u[CLASE_MUESTRA[nombre]]
        v = d['celdas'] * (104 + q['nombres'] + q['costa']) + d['edificios'] * q['edificios'] + d['vias_km'] * q['vias'] + d['lugares'] * q['lugares'] + d['zonas'] * q['zonas'] + d['arboles'] * q['arboles'] + d['costa'] * (u['costa']['costa_4m'] - q['costa'])
        vectores_clase[nombre] = v
        tiempo += d['celdas'] * q['t']
    vectores = sum(vectores_clase.values())
    # El JSON lleva todo en un archivo: se escala por la proporción JSON/binario de los vectores de cada muestra.
    proporcion = {k: f['json_vectores_gzip'] / (f['binario']['bytes'] - f['binario']['secciones']['alturas']) for k, f in filas.items()}
    json_vectores = sum(v * proporcion[CLASE_MUESTRA[k]] for k, v in vectores_clase.items())
    n = len(celdas)
    plano, montana = u['costa']['alturas'], max(q['alturas'] for q in u.values())
    plano60 = u['costa']['alturas_60m']
    relieve = {'todo_plano': n * plano, 'mixto_30_pct_montana': n * (0.3 * montana + 0.7 * plano), 'todo_montana': n * montana,
               'mixto_30_pct_montana_y_60m_en_llano': n * (0.3 * montana + 0.7 * plano60)}
    index_json = len(json.dumps(rc['celdas'][list(rc['celdas'])[0]])) + 60
    resultado = dict(
        celdas_tierra=n, por_clase=por_clase, bytes_por_unidad=u,
        binario=dict(vectores=vectores, vectores_por_clase=vectores_clase, alturas=relieve, total={k: vectores + v for k, v in relieve.items()}),
        # Mismas alturas con predictor para el JSON (hoogte.bin va aparte en su esquema); el int16 plano medido se da como referencia.
        json=dict(vectores=json_vectores, alturas=relieve, alturas_int16_plano=n * max(q['hoogte'] for q in u.values()), proporcion=proporcion,
                  total={k: json_vectores + v for k, v in relieve.items()}),
        indice_json_crudo=n * index_json,
        segundos_por_trabajo=dict(recorrido_osm=m['osm_segundos'], codificacion=tiempo, codificacion_por_clase={k: d['celdas'] * u[CLASE_MUESTRA[k]]['t'] for k, d in por_clase.items()}),
    )
    (salida / 'estimacion.json').write_text(json.dumps(resultado, indent=1))
    mb = lambda b: f'{b / 1e6:,.0f} MB'
    print(f"celdas con tierra en Colombia: {n}; " + ', '.join(f"{k} {d['celdas']} ({d['edificios']:,} edificios, {d['vias_km']:,.0f} km de vías, {d['costa']} con costa)" for k, d in por_clase.items()))
    print('binario QTS1: vectores', mb(vectores), '| alturas:', {k: mb(v) for k, v in relieve.items()})
    print('binario QTS1 total:', {k: mb(v) for k, v in resultado['binario']['total'].items()})
    print('JSON gzip, mismas alturas:', {k: mb(v) for k, v in resultado['json']['total'].items()}, '| con alturas int16 planas:', mb(resultado['json']['alturas_int16_plano'] + json_vectores))
    print('índice JSON crudo:', mb(resultado['indice_json_crudo']), '| codificación por tesela (s, M4):', {k: round(q['t'], 2) for k, q in u.items()}, '| recorrido OSM', m['osm_segundos'], 's')
    print('codificación total (s):', round(tiempo), resultado['segundos_por_trabajo']['codificacion_por_clase'])


parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
sub = parser.add_subparsers(dest='comando', required=True)
p = sub.add_parser('download'); p.add_argument('carpeta', nargs='?', default='dist/teselas/dem')
p = sub.add_parser('cuenta'); p.add_argument('--pbf', required=True); p.add_argument('--tierra'); p.add_argument('--salida', default='dist/teselas')
p = sub.add_parser('muestra'); p.add_argument('--pbf', required=True); p.add_argument('--dem', required=True); p.add_argument('--tierra'); p.add_argument('--salida', default='dist/teselas'); p.add_argument('--datos')
p = sub.add_parser('estimar'); p.add_argument('--salida', default='dist/teselas')
if __name__ == '__main__':
    args = parser.parse_args()
    {'download': lambda: download(args.carpeta), 'cuenta': lambda: contar(args), 'muestra': lambda: medir(args), 'estimar': lambda: estimar(args)}[args.comando]()
