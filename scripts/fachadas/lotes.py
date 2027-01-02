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
    if not isinstance(revision['usar'],str) or any(j not in '123' or int(j)>len(f['vistas']) for j in revision['usar']):
        raise ValueError(f['id'])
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


def preparar(raiz,hasta=1):
    datos = json.loads((raiz/'cruce.json').read_text())
    revision = json.loads((raiz/'revision-barrio.json').read_text())
    frentes = [f for f in datos['frentes'] if str(f['id']) in revision]
    if len(frentes)!=len(revision): raise ValueError('Revisión ajena al inventario')
    if not frentes or len({f['huella'] for f in frentes})!=len(frentes):
        raise ValueError('Elegir un frente por huella para el motor actual')
    salida = raiz/'candelaria'; salida.mkdir(exist_ok=True)
    n = max(1,round(len(frentes)/100)); entregadas = []
    for i in range(n):
        lote = salida/f'lote-{i+1:02d}'
        temporal = raiz/(lote.name+'.nuevo')
        grupo = frentes[i*len(frentes)//n:(i+1)*len(frentes)//n]
        sello = raiz/(lote.name+'.revision.json')
        plan = [[f,revision[str(f['id'])]] for f in grupo]
        if sello.exists() and json.loads(sello.read_text())!=plan:
            raise ValueError('La revisión cambió; conservar la entrega anterior y usar otra carpeta')
        if not sello.exists():
            if lote.exists() or temporal.exists(): raise FileExistsError(lote)
            guardar(sello,plan)
        if not lote.exists(): temporal.mkdir(exist_ok=True)
        filas = []
        for f,rev in plan:
            ruta = (lote if lote.exists() else temporal)/f"{f['id']}.jpg"
            if lote.exists() and not ruta.exists(): raise FileNotFoundError(ruta)
            if not ruta.exists():
                imagen,e = montar(raiz,f,rev)
                tmp = ruta.with_suffix('.tmp')
                imagen.save(tmp,'JPEG',quality=93,subsampling=0)
                tmp.replace(ruta)
            else:
                e = dict(f,vistas=[f['vistas'][int(j)-1] for j in rev['usar']])
            entregadas.append(e)
            fotos = [dict(autor=v['autor'],foto=v['foto'],fecha=v['fecha']) for v in e['vistas']]
            filas.append(json.dumps(dict(id=e['id'],archivo=ruta.name,fotos=fotos,licencia='CC BY-SA 4.0')))
        texto = '\n'.join(filas)+'\n'
        if not lote.exists():
            (temporal/'lote.jsonl').write_text(texto)
            temporal.rename(lote)
        elif (lote/'lote.jsonl').read_text()!=texto: raise ValueError(lote)
        guardar(raiz/'entregadas.json',entregadas)
        if i+1==hasta: break
    casas = len({f['huella'] for f in entregadas})
    print(i+1,'lotes',len(entregadas),'frentes',casas,'huellas de',datos['total'],round(100*casas/datos['total'],2),'%')


if __name__=='__main__':
    os.umask(0o077)
    preparar(Path(sys.argv[1]),int(sys.argv[2]) if len(sys.argv)>2 else 1)