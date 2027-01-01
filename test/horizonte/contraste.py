"""Referencia independiente de los ángulos geométricos, PyEphem 4.2.1."""
import json
from math import degrees
from pathlib import Path
import ephem

perfil = json.loads(Path(__file__).with_name('perfil.json').read_text())
o = ephem.Observer()
o.lat, o.lon = str(perfil['lat']), str(perfil['lon'])
o.elevation = perfil['superficie'] + perfil['ojos']
o.pressure = 0
for fecha in ('03/20 11:39', '06/21 11:46', '09/23 11:24', '12/21 12:03'):
    o.date = '2026/' + fecha
    s = ephem.Sun(o)
    print(o.date, 'UTC', round(degrees(s.az), 5), round(degrees(s.alt), 5))
