"""Inventario privado de panoramas dentro de una localidad, sin URL ni credenciales."""
import json, os, sys
from collections import defaultdict
from math import hypot, atan2, degrees
from pathlib import Path
import requests
from shapely import STRtree, Point, Polygon, LineString, box, prepare
from shapely.geometry import shape
from shapely.ops import transform
from vincular import metros
from cobertura import guardar


def buscar(cache, limites):
    ruta = cache/('_'.join(f'{x:.7f}' for x in limites)+'.json')
    if not ruta.exists() and max(limites[2]-limites[0],limites[3]-limites[1])>.012:
        guardar(ruta,None)
    if not ruta.exists():
        clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()
        r = requests.get('https://graph.mapillary.com/images', headers={'Authorization':'OAuth '+clave},
            params={'bbox':','.join(map(str,limites)), 'limit':2000, 'is_pano':'true',
                    'fields':'id,creator,captured_at,computed_geometry,computed_rotation,is_pano'},
            timeout=60, allow_redirects=False)
        if r.status_code!=200: raise RuntimeError(r.status_code)
        datos = r.json()['data']
        guardar(ruta, None if len(datos)>=2000 else [dict(foto=f['id'],autor=f['creator']['username'],
            fecha=f['captured_at'],camara=metros(*f['computed_geometry']['coordinates'][:2]),rotacion=f['computed_rotation'])
            for f in datos if f.get('is_pano') and f.get('computed_geometry') and f.get('computed_rotation') and f.get('creator',{}).get('username')])
    datos = json.loads(ruta.read_text())
    if datos is not None:
        yield from datos
        return
    a,b,c,d = limites
    if max(c-a,d-b)<.0001: raise ValueError('Recorte saturado')
    if c-a>d-b: partes = [(a,b,(a+c)/2,d),((a+c)/2,b,c,d)]
    else: partes = [(a,b,c,(b+d)/2),(a,(b+d)/2,c,d)]
    for parte in partes: yield from buscar(cache,parte)


def inventario(raiz):
    cache = raiz/'poses'; cache.mkdir(exist_ok=True)
    limite = shape(json.loads((raiz/'limite.json').read_text()))
    a,b,c,d = limite.bounds
    fotos = {e['foto']:e for e in buscar(cache,(a-.0005,b-.0005,c+.0005,d+.0005))}
    print('Panoramas con pose',len(fotos),flush=True)
    return transform(metros,limite), fotos


def elegir(opciones):
    elegidas = []
    while opciones and len(elegidas)<3:
        def separacion(e):
            return min((abs(e['incidencia']-a['incidencia']) for a in elegidas),default=0)
        mejor = max(opciones,key=lambda e:e['calidad']+min(28,separacion(e)))
        elegidas.append(mejor)
        opciones = [e for e in opciones if separacion(e)>=12]
    return elegidas


def cruzar(raiz,limite,fotos):
    zonas = STRtree([box(*metros(a,b),*metros(c,d)).buffer(100) for a,b,c,d in json.loads((raiz/'excluir.json').read_text())])
    margen = limite.buffer(80); prepare(margen); prepare(limite)
    casas = []
    for p in sorted((raiz/'huellas').glob('-741_45.*.json')):
        for f in json.loads(p.read_text()):
            if margen.contains(Point(f['ring'][0])): casas.append(f)
    arbol = STRtree([Polygon(f['ring']) for f in casas])
    vistas = [e for e in fotos.values() if not len(zonas.query(Point(e['camara'])))]
    camaras = STRtree([Point(e['camara']) for e in vistas])
    total = 0; frentes = []
    for f,pol in zip(casas,arbol.geometries):
        if not limite.covers(pol.centroid): continue
        total+=1
        if len(zonas.query(pol)) or not pol.is_valid: continue
        anillo = f['ring']
        for j,((a,b),(c,d)) in enumerate(zip(anillo,anillo[1:]+anillo[:1])):
            ancho = hypot(c-a,d-b)
            if not 4<=ancho<=32: continue
            u,v = (c-a)/ancho,(d-b)/ancho
            x,z = (a+c)/2,(b+d)/2
            opciones = []
            for k in camaras.query(box(x-23,z-23,x+23,z+23)):
                e = vistas[k]; i,h = e['camara']; dx,dz = x-i,z-h
                fondo = dx*v-dz*u
                giro = degrees(atan2(dx*u+dz*v,abs(fondo)))
                if abs(giro)>39 or not max(3,ancho*.3)<abs(fondo)<min(22,ancho*3): continue
                if any(len(arbol.query(LineString([(i,h),(i+.998*(dx+t*u),h+.998*(dz+t*v))]),predicate='intersects'))
                       for t in (0,-.4*ancho,.4*ancho)): continue
                calidad = 100-abs(giro)-abs(abs(fondo)-8)*2+(e['fecha']/31557600000-50)*2
                opciones.append(dict(e,incidencia=round(giro,2),calidad=round(calidad,2),lado=-1 if fondo>0 else 1))
            if opciones:
                fotos_elegidas = elegir(opciones)
                frentes.append(dict(huella=f['id'],arista=j,extremos=[[a,b],[c,d]],pisos=f['levels'],vistas=fotos_elegidas))
    frentes.sort(key=lambda e:(-len(e['vistas']),-e['vistas'][0]['calidad'],e['huella'],e['arista']))
    for i,f in enumerate(frentes,10001): f['id']=i
    print('Huellas, con vista, frentes, fotos',total,len({f['huella'] for f in frentes}),len(frentes),len({v['foto'] for f in frentes for v in f['vistas']}))
    guardar(raiz/'cruce.json',dict(total=total,frentes=frentes))


if __name__=='__main__':
    os.umask(0o077)
    raiz = Path(sys.argv[1])
    limite,fotos = inventario(raiz)
    cruzar(raiz,limite,fotos)
