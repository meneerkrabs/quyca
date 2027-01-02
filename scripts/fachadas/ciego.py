"""Preparar después de revisar las vistas, antes de ejecutar el primer lector."""
from originales import Path, json, os, random, sys, guardar
from medir import respuesta

raiz = Path(sys.argv[1]); os.umask(0o077)
datos = json.loads((raiz/'seleccion-2.json').read_text())
referencia = {}
cola = []
for fila in (raiz/'revision-2.txt').read_text().splitlines():
    k,p,c,v,b,t = fila.split()
    valores = dict(pisos=None if p=='?' else int(p),color=c,vanos=v,balcon=None if b=='?' else b=='1',techo=t)
    campos = {a:None if valor=='?' else valor for a,valor in valores.items()}
    if not respuesta(dict(id=int(k),campos=campos,lector='control',version='2')) or k in referencia:
        raise ValueError('Referencia inválida: '+k)
    referencia[k]=campos
    f = datos[k]
    cola.append(dict(f,campo_vista=max(36,min(109,f['campo_horizontal']*1.24)),horizonte_y=486/640,
                     objetivo='Solo fachada central visible en la vista cuadrada: centro_x fracción de panorama, campo_vista en grados, horizonte_y desde arriba. null si queda cortada.'))
if len({f['edificio'] for f in cola if f['id']>=200})<30: raise ValueError('Faltan edificios nuevos')
if len({f['foto'] for f in cola})!=len(cola): raise ValueError('Foto repetida')
guardar(raiz/'referencia-2.json',referencia)
random.Random(283).shuffle(cola)
(raiz/'lote-esteban-2.jsonl').write_text(''.join(json.dumps(f,ensure_ascii=False)+'\n' for f in cola))
print(len(cola),sum(f['id']>=200 for f in cola))
