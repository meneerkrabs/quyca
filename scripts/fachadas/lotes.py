"""Montar solo vistas aprobadas. Los índices internos y la revisión quedan fuera de los lotes."""
import json, os, sys
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
from cobertura import guardar
from vistas import nombre


def recortar(img):
    # Solo retirar filas continuas de cielo claro, nunca la primera cornisa.
    rgb = np.asarray(img.resize((80,img.height))).astype(int)
    r,g,b = rgb.transpose(2,0,1)
    cielo = ((b>=r-5) & (b>=g-5) & (b>170) & (g>115)).mean(axis=1)>.87
    inicio = max(0,min(int(img.height*.36),int(np.argmax(~cielo)))-22)
    return img.crop((0,inicio,img.width,img.height))


def montar(raiz,f,revision):
    vistas = [f['vistas'][int(j)-1] for j in revision['usar']]
    if not 1<=len(vistas)<=3 or len({v['foto'] for v in vistas})!=len(vistas): raise ValueError(f['id'])
    partes = []
    for v in vistas:
        with Image.open(raiz/'vistas'/nombre(f,v)) as imagen:
            parte = recortar(imagen)
            parte.thumbnail((1600//len(vistas),1200), Image.Resampling.LANCZOS)
            partes.append(parte)
    salida = Image.new('RGB',(sum(p.width for p in partes),max(p.height for p in partes)), '#24272b')
    x = 0
    for p in partes:
        salida.paste(p,(x,salida.height-p.height)); x+=p.width
    for a,b,c,d in revision.get('tapar',[]):
        if not (0<=a<c<=100 and 0<=b<d<=100): raise ValueError(f['id'])
        ImageDraw.Draw(salida).rectangle((a*salida.width/100,b*salida.height/100,
            c*salida.width/100,d*salida.height/100),fill='#292e35')
    return salida,dict(f,vistas=vistas)


def preparar(raiz):
    datos = json.loads((raiz/'cruce.json').read_text())
    revision = json.loads((raiz/'revision-barrio.json').read_text())
    frentes = [f for f in datos['frentes'] if str(f['id']) in revision]
    if len(frentes)!=len(revision): raise ValueError('Revisión ajena al inventario')
    salida = raiz/'candelaria'; temporal = raiz/'candelaria.nueva'
    temporal.mkdir()
    n = max(1,round(len(frentes)/100)); entregadas = []
    for i in range(n):
        lote = temporal/f'lote-{i+1:02d}'; lote.mkdir()
        with (lote/'lote.jsonl').open('w') as archivo:
            for f in frentes[i*len(frentes)//n:(i+1)*len(frentes)//n]:
                imagen,e = montar(raiz,f,revision[str(f['id'])]); entregadas.append(e)
                ruta = lote/f"{e['id']}.jpg"
                imagen.save(ruta,quality=93,subsampling=0)
                filas = [dict(autor=v['autor'],foto=v['foto'],fecha=v['fecha']) for v in e['vistas']]
                archivo.write(json.dumps(dict(id=e['id'],archivo=ruta.name,fotos=filas,licencia='CC BY-SA 4.0'))+'\n')
    if salida.exists(): raise FileExistsError('Conservar la entrega previa fuera de candelaria antes de sustituirla')
    temporal.rename(salida)
    guardar(raiz/'entregadas.json',entregadas)
    casas = len({f['huella'] for f in entregadas})
    print(n,'lotes',len(entregadas),'frentes',casas,'huellas de',datos['total'],round(100*casas/datos['total'],2),'%')


if __name__=='__main__':
    os.umask(0o077)
    preparar(Path(sys.argv[1]))
