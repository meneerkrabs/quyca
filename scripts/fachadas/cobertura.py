"""Índice local. Cada revisión identifica una campaña de captura de metadatos."""
import csv, json, sys, time, sqlite3
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
import requests
from scipy.spatial import cKDTree
from PIL import Image, ImageColor
from shapely import STRtree, points
from shapely.geometry import shape
from mapbox_vector_tile.Mapbox import vector_tile_pb2

PILOTOS = [(-74.0722,4.5954),(-75.568,6.248),(-73.123,7.119),(-73.524,5.634),(-75.551,10.423)]

def celda(lon,lat):
    return (np.floor((lon+180)*16384/360).astype(int),
            np.floor((1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)*8192).astype(int))

def grados(x,y):
    return x*360/16384-180, np.degrees(np.arctan(np.sinh(np.pi*(1-y/8192))))

def pendiente(estado, revision):
    return not estado or estado['revision'] != revision

def guardar(ruta,obj):
    tmp = ruta.with_suffix('.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False))
    tmp.replace(ruta)

def preparar(raiz):
    grupos = {}
    for f in sorted((raiz/'huellas').glob('*.xy')):
        p = np.fromfile(f).reshape(-1,2)
        x,y = celda(p[:,0]/110585.9-81.9,13.5-p[:,1]/111195.1)
        clave = x*16384+y
        orden = clave.argsort()
        ids, inicio = np.unique(clave[orden],return_index=True)
        for k,a in zip(ids,np.split(p[orden],inicio[1:])):
            grupos.setdefault(divmod(int(k),16384),[]).append(a)
    limites = json.loads((raiz/'departamentos.json').read_text())['features']
    arbol = STRtree([shape(d['geometry']) for d in limites])
    celdas = {}
    for (x,y),partes in grupos.items():
        p = np.concatenate(partes)
        centro = points(*grados(x+.5,y+.5))
        nombre = limites[arbol.nearest(centro)]['properties']['shapeName']
        celdas[f'{x}_{y}'] = [nombre,len(p)]
    with (raiz/'centros.bin.tmp').open('wb') as f:
        for partes in grupos.values(): np.concatenate(partes).tofile(f)
    (raiz/'centros.bin.tmp').replace(raiz/'centros.bin')
    guardar(raiz/'celdas.json',celdas)

def consultar(raiz,x,y):
    # Reservar antes de enviar, incluso si falla. Ventana móvil de 24 horas.
    with sqlite3.connect(raiz/'cuota.db') as db:
        db.execute('create table if not exists uso(t real)')
        db.execute('begin immediate')
        if db.execute('select count(*) from uso where t>?',(time.time()-86400,)).fetchone()[0]>=25000:
            raise RuntimeError('Cupo local agotado')
        db.execute('insert into uso values (?)',(time.time(),))
    clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()
    try:
        r = requests.get(f'https://tiles.mapillary.com/maps/vtp/mly1_public/2/14/{x}/{y}',
                         headers={'Authorization':'OAuth '+clave},timeout=45,allow_redirects=False)
    except requests.RequestException:
        raise RuntimeError('Fallo del transporte') from None
    if r.status_code not in (200,204): raise RuntimeError(r.status_code)
    tesela = vector_tile_pb2.tile.FromString(r.content)
    filas = []
    for capa in tesela.layers:
        if capa.name!='image': continue
        valores = [v.ListFields()[0][1] for v in capa.values]
        for f in capa.features:
            _,a,b = f.geometry
            u,v = [(i>>1)^-(i&1) for i in (a,b)]
            if not (0<=u<capa.extent and 0<=v<capa.extent): continue
            tags = iter(f.tags)
            d = {capa.keys[k]:valores[next(tags)] for k in tags}
            filas.append([u/capa.extent,v/capa.extent,d['id'],d['creator_id'],d['captured_at'],
                          d.get('is_pano',False),d.get('compass_angle',-1)])
    return filas,len(r.content)

def recorte(x,y):
    # Consultas puntuales de contraste, no barrido del país por la API de búsqueda.
    clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()
    oeste,norte = grados(x,y); este,sur = grados(x+1,y+1)
    r = requests.get('https://graph.mapillary.com/images',headers={'Authorization':'OAuth '+clave},
                     params={'bbox':f'{oeste},{sur},{este},{norte}', 'limit':5000,
                             'fields':'id,creator,captured_at,geometry,is_pano,compass_angle'},timeout=45)
    if r.status_code!=200: raise RuntimeError(r.status_code)
    filas = []
    for f in r.json()['data']:
        lon,lat = f['geometry']['coordinates']
        a = (lon+180)*16384/360-x
        b = (1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)*8192-y
        if 0<=a<1 and 0<=b<1:
            filas.append([a,b,int(f['id']),int(f['creator']['id']),f['captured_at'],f['is_pano'],f.get('compass_angle',-1)])
    if len(r.json()['data'])>=5000: raise RuntimeError('Recorte saturado, no guardar como completo')
    return filas,len(r.content)

def medir(raiz,revision,seleccion):
    celdas = json.loads((raiz/'celdas.json').read_text())
    datos = np.memmap(raiz/'centros.bin',dtype=float,mode='r').reshape(-1,2)
    tabla = {}
    mapa = Image.new('RGB',(850,900),'white')
    i = 0
    with (raiz/'cobertura.tmp').open('w') as salida:
        w = csv.writer(salida)
        w.writerow('celda departamento edificios fuente fotos desde2022 panoramas ultima cerca30 pendientes'.split())
        for k,(nombre,n) in celdas.items():
            x,y = map(int,k.split('_'))
            p = datos[i:i+n]; i += n
            ruta = raiz/(k+'.json')
            estado = json.loads(ruta.read_text()) if ruta.exists() else None
            if (k in seleccion or '*' in seleccion) and pendiente(estado,revision):
                filas,peso = recorte(x,y) if revision=='contraste' else consultar(raiz,x,y)
                estado = dict(revision=revision,bytes=peso,filas=filas,fuente='Mapillary',licencia='CC BY-SA 4.0')
                guardar(ruta,estado)
            t = tabla.setdefault(nombre,[0,0,0,0,0]); t[0]+=n; t[1]+=1
            color = '#aaaaaa'
            fila = [k,nombre,n]
            if estado:
                fotos = estado['filas']; cerca = 0; ultima = None
                if fotos:
                    a,b = np.array([f[:2] for f in fotos]).T
                    lon,lat = grados(x+a,y+b)
                    arbol = cKDTree(np.column_stack(((lon+81.9)*110585.9,(13.5-lat)*111195.1)))
                    cerca = int((arbol.query(p)[0]<=30).sum())
                    ultima = datetime.fromtimestamp(max(f[4] for f in fotos)/1000,timezone.utc).date()
                # Los bordes sin vecino medido no son negativos seguros.
                lon,lat = grados(x,y); este,sur = grados(x+1,y+1)
                borde = np.minimum.reduce([p[:,0]-(lon+81.9)*110585.9,(este+81.9)*110585.9-p[:,0],
                    p[:,1]-(13.5-lat)*111195.1,(13.5-sur)*111195.1-p[:,1]])<=30
                dudas = int((borde & (arbol.query(p)[0]>30)).sum()) if fotos else int(borde.sum())
                fila += ['Mapillary',len(fotos),sum(f[4]>=1640995200000 for f in fotos),sum(f[5] for f in fotos),ultima,cerca,dudas]
                t[2]+=1; t[3]+=n; t[4]+=cerca
                color = '#00755f' if fotos else '#ad4c17'
            else: fila += [None]*6+[n]
            w.writerow(fila)
            mapa.putpixel((x-4400,y-7500),ImageColor.getrgb(color))
    (raiz/'cobertura.tmp').replace(raiz/'cobertura.csv')
    mapa.save(raiz/'cobertura.png')
    with (raiz/'tabla.csv').open('w') as f:
        w = csv.writer(f); w.writerow(['departamento','edificios','celdas','consultadas','edificios consultados','cerca mínimo'])
        for nombre,t in sorted(tabla.items()): w.writerow([nombre,*t])
    print(np.sum(list(tabla.values()),axis=0))

if __name__=='__main__':
    raiz = Path(sys.argv[1])
    if sys.argv[2]=='preparar': preparar(raiz)
    seleccion = sys.argv[3:]
    if seleccion==['pilotos']: seleccion = ['%d_%d'%celda(*p) for p in PILOTOS]
    if seleccion==['muestra']:
        import random
        c = json.loads((raiz/'celdas.json').read_text())
        seleccion = random.Random(282).choices(list(c), weights=[v[1] for v in c.values()], k=300)
        guardar(raiz/'muestra.json',seleccion)
    medir(raiz,sys.argv[2],seleccion)
