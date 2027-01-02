"""Comparar la primera vista sin balancear con píxeles visibles del banco WebGL."""
import csv, json, sys
from pathlib import Path
import numpy as np
from PIL import Image


def lab(rgb):
    c = np.asarray(rgb)/255
    lineal = np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
    xyz = np.array([[.4124564,.3575761,.1804375],[.2126729,.7151522,.072175],
                    [.0193339,.119192,.9503041]]) @ lineal / [.95047,1,1.08883]
    x,y,z = np.where(xyz>(6/29)**3,np.cbrt(xyz),xyz*841/108+4/29)
    return np.array([116*y-16,500*(x-y),200*(y-z)])


def leer(ruta):
    return {i:rgb for i,n,*rgb in np.loadtxt(ruta,dtype=int) if n>50}


def medir(raiz, anterior, destino):
    antes, sin, despues = [leer(destino/n) for n in ('base.txt','sinMapa.txt','final.txt')]
    def fichas(ruta):
        return {f['lectura']:f for f in json.loads(ruta.read_text())['fichas'] if f.get('lote')==1}
    base, actual = fichas(anterior), fichas(Path('data/fachadas/-741_45.json'))
    assert len(base)==80 and base.keys()==actual.keys()==antes.keys()==sin.keys()==despues.keys()
    filas = []
    for linea in Path(__file__).with_name('muestras-01.txt').read_text().splitlines():
        clave,punto,*_ = linea.split()
        i = int(clave)
        with Image.open(raiz/f'candelaria/lote-01/{i}.jpg') as foto:
            x = round(foto.width/len(base[i]['fotos'])*int(punto[:2])/100)
            y = round(foto.height*int(punto[2:])/100)
            muestra = np.asarray(foto.crop((x-5,y-5,x+6,y+6)))
        foto = np.median(muestra,axis=(0,1))
        a,b = [list(f[i]['pared'].to_bytes(3,'big')) for f in (base,actual)]
        def distancia(x,y): return round(float(np.linalg.norm(lab(x)-lab(y))),2)
        filas.append([i,distancia(foto,antes[i]),distancia(foto,despues[i]),
            distancia(foto,a),distancia(foto,b),distancia(a,sin[i]),distancia(sin[i],antes[i]),
            distancia(a,antes[i]),distancia(b,despues[i]),
            *['%02x%02x%02x'%tuple(map(int,c)) for c in (foto,a,b,antes[i],despues[i])]])
    campos = 'id antes despues lecturaAntes lecturaDespues luzAntes mapaAntes motorAntes motorDespues foto ficha0 ficha1 pantalla0 pantalla1'.split()
    filas.sort(key=lambda f:-f[2])
    with (destino/'distancias.csv').open('w',newline='') as salida:
        tabla = csv.writer(salida)
        tabla.writerow(campos)
        tabla.writerows(filas)
    for k in range(1,9):
        valores = [f[k] for f in filas]
        print(campos[k],round(np.mean(valores),2),round(np.median(valores),2))
    print('Mejoran',sum(f[1]>f[2] for f in filas))
    for fila in filas[:10]: print(fila[0],fila[2],fila[9],fila[-1])


if __name__=='__main__': medir(*map(Path,sys.argv[1:4]))
