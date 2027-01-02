"""Rectificación reanudable. No guardar ni el panorama ni su URL firmada."""
import os, sys, json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tercero import requests, proyectar, Rotation, descargar


def nombre(f,v):
    return f"{f['huella']}-{f['arista']}-{v['foto']}.jpg"


def obtener(raiz,frentes):
    cache = raiz/'vistas'; cache.mkdir(exist_ok=True)
    pendientes = defaultdict(list)
    for f in frentes:
        for v in f['vistas']:
            if not (cache/nombre(f,v)).exists(): pendientes[v['foto']].append((f,v))
    clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()

    def convertir(d):
        try:
            with descargar(d['thumb_original_url']) as img:
                if img.width!=2*img.height: return 0
                for f,v in pendientes[d['id']]:
                    alto = max(9,min(26,(f['pisos'] or 2)*3.5+4.5))
                    vista = proyectar(img,f['extremos'],v['camara'],Rotation.from_rotvec(v['rotacion']).as_matrix(),720,alto)
                    ruta = cache/nombre(f,v)
                    vista.save(ruta.with_suffix('.tmp'),'JPEG',quality=93)
                    ruta.with_suffix('.tmp').replace(ruta)
            return 1
        except (KeyError,ValueError,OSError,RuntimeError): return 0

    ids = list(pendientes)
    with ThreadPoolExecutor(2) as pool:
        for i in range(0,len(ids),36):
            grupo = ids[i:i+36]
            if not all(k.isdigit() for k in grupo): raise ValueError('Foto')
            r = requests.get('https://graph.mapillary.com/images',headers={'Authorization':'OAuth '+clave},
                params={'image_ids':','.join(grupo),'fields':'id,thumb_original_url'},timeout=45,allow_redirects=False)
            if r.status_code!=200: raise RuntimeError(r.status_code)
            n = sum(pool.map(convertir,r.json()['data']))
            print(i,len(ids),'recibidas',n,flush=True)
            if not n: raise RuntimeError('Sin descargas')


if __name__=='__main__':
    os.umask(0o077)
    raiz = Path(sys.argv[1])
    obtener(raiz,json.loads((raiz/'cruce.json').read_text())['frentes'][:int(sys.argv[2])])
