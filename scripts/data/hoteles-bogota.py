"""Catálogo aparte del IDT. No se combina con OpenStreetMap ni interpreta SUBCATRNT."""
import hashlib
import json
import re
import subprocess
import unicodedata
from pathlib import Path

fuente = 'https://datosabiertos.bogota.gov.co/dataset/establecimiento-de-alojamiento-turistico-bogota'
archivo = 'https://datosabiertos.bogota.gov.co/dataset/316f1588-c5f3-4dc9-b91c-55d82c2e0d75/resource/cbb4c7f6-80d4-44d4-9835-159b793c0afa/download/eatu.geojson'
raw = subprocess.check_output(['curl', '-fsSL', '--retry', '2', archivo])
if hashlib.sha256(raw).hexdigest() != '32d3f463db64da725f26b97702f2b5cab73d0b28c93085fd1af3001faad2091f':
    raise ValueError('Nueva edición: revisar nombres personales, duplicados y fecha antes de publicar')
geo = json.loads(raw)
# Revisión manual conservadora por registro. También se omiten apartamentos individuales.
privados = {9570, 25228, 44608, 84535, 93407, 97960, 185325, 227461, 227529, 239435, 242400, 250532}
variantes = {38109, 72979}
hoteles = []
vistos = set()
for punto in geo['features']:
    p = punto['properties']
    rnt = p['REGNTURISM']
    nombre = ' '.join(p['NOMESTABLE'].split())
    clave = re.sub('[^A-Z0-9]', '', unicodedata.normalize('NFD', nombre.upper()))
    if rnt in privados | variantes or 'APTO ' in nombre or clave in vistos:
        continue
    vistos.add(clave)
    # La geometría está en EPSG:3857; las columnas ya son grados geográficos.
    hoteles.append([rnt, nombre, round(p['LATITUD'], 5), round(p['LONGITUD'], 5),
                    p['LOCALIDAD'], p['SECCATASTR']])
resultado = dict(bron=fuente, licentie='CC BY-SA 4.0', autor='Instituto Distrital de Turismo de Bogotá', fuente=fuente,
                 fecha='2025-12-11', licencia='CC BY-SA 4.0', originales=len(geo['features']),
                 campos=['rnt', 'nombre', 'latitud aproximada', 'longitud aproximada', 'localidad', 'sector'],
                 hoteles=hoteles)
salida = Path(__file__).resolve().parents[2] / 'data/bogota/hoteles.json'
salida.parent.mkdir(exist_ok=True)
salida.write_text(json.dumps(resultado, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')
print(len(hoteles), 'establecimientos')
