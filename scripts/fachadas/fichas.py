"""Vincular respuestas al inventario privado. Nunca leer el control ciego."""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
from medir import respuesta
from cobertura import guardar

COLORES = dict(blanco=0xefece2,gris=0x989797,amarillo=0xf9cd73,azul=0x548abe,verde=0x89ac74,
               rojo=0xb65543,naranja=0xcb764e,marron=0x905742,rosa=0xe8a299)


def leer(archivo,ids):
    def sin_repetir(pares):
        objeto = dict(pares)
        if len(objeto)!=len(pares): raise ValueError('Clave JSON repetida')
        return objeto
    filas = {}; lectores = set()
    for i,s in enumerate(archivo.read_text().splitlines(),1):
        e = json.loads(s,object_pairs_hook=sin_repetir)
        if not respuesta(e) or e['id'] not in ids or e['id'] in filas or not all(
                re.fullmatch(r'[\w .-]{1,48}',e[k]) for k in ('lector','version')):
            raise ValueError(f'Respuesta incorrecta o repetida en línea {i}')
        lectores.add((e['lector'],e['version']))
        filas[e['id']]=e
    if len(lectores)!=1: raise ValueError('Se requiere un único lector y versión')
    return filas


def ficha(e,f,muestra):
    c = e['campos']; origen = dict.fromkeys(['altura','madera','zocalo','material','local'],'estimado')
    def rasgo(k,defecto,nombre=None):
        origen[nombre or k] = 'visto' if c[k] is not None else 'estimado'
        if c[k] is not None: return c[k]
        valores = Counter(d[k] for d in muestra if d[k] is not None and
                          (k!='vanos' or len(d[k].split('/'))==pisos))
        return valores.most_common(1)[0][0] if valores else defecto
    pisos = rasgo('pisos',2)
    if c['pisos'] is None and c['vanos']: pisos = len(c['vanos'].split('/'))
    vanos = rasgo('vanos','pv'+'/vv'*(pisos-1))
    fotos = [{k:v[k] for k in ('autor','fecha','foto')} for v in f['vistas']]
    return dict(version=1,nivel='B' if 'visto' in origen.values() or any(x is not None for x in c.values()) else 'C',
        huella=f['huella'],arista=f['arista'],extremos=f['extremos'],lado=f['vistas'][0]['lado'],
        **fotos[0],fotos=fotos,fuente='Mapillary',licencia='CC BY-SA 4.0',lector=e['lector'],versionLector=e['version'],
        pisos=pisos,altura=round(3.3*pisos+.4,2),pared=COLORES[rasgo('color','blanco','pared')],
        madera=0x634d45,zocalo=0x716868,vanos=vanos,remate=rasgo('techo','teja','remate'),
        balcon=rasgo('balcon',False),material='desconocido',local=False,origen=origen)


def ensayo(raiz):
    enlaces = {}; salida = {}
    for s in (raiz/'lote-esteban-3.jsonl').read_text().splitlines():
        i = json.loads(s)['id']
        f = json.loads((raiz/f'candidatas-3/{i}.json').read_text())
        t,h = f['edificio'].split(':'); h = int(h)
        if t not in enlaces: enlaces[t]=json.loads((raiz/(t+'.enlaces.json')).read_text())['enlaces']
        a,b = f['extremos']; x,z = f['camara']
        lado = -1 if (a[0]-x)*(b[1]-a[1])>(a[1]-z)*(b[0]-a[0]) else 1
        enlace = next(v for v in enlaces[t] if v['huella']==h and v['foto']==f['foto'])
        salida[i] = dict(tesela=t,huella=h,arista=enlace['arista'],extremos=[a,b],vistas=[dict(f,lado=lado)])
    return salida


def generar(raiz,inventario,archivo,destino):
    filas = leer(archivo,inventario)
    grupos = defaultdict(list)
    for i in filas: grupos[inventario[i]['tesela']].append(i)
    destino.mkdir(parents=True,exist_ok=True)
    for t,ids in grupos.items():
        muestra = [filas[i]['campos'] for i in sorted(ids)]
        fichas = [ficha(filas[i],inventario[i],muestra) for i in sorted(ids)]
        suma = next((raiz/'huellas').glob(t+'.0.*.json')).name.split('.')[2]
        guardar(destino/(t+'.json'),dict(bron='Mapillary, autores en fotos; recorte y lectura de fachadas',
            licentie='CC BY-SA 4.0',tesela=t,suma=suma,fichas=fichas))
        print(t,len(fichas))
    print('Pendientes',len(inventario)-len(filas))


if __name__=='__main__':
    raiz,archivo,destino = map(Path,sys.argv[1:4])
    inventario = ensayo(raiz) if sys.argv[4]=='3' else {f['id']:dict(f,tesela='-741_45')
        for f in json.loads((raiz/'entregadas.json').read_text())}
    generar(raiz,inventario,archivo,destino)
