"""Genera por stdout solo el perfil oriental de prueba, sin red."""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import rasterio
from pyproj import Geod

nombre = 'Copernicus_DSM_COG_10_N04_00_W075_00_DEM'
ruta = Path(sys.argv[1])
sha = hashlib.sha256(ruta.read_bytes()).hexdigest()
if sha != '01434300ecd2be4a226fb863b9a88df15e01e42c07ba02bf8aed2125049d1da8':
    raise ValueError('Otra versión del DSM')
with rasterio.open(ruta) as src:
    dem = src.read(1, masked=True).filled(np.nan)
    inversa = ~src.transform


def altura(x, y):
    c, r = inversa * (x, y)
    c, r = np.asarray(c) - .5, np.asarray(r) - .5
    i, j = np.floor(c).astype(int), np.floor(r).astype(int)
    if np.any((i < 0) | (j < 0) | (i+1 >= dem.shape[1]) | (j+1 >= dem.shape[0])):
        raise ValueError('Fuera de la tesela')
    a, b = c-i, r-j
    z = ((1-a)*dem[j, i] + a*dem[j, i+1])*(1-b) + ((1-a)*dem[j+1, i] + a*dem[j+1, i+1])*b
    if not np.isfinite(z).all():
        raise ValueError('Faltan alturas')
    return z


lon, lat, ojos = -74.07560, 4.59845, 1.70
base = altura(lon, lat)
d, az = np.meshgrid(np.arange(600., 8201., 20.), np.arange(500, 1301)/10)
x, y, _ = Geod(ellps='WGS84').fwd(np.full_like(d, lon), np.full_like(d, lat), az, d)
dz = altura(x, y) - base - ojos - d*d/(2*6371008.8)
perfil = np.degrees(np.arctan2(dz, d)).max(axis=1)
print(json.dumps(dict(
    version=1, fuente='Copernicus DEM GLO-30 Public, COG AWS Last-Modified 2022-05-09T14:00:53Z, descarga 2027-01-01',
    url=f'https://copernicus-dem-30m.s3.amazonaws.com/{nombre}/{nombre}.tif', sha256=sha,
    licencia='https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf',
    aviso='produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
    exencion='Las organizaciones encargadas del programa Copernicus por ley o por delegación no incurren en responsabilidad alguna por ningún uso del Copernicus WorldDEM-30.',
    lat=lat, lon=lon, ojos=ojos, superficie=round(float(base), 3), elevaciones=perfil.round(4).tolist()
), ensure_ascii=False, allow_nan=False))
