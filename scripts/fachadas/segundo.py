"""Lectura ciega y puntuación separadas. El lector no recibe la referencia."""
import sys, json, time, statistics
from pathlib import Path
from originales import descargar, recortar, Image
from lector import leer
from medir import respuesta
from cobertura import guardar

def filas(ruta):
    return [json.loads(s) for s in ruta.read_text().splitlines() if s.strip()]

def ejecutar(raiz,reducir):
    archivo = raiz/('local-2048.json' if reducir else 'local-original.json')
    datos = json.loads(archivo.read_text()) if archivo.exists() else {}
    for f in filas(raiz/'lote-esteban-2.jsonl'):
        k = str(f['id'])
        if k in datos: continue
        with descargar(f['url']) as img:
            if reducir: img.thumbnail((2048,1024),Image.Resampling.LANCZOS)
            with recortar(img,f['centro_x'],f['campo_horizontal']) as vista:
                inicio = time.monotonic()
                c = leer(vista,2)
                datos[k] = dict(id=f['id'],lector='Qwen3-VL-2B-Instruct-Q8_0',version='2',campos=c,
                                segundos=time.monotonic()-inicio)
                guardar(archivo,datos)
    print('Tiempo medio:',statistics.mean(f['segundos'] for f in datos.values()))

def valores(c):
    v = c.get('vanos')
    return [c.get('pisos'),c.get('color'),sum(a in 'pv' for a in v) if v else None,v,c.get('balcon'),c.get('techo')]

def puntuar(raiz,archivo):
    control = json.loads((raiz/'referencia-2.json').read_text())
    ids = {f['id'] for f in filas(raiz/'lote-esteban-2.jsonl')}
    if ids!={int(k) for k in control}: raise ValueError('Referencia incompleta')
    lectores = {}
    local = archivo.suffix=='.json'
    registros = json.loads(archivo.read_text()).values() if local else filas(archivo)
    for n,f in enumerate(registros,1):
        if local: f.pop('segundos',None)
        if f.get('id') not in ids or f['id'] in lectores: raise ValueError(f'Id incorrecto: {n}')
        if not respuesta(f):
            if not local: raise ValueError(f'Fila no válida: {n}')
            # La contradicción de filas se cuenta como error de posición, nunca se corrige.
        lectores[f['id']]=f
    print('Entregadas, pendientes, inválidas:',len(lectores),len(ids-set(lectores)),sum(not respuesta(f) for f in lectores.values()))
    for grupo in [ids,{i for i in ids if i>=200},{i for i in ids if i<200}]:
        print('Grupo',len(grupo),'aciertos, respondidos, observables')
        for j,nombre in enumerate(['pisos','color','cantidad','posición y tipo','balcón','techo']):
            aciertos = respondidos = observables = 0
            for i in grupo:
                a = valores(control[str(i)])[j]
                if a is None: continue
                observables += 1
                b = valores(lectores.get(i,{}).get('campos',{}))[j]
                if b is not None:
                    respondidos += 1
                    aciertos += int(a==b)
            print(nombre,aciertos,respondidos,observables)

if __name__=='__main__':
    raiz = Path(sys.argv[1])
    if sys.argv[2] in ('original','2048'): ejecutar(raiz,sys.argv[2]=='2048')
    else: puntuar(raiz,Path(sys.argv[2]))
