"""La revisión no alimenta la generación. ? significa que la vista no permite puntuar."""
import json, statistics, sys
from pathlib import Path

# Índices 22 a 61; pisos, pared, huecos, balcón, cubierta.
REVISION = """? ? ? ? ?
? ? ? ? ?
2 amarillo pp/vv 1 teja
2 amarillo pp/vv 1 teja
2 marron p/v 0 plano
1 blanco pv 0 plano
? blanco ? 0 ?
? blanco ? 0 ?
3 blanco p/vv/vv 0 ?
3 marron p/vv/vv 0 plano
2 marron p/v 0 plano
2 marron vv/vv 0 plano
3 blanco p/-/- 0 plano
2 gris pp/vvv 0 plano
2 gris pp/vv 0 plano
1 blanco pp 0 teja
3 blanco p/v/v 0 ?
3 blanco p/v/v 0 plano
3 blanco p/-/- 0 plano
? blanco p ? ?
2 gris pp/- 0 plano
2 naranja vvv/vvv 0 plano
3 marron ? 0 plano
3 marron p/vv/vv 0 plano
? gris ? ? ?
3 naranja pp/vv/vv 0 fronton
1 blanco p 0 plano
2 blanco vpv/vvvv 0 ?
1 blanco p 0 plano
1 blanco p 0 plano
4 gris pp/vv/vv/vv 0 plano
2 gris pp/vv 0 plano
1 blanco p 0 plano
? gris ? 0 ?
3 marron p/vv/vv 0 plano
3 blanco p/vv/vv 0 plano
1 gris p 0 plano
1 blanco p 0 plano
2 gris pp/vv 0 plano
? blanco ? ? ?"""

def respuesta(fila):
    import re
    from lector import COLORES, ESQUEMA
    if not isinstance(fila,dict) or set(fila)!={'id','lector','version','campos'}: return False
    c = fila['campos']
    if not (type(fila['id']) is int and all(isinstance(fila[k],str) and fila[k].strip() for k in ('lector','version'))
            and isinstance(c,dict) and set(c)==set(ESQUEMA)): return False
    p,v = c['pisos'],c['vanos']
    return ((p is None or (type(p) is int and 1<=p<=6))
            and (c['color'] is None or c['color'] in COLORES)
            and (c['techo'] is None or c['techo'] in ESQUEMA['techo']['enum'])
            and (c['balcon'] is None or type(c['balcon']) is bool)
            and (v is None or (isinstance(v,str) and re.fullmatch(ESQUEMA['vanos']['pattern'],v) is not None
                              and (p is None or len(v.split('/'))==p))))

def evaluar(raiz,archivo=None):
    if archivo:
        esperados = {json.loads(s)['id'] for s in (raiz/'lote-esteban.jsonl').read_text().splitlines()}
        lecturas = {}
        for n,s in enumerate(Path(archivo).read_text().splitlines(),1):
            fila = json.loads(s)
            if not respuesta(fila) or fila['id'] not in esperados: raise ValueError(f'Fila inválida o repetida: {n}')
            esperados.remove(fila['id'])
            lecturas[str(fila['id'])] = fila
        print('Pendientes:',sorted(esperados))
        from lector import muestra
        from cobertura import guardar
        # No copiar URL ni datos de control a la capa que leerá el generador.
        cola = {str(f['id']):f for f in map(json.loads,(raiz/'lote-esteban.jsonl').read_text().splitlines())}
        for n,e in enumerate(muestra(raiz)):
            k = str(n)
            if k not in lecturas: continue
            original = cola[k]
            if original['foto']!=e['foto'] or original['edificio'].split(':')[1]!=str(e['huella']):
                raise ValueError('Lote desactualizado')
            lecturas[k]['enlace'] = dict(e,**{campo:original[campo] for campo in ('fuente','autor','fecha','licencia')})
        guardar(Path(archivo).with_suffix('.validadas.json'),lecturas)
    else: lecturas = json.loads((raiz/'lecturas.json').read_text())
    print('Aciertos / observables: pisos, color, cantidad, posición y tipo, balcón, techo')
    control = json.loads((raiz/'control.json').read_text())['frentes']
    colores = 'azul verde blanco azul blanco blanco amarillo blanco blanco blanco blanco blanco blanco blanco blanco marron rojo blanco azul blanco rojo blanco'.split()
    base = []
    for f,color in zip(control,colores):
        v = f['vanos'].translate(str.maketrans('grsabt','pvvvvv'))
        base.append([str(v.count('/')+1),color,v,str(int('b' in f['vanos'])),f['remate']])
    for inicio,grupo in [(0,base),(22,[s.split() for s in REVISION.splitlines()])]:
        assert len(grupo)==(22 if inicio==0 else 40)
        aciertos = [0]*6; totales = [0]*6
        for i,(pisos,color,vanos,balcon,techo) in enumerate(grupo,inicio):
            if str(i) not in lecturas: continue
            c = lecturas[str(i)]['campos']
            def contar(v): return sum(letra in 'pv' for letra in v)
            esperado = [pisos,color,contar(vanos) if vanos!='?' else '?',vanos,balcon,techo]
            predicho = [str(c['pisos']) if c['pisos'] else None,c['color'],contar(c['vanos']) if c['vanos'] else None,c['vanos'],
                        str(int(c['balcon'])) if c['balcon'] is not None else None,c['techo']]
            for j,(a,b) in enumerate(zip(esperado,predicho)):
                if a!='?' and b is not None:
                    totales[j]+=1
                    aciertos[j]+=int(a==b)
        print(inicio,list(zip(aciertos,totales)))
    if not archivo: print('segundos',statistics.mean(f['segundos'] for f in lecturas.values()))

if __name__=='__main__': evaluar(Path(sys.argv[1]),*sys.argv[2:])
