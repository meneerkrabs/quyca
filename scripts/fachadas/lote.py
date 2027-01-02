"""Cola ciega efímera. Compartir solo con el lector, nunca con el juego."""
import json, math, os, random, sys
from pathlib import Path
from urllib.parse import urlsplit, unquote
from lector import muestra, requests

def preparar(raiz):
    clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()
    cola = []
    for i,e in enumerate(muestra(raiz)):
        if i in (22,23): continue  # vegetación opaca
        assert e['foto'].isdigit()
        r = requests.get('https://graph.mapillary.com/'+e['foto'],headers={'Authorization':'OAuth '+clave},
            params={'fields':'id,creator,captured_at,computed_compass_angle,compass_angle,thumb_2048_url'},timeout=25)
        if r.status_code!=200: raise RuntimeError(r.status_code)
        d = r.json()
        url = d['thumb_2048_url']
        if urlsplit(url).scheme!='https' or clave in unquote(url) or 'access_token' in url.lower():
            raise ValueError('URL no apta')
        try:
            with requests.get(url,timeout=30,stream=True,allow_redirects=False) as prueba:
                if prueba.status_code!=200 or not prueba.headers.get('Content-Type','').startswith('image/'):
                    raise RuntimeError('No llega la imagen')
        except requests.RequestException: raise RuntimeError('Error de acceso') from None
        centro = d.get('computed_compass_angle')
        if centro is None: centro = d['compass_angle']
        x = (.5+(e['giro']-centro)/360)%1
        ancho = 90 if i<22 else math.degrees(2*math.atan(e['ancho']/2/e['distancia']))
        cola.append(dict(id=i,edificio=('-741_45:' if i<22 else '-732_71:')+str(e['huella']),
            foto=e['foto'],autor=d['creator']['username'],fecha=d['captured_at'],licencia='CC BY-SA 4.0',
            fuente='Mapillary',url=url,acimut=e['giro'],centro_x=round(x,5),campo_horizontal=round(ancho,1),
            objetivo='Fachada central en panorama equirectangular, centro_x en fracción desde la izquierda',
            esquema=1,estado='pendiente'))
    if len(cola)!=60: raise ValueError('Lote incompleto')
    random.Random(282).shuffle(cola)
    os.umask(0o077)
    tmp = raiz/'lote-esteban.tmp'
    tmp.write_text(''.join(json.dumps(f,ensure_ascii=False)+'\n' for f in cola))
    tmp.replace(raiz/'lote-esteban.jsonl')
    print(len(cola))

if __name__=='__main__': preparar(Path(sys.argv[1]))
