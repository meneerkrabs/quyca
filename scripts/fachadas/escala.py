"""Estimador con reposición y probabilidad proporcional al número de edificios."""
import csv, json, statistics, sys
from pathlib import Path
from PIL import Image, ImageDraw

raiz = Path(sys.argv[1])
with (raiz/'cobertura.csv').open() as f:
    datos = {r['celda']:r for r in csv.DictReader(f)}
muestra = json.loads((raiz/'muestra.json').read_text())
observadas = [r for r in datos.values() if r['fuente']]
N = sum(int(r['edificios']) for r in datos.values())
print('Edificios, celdas, consultas completas, edificios consultados y fotos')
print(N,len(datos),len(observadas),sum(int(r['edificios']) for r in observadas),sum(int(r['fotos']) for r in observadas))

def estimar(campo):
    valores = [int(datos[k][campo])/int(datos[k]['edificios']) for k in muestra]
    media = statistics.mean(valores)
    error = 1.96*statistics.stdev(valores)/len(valores)**.5
    print(campo,media,error,round(media*N))
    return media*N

cerca = estimar('cerca30')
estimar('pendientes')
estimar('fotos')
pesos = {k:json.loads((raiz/(k+'.json')).read_text())['bytes'] for k in set(muestra)}
print('PBF descomprimido, GB estimados',N*statistics.mean(pesos[k]/int(datos[k]['edificios']) for k in muestra)/1e9)
lecturas = json.loads((raiz/'lecturas.json').read_text())
segundos = statistics.mean(f['segundos'] for f in lecturas.values())
print('segundos por frente, días locales, días a 420/h',segundos,cerca*segundos/86400,cerca/420/24)
archivo = raiz/'-732_71.json'
peso = archivo.stat().st_size
print('bytes tesela, GB estimados',peso,peso/len(json.loads(archivo.read_text())['fichas'])*cerca/1e9)
# El color no se interpola entre puntos ni representa superficie del departamento.
img = Image.open(raiz/'cobertura.png').resize((1700,1800),Image.Resampling.NEAREST)
dibujo = ImageDraw.Draw(img)
for r in observadas:
    x,y = map(int,r['celda'].split('_'))
    x,y = (x-4400)*2,(y-7500)*2
    dibujo.ellipse((x-3,y-3,x+3,y+3),fill='#00755f' if int(r['fotos']) else '#ad4c17')
for j,(titulo,color) in enumerate([('Colombia | Mapillary z14','#173154'),('Con fotos','#00755f'),
                                    ('Sin fotos en la consulta','#ad4c17'),('Pendiente con edificios','#888888')]):
    dibujo.text((1200,90+40*j),titulo,fill=color,font_size=24)
img.save(raiz/'mapa.png')
