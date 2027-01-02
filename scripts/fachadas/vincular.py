from math import hypot, atan2, degrees, acos
from shapely import STRtree, box, Polygon, LineString, Point
from cobertura import PILOTOS, grados, celda, guardar, Path, json, sys

def metros(lon,lat): return (lon+81.9)*110585.9,(13.5-lat)*111195.1

def frentes(x,z,rumbo,pano,arbol):
    salida = []
    if not pano and (rumbo is None or rumbo<0): return salida
    for i in arbol.query(box(x-30,z-30,x+30,z+30)):
        edificio = arbol.geometries[i]
        anillo = list(edificio.exterior.coords)
        for j,((a,b),(c,d)) in enumerate(zip(anillo,anillo[1:])):
            ancho = hypot(c-a,d-b)
            u,v = (a+c)/2-x,(b+d)/2-z
            distancia = hypot(u,v)
            if ancho<3 or not 2<=distancia<=30: continue
            giro = degrees(atan2(u,-v))%360
            if not pano and abs((giro-rumbo+180)%360-180)>32: continue
            producto = (u*(d-b)-v*(c-a))/(ancho*distancia)
            angulo = degrees(acos(min(1,abs(producto))))
            if angulo>60: continue
            rayo = LineString([(x,z),(x+.999*u,z+.999*v)])
            if len(arbol.query(rayo,predicate='intersects')): continue
            salida.append(dict(indice=int(i),arista=j,lado=-1 if producto>0 else 1,
                               distancia=round(distancia,2),angulo=round(angulo,2),giro=round(giro,2),
                               ancho=round(ancho,2),confianza=round(abs(producto)*(1-distancia/50),4)))
    return sorted(salida,key=lambda f:-f['confianza'])

def vincular(raiz):
    control = json.loads((raiz/'control.json').read_text())
    zonas = STRtree([box(*metros(a,b),*metros(c,d)).buffer(100) for a,b,c,d in json.loads((raiz/'excluir.json').read_text())])
    for lon,lat in PILOTOS:
        X,Y = celda(lon,lat)
        tx,ty = int(lon*10//1),int(lat*10//1)
        clave = f'{tx}_{ty}'
        datos = json.loads((raiz/f'{X}_{Y}.json').read_text())
        cx,cz = metros(lon,lat)
        casas = []
        for ruta in sorted((raiz/'huellas').glob(clave+'.*.json')):
            for f in json.loads(ruta.read_text()):
                a,b = f['ring'][0]
                if hypot(a-cx,b-cz)<900: casas.append(f)
        arbol = STRtree([Polygon(f['ring']) for f in casas])
        enlaces = []
        for a,b,foto,autor,fecha,pano,rumbo in datos['filas']:
            x,z = metros(*grados(X+a,Y+b))
            if hypot(x-cx,z-cz)>550 or not pano or len(zonas.query(Point(x,z))): continue
            for v in frentes(x,z,rumbo,pano,arbol):
                i = v.pop('indice')
                if len(zonas.query(arbol.geometries[i])): continue
                casa = casas[i]
                enlaces.append(dict(v,huella=casa['id'],pisos=casa['levels'],foto=str(foto),autor=str(autor),fecha=fecha,rumbo=rumbo))
        guardar(raiz/(clave+'.enlaces.json'),dict(tesela=clave,fuente='Mapillary',licencia='CC BY-SA 4.0',enlaces=enlaces))
        print(clave,len(enlaces))
        if clave=='-741_45':
            resultados = [0,0,0]
            for ficha in control['frentes']:
                foto = control['fotos'][str(ficha['foto'])]
                lado = 122 if ficha['huella'] in (37537,40501,40503,40508,40531,40538,40548,40675,37586) else 302
                opciones = [e for e in enlaces if e['foto']==foto and abs((e['giro']-lado+180)%360-180)<60]
                if not opciones: resultados[2]+=1
                else:
                    mejor = max(opciones,key=lambda e:e['confianza'])
                    resultados[int(control['ids'].get(str(mejor['huella']))!=ficha['huella'])]+=1
            print('aciertos, errores, ausencias',resultados)

if __name__=='__main__': vincular(Path(sys.argv[1]))
