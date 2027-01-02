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

def aperturas(a,b):
    """Pares de cantidades por planta, sin contar guiones ni inventar filas."""
    def contar(v): return sum(c in 'pv' for c in v)
    filas_b = b.split('/') if b else []
    for j,fila in enumerate(a.split('/')):
        yield contar(fila), contar(filas_b[j]) if j<len(filas_b) else None


def puntuar(raiz,archivo,lote='2'):
    control = json.loads((raiz/f'referencia-{lote}.json').read_text())
    if lote=='candelaria':
        ids = {f['id'] for f in json.loads((raiz/'entregadas.json').read_text())}
        if len(control)!=40 or not {int(k) for k in control}<=ids: raise ValueError('Control ajeno al lote')
    else:
        ids = {f['id'] for f in filas(raiz/f'lote-esteban-{lote.split(".")[0]}.jsonl')}
        if ids!={int(k) for k in control}: raise ValueError('Referencia incompleta')
    lectores = {}
    local = archivo.suffix=='.json'
    if lote=='candelaria':
        from fichas import leer as validar
        registros = validar(archivo,ids).values()
        local = False
    else:
        registros = json.loads(archivo.read_text()).values() if local else filas(archivo)
    for n,f in enumerate(registros,1):
        if local: f.pop('segundos',None)
        if f.get('id') not in ids or f['id'] in lectores: raise ValueError(f'Id incorrecto: {n}')
        if not respuesta(f):
            if not local: raise ValueError(f'Fila no válida: {n}')
            # La contradicción de filas se cuenta como error de posición, nunca se corrige.
        lectores[f['id']]=f
    print('Entregadas, pendientes, inválidas:',len(lectores),len(ids-set(lectores)),sum(not respuesta(f) for f in lectores.values()))
    grupos = [{int(k) for k in control}]
    if lote.startswith('2'): grupos.extend([{i for i in ids if i>=200},{i for i in ids if i<200}])
    for grupo in grupos:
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
        pares = {}
        for i in grupo:
            a = control[str(i)]['vanos']
            if not a: continue
            b = lectores.get(i,{}).get('campos',{}).get('vanos')
            pares.setdefault('total',[]).append((valores(dict(vanos=a))[2],valores(dict(vanos=b))[2]))
            for j,par in enumerate(aperturas(a,b),1):
                pares.setdefault(f'piso {j}',[]).append(par)
                pares.setdefault('todos los pisos',[]).append(par)
        for nombre,lista in pares.items():
            diferencias = [abs(a-b) for a,b in lista if b is not None]
            for margen in (0,1):
                print(nombre,'±'+str(margen),sum(d<=margen for d in diferencias),len(diferencias),len(lista))

if __name__=='__main__':
    raiz = Path(sys.argv[1])
    if sys.argv[2] in ('original','2048'): ejecutar(raiz,sys.argv[2]=='2048')
    else: puntuar(raiz,Path(sys.argv[2]),sys.argv[3] if len(sys.argv)>3 else '2')
