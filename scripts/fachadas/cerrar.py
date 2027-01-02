"""Cerrar un control local con máscaras opacas expresadas en porcentajes."""
import hashlib, json, os, random, sys
from pathlib import Path
from PIL import Image, ImageDraw
from medir import respuesta
from tercero import candidatos
from lector import muestra


def cerrar(raiz):
    carpeta = raiz/'candidatas-3'
    destino = raiz/'lote-3'
    control = raiz/'referencia-3.json'
    lote = raiz/'lote-esteban-3.jsonl'
    if any(p.exists() for p in (destino,control,lote)): raise FileExistsError('Lote ya cerrado')
    validas = {e['id']:e for e in candidatos(raiz)}
    # También cuentan las vistas descartadas antes de enviar el primer lote.
    anteriores = list(muestra(raiz))
    fotos = {e['foto'] for e in anteriores}
    edificios = {f"{e['tesela']}:{e['huella']}" for e in anteriores if 'tesela' in e}
    referencia,cola,vistas = {},[],{}
    for linea in (raiz/'revision-3.txt').read_text().splitlines():
        k,p,c,v,b,t,*zonas = linea.split()
        if b not in ('0','1','?'): raise ValueError(k)
        campos = dict(pisos=None if p=='?' else int(p),color=c,vanos=v,balcon=None if b=='?' else b=='1',techo=t)
        campos = {a:None if valor=='?' else valor for a,valor in campos.items()}
        if k in referencia or not respuesta(dict(id=int(k),campos=campos,lector='control',version='3')):
            raise ValueError('Control inválido: '+k)
        referencia[k] = campos
        d = json.loads((carpeta/f'{k}.json').read_text())
        if any(d[a]!=valor for a,valor in validas[int(k)].items()): raise ValueError('Origen incorrecto: '+k)
        if d['foto'] in fotos or d['edificio'] in edificios: raise ValueError('Repetida: '+k)
        if not d['autor'] or not d['fecha']: raise ValueError('Sin atribución: '+k)
        with Image.open(carpeta/f'{k}.jpg') as foto:
            vista = foto.convert('RGB')
        if max(vista.size)>1280: raise ValueError(k)
        for zona in zonas:
            x,y,u,w = map(int,zona.split(','))
            if not (0<=x<u<=100 and 0<=y<w<=100): raise ValueError(k)
            ImageDraw.Draw(vista).rectangle((x*vista.width//100,y*vista.height//100,
                                            u*vista.width//100,w*vista.height//100),fill='#505050')
        for borde in (.08,1.08):
            i = round(vista.width*borde/1.16)
            ImageDraw.Draw(vista).line((i,0,i,vista.height),fill='#00ffff',width=2)
        vistas[k] = vista
        cola.append(dict(id=int(k),archivo=f'{k}.jpg',autor=d['autor'],foto=d['foto'],fecha=d['fecha'],licencia='CC BY-SA 4.0'))
    if len(cola)!=60 or len({d['foto'] for d in cola})!=60 or len({d['id']//1000 for d in cola})<5:
        raise ValueError('Cobertura insuficiente')
    random.Random(284).shuffle(cola)
    cadena = ''.join(json.dumps(d,ensure_ascii=False)+'\n' for d in cola)
    if (Path.home()/'.config/quyca/mapillary-token').read_text().strip() in cadena or '://' in cadena:
        raise ValueError('Cola no apta')
    control.write_text(json.dumps(referencia,sort_keys=True)+'\n')
    print('Control:',hashlib.sha256(control.read_bytes()).hexdigest())
    destino.mkdir()
    for k,vista in vistas.items(): vista.save(destino/f'{k}.jpg',quality=94,subsampling=0)
    lote.write_text(cadena)
    rechazadas = sorted(int(p.stem) for p in carpeta.glob('*.jpg') if p.stem not in referencia)
    (raiz/'no-aptas-3.json').write_text(json.dumps(dict(estado='no apta o no validada',ids=rechazadas)))


if __name__=='__main__':
    os.umask(0o077)
    cerrar(Path(sys.argv[1]))
