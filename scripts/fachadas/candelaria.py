"""Enriquecer el lote ya puntuado sin cambiar las respuestas ni el ensayo ciego."""
import json, sys
from pathlib import Path
from math import dist
import numpy as np
from PIL import Image
from shapely.geometry import shape, Polygon, Point, box
from shapely.ops import transform
from shapely import prepare, STRtree
from vincular import metros
from fichas import leer, ficha, guardar

# Solo discrepancias observables del control congelado, después de puntuar.
REVISION = {10080: dict(pisos=4), 10140: dict(vanos='ppp/vvv'), 10214: dict(color='naranja'),
    10231: dict(balcon=False), 10241: dict(color='azul'), 10269: dict(color='marron',vanos='pvv/vv'),
    10366: dict(techo='teja'), 10384: dict(color='amarillo'), 10437: dict(color='rojo'),
    10445: dict(color='blanco',balcon=False)}


def pared(color, familia, zona=None):
    # No dividir por los tres canales de otro paño: cambia la tinta de la pintura.
    r,g,b = color
    if familia=='blanco' and min(color)>110 and np.ptp(color)<36:
        luz = np.clip(227+.55*(color.mean()-160),211,247)
        return luz+.16*(color-color.mean())
    if familia=='amarillo' and r>g>b and g-b>8 and r-g<1.5*(g-b) and r-b<85:
        # Crema en sombra: elevar el verde hacia el amarillo sin borrar el croma.
        verde = g+.38*(r-g)
        if zona is not None:
            # Una franja verdosa puede distinguir el amarillo limón del ocre.
            cerca = zona[(np.linalg.norm(zona-color,axis=2)<55) & (zona[:,:,1]-zona[:,:,2]>15)]
            if len(cerca)>300:
                matiz = np.percentile(cerca[:,1]-cerca[:,0],97)
                if matiz>0: verde = r+min(10,matiz)
        color = np.array([r,verde,b])
        return color*min(1.25,max(1,241/r))
    if familia=='naranja' and r>g>b and r-b>40:
        color = np.array([r,g+.21*(r-g),b-.12*(r-b)])
    return color*min(1.12,max(1,237/max(1,max(color))))


def tonos(imagen, vistas, puntos, familia):
    # Coordenadas porcentuales de paños a mano en la primera vista, entre líneas.
    ancho = round(imagen.width/vistas)
    rgb = np.asarray(imagen.crop((0,0,ancho,imagen.height)).resize((300,300))).astype(float)
    zona = rgb[60:255,26:274]
    neutros = zona[(np.ptp(zona,axis=2)<24) & (zona.min(axis=2)>145)]
    ajuste = 1
    if len(neutros)>200:
        blanco = np.percentile(neutros,90,axis=0)
        ajuste = np.clip(238/blanco,.96,1.22)
    for indice,punto in enumerate(puntos):
        x,y = int(punto[:2])*3,int(punto[2:])*3
        assert 28<=x<=272
        parche = rgb[y-6:y+7,x-6:x+7].reshape(-1,3)
        mediana = np.median(parche,axis=0)
        muestra = parche[np.linalg.norm(parche-mediana,axis=1)<38]
        color = np.percentile(muestra,65,axis=0) if len(muestra)>30 else mediana
        if indice==0:
            # Si el parche cruza una junta o un marco, reducir el radio de la muestra.
            if len(muestra)<.7*len(parche):
                color = np.median(rgb[y-2:y+3,x-2:x+3],axis=(0,1))
            color = pared(color,familia,zona)
        else:
            color *= ajuste
        yield int.from_bytes(np.clip(color,0,255).round().astype('uint8').tobytes(),'big')


def huecos(f, texto):
    filas = texto.split('/')
    if len(filas)!=f['pisos']: return
    salida = []
    for fila,tipos in zip(filas,f['vanos'].split('/')):
        if len(fila.split(','))!=len(tipos): return
        medidas = []
        for punto in fila.split(','):
            centro,_,ancho = punto.partition(':')
            medidas.append([round(float(centro)*.0116-.08,3),round(float(ancho or 0)*.0116,3)])
        salida.append(medidas)
    return salida


def estimadas(raiz, ocupadas):
    limite = transform(metros,shape(json.loads((raiz/'limite.json').read_text())))
    prepare(limite)
    zonas = STRtree([box(*metros(a,b),*metros(c,d)).buffer(100)
        for a,b,c,d in json.loads((raiz/'excluir.json').read_text())])
    margen = limite.buffer(80)
    prepare(margen)
    for ruta in sorted((raiz/'huellas').glob('-741_45.*.json')):
        for b in json.loads(ruta.read_text()):
            if b['id'] in ocupadas or b['levels']>2 or not margen.contains(Point(b['ring'][0])): continue
            pol = Polygon(b['ring'])
            if not pol.is_valid or not 24<=pol.area<=240 or len(zonas.query(pol)): continue
            if limite.covers(pol.centroid): yield b['id']


def producir(raiz, anterior, destino):
    inventario = {f['id']:f for f in json.loads((raiz/'entregadas.json').read_text())}
    respuestas = leer(raiz/'candelaria/respuesta-01.jsonl',inventario)
    datos = json.loads(anterior.read_text())
    assert datos['suma'] in next((raiz/'huellas').glob('-741_45.0.*.json')).name
    por_id = {f['huella']:f for f in datos['fichas'] if 'lote' not in f}
    for i,cambios in REVISION.items(): respuestas[i]['campos'].update(cambios)
    muestra = [r['campos'] for r in respuestas.values()]
    lineas = Path(__file__).with_name('muestras-01.txt').read_text().splitlines()
    assert len(respuestas)==len(lineas)==80 and set(respuestas)=={int(l.split()[0]) for l in lineas}
    for linea in lineas:
        clave,*campos = linea.split()
        i = int(clave); frente = inventario[i]
        f = ficha(respuestas[i],frente,muestra)
        f.update(lote=1,lectura=i,familia=respuestas[i]['campos']['color'])
        for k in REVISION.get(i,{}): f['origen'][{'color':'pared','techo':'remate'}.get(k,k)]='revisado'
        with Image.open(raiz/f'candelaria/lote-01/{i}.jpg') as foto:
            f['pared'],f['zocalo'],f['madera'] = tonos(foto,len(f['fotos']),campos[:3],f['familia'])
        f['origen'].update(zocalo='visto',madera='visto')
        # Para un bloque alto sin cubierta visible no aplicar la moda de casas bajas.
        if f['pisos']>2 and f['origen']['remate']=='estimado': f['remate']='plano'
        rojo,verde,azul = f['pared'].to_bytes(3,'big')
        if ((f['familia']=='blanco' and min(rojo,verde,azul)<115) or
            (f['familia'] in ('marron','amarillo','rosa','rojo','naranja') and rojo<azul) or
            (f['familia']=='azul' and azul<rojo)):
            print('Revisar muestra de pared',i,f['familia'])
        # Molduras visibles en la primera vista. El relieve se aproxima en el juego.
        if i in (10005,10007,10022,10032,10140,10214,10266,10300,10408,10422,10512):
            f['moldura'] = True
        if i in (10026,10032,10213,10218,10253,10281,10316,10359,10366,10377,10385,10483):
            f['zocaloAlto'] = True
        if f['origen']['vanos']=='estimado':
            n = min(8,max(2,round(dist(*f['extremos'])/3)))
            f['vanos'] = '/'.join(['p'+'v'*(n-1)]+['v'*n]*(f['pisos']-1))
        elif len(campos)>3:
            medidas = huecos(f,campos[3])
            if medidas: f['medidas']=medidas
            else: print('Revisar',i,f['vanos'])
        if i==10140:
            # La reserva vial corta el paño ciego de la izquierda. Reproyectar
            # sobre el segmento restante, sin relajar el umbral de 35 cm.
            a,b = f['extremosFoto'] = f['extremos']
            inicio = [865935.013,990335.933]
            f['extremos'] = [inicio,b]
            razon = dist(a,b)/dist(inicio,b)
            f['medidas'] = [[[round(1-(1-x)*razon,3),round(w*razon,3)] for x,w in fila]
                            for fila in f['medidas']]
        por_id[f['huella']] = f
    datos['fichas'] = list(por_id.values())
    # Anclas de la Carrera 3 en esta revisión de la tesela nacional.
    manuales = {39635,39668,39690,39693,39715}
    datos['estimado'] = sorted(estimadas(raiz,set(por_id) | manuales))
    guardar(destino,datos)
    print(len(por_id),len(datos['estimado']))


if __name__=='__main__': producir(*map(Path,sys.argv[1:4]))
