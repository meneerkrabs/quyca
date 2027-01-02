"""Segundo ensayo: original verificado, mejor ángulo y contraste de detalle."""
import json, math, os, random, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import unquote, urlsplit
from scipy.ndimage import laplace
from lector import Image, imagen, np, requests
from cobertura import guardar

def descargar(url):
    try:
        with requests.get(url,timeout=45,allow_redirects=False) as r:
            if r.status_code!=200: raise ValueError('Imagen no disponible')
            with imagen(r.content) as b, Image.open(b) as img:
                return img.convert('RGB')
    except requests.RequestException: raise RuntimeError('Error de imagen') from None

def recortar(img,x,campo):
    # Centrar el frente y reservar margen para medianeras y cubierta.
    y,u = np.mgrid[0:640,0:640]
    focal = 320/math.tan(math.radians(min(109,max(36,campo*1.24)))/2)
    u,y = (u-320)/focal,(486-y)/focal
    a = ((x+np.arctan(u)/(2*np.pi))*img.width).astype(int)%img.width
    b = ((.5-np.arctan2(y,np.hypot(u,1))/np.pi)*img.height).astype(int)
    return Image.fromarray(np.asarray(img)[b,a])

def evaluar(e):
    clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()
    if not e['foto'].isdigit(): raise ValueError('Id incorrecto')
    r = requests.get('https://graph.mapillary.com/'+e['foto'],headers={'Authorization':'OAuth '+clave},
        params={'fields':'id,creator,captured_at,width,height,computed_compass_angle,compass_angle,thumb_original_url,quality_score'},timeout=30)
    if r.status_code!=200: raise RuntimeError(r.status_code)
    d = r.json(); url = d['thumb_original_url']
    if urlsplit(url).scheme!='https' or clave in unquote(url) or 'access_token' in url.lower(): raise ValueError('URL')
    centro = d.get('computed_compass_angle')
    if centro is None: centro = d['compass_angle']
    x = (.5+(e['giro']-centro)/360)%1
    ancho = math.degrees(2*math.atan(e['ancho']*math.cos(math.radians(e['angulo']))/2/e['distancia']))
    with descargar(url) as img:
        if img.size!=(d['width'],d['height']) or img.width!=2*img.height: return None
        with recortar(img,x,ancho) as vista:
            detalle = float(laplace(np.asarray(vista.convert('L'),dtype=float)[100:470,120:520]).var())
    nota = e['confianza']*.5 + (d.get('quality_score') or 0)*.15 + .2*min(1,detalle/140) + .15*min(1,ancho/55)
    return dict(foto=e['foto'],autor=d['creator']['username'],fecha=d['captured_at'],licencia='CC BY-SA 4.0',
        fuente='Mapillary',url=url,acimut=e['giro'],centro_x=round(x,6),campo_horizontal=round(ancho,2),
        ancho=d['width'],alto=d['height'],nitidez=round(detalle,2),incidencia=e['angulo'],distancia=e['distancia'],
        puntuacion=round(nota,4),esquema=2,estado='pendiente',objetivo='Fachada central. Centro_x es la fracción horizontal en el panorama. Null si no es visible.')

def grupos(raiz):
    anteriores = sorted((e for e in map(json.loads,(raiz/'lote-esteban.jsonl').read_text().splitlines()) if e['id']>=22),
                        key=lambda e:e['campo_horizontal'])[:30]
    control = json.loads((raiz/'control.json').read_text())
    for t in ['-732_71','-736_56','-741_45']:
        enlaces = json.loads((raiz/(t+'.enlaces.json')).read_text())['enlaces']
        candidatos = {}
        for e in sorted(enlaces,key=lambda e:-e['confianza']):
            if t=='-741_45' and (str(e['huella']) in control['ids'] or e['foto'] in control['fotos'].values() or e['autor']=='104911905082020'): continue
            if e['angulo']>38 or e['distancia']>19 or not 3<=e['ancho']<22: continue
            candidatos.setdefault((e['huella'],e['arista']),[]).append(e)
        if t=='-732_71':
            for f in anteriores:
                e = next(a for a in enlaces if a['foto']==f['foto'] and a['huella']==int(f['edificio'].split(':')[1]) and a['giro']==f['acimut'])
                opciones = candidatos.get((e['huella'],e['arista']),[e])
                yield f['id'],f['edificio'],opciones[:3]
        else:
            edificios = set(); fotos = set()
            for (huella,_),opciones in candidatos.items():
                e = opciones[0]
                if huella in edificios or e['foto'] in fotos or not 5<=e['ancho']<=16: continue
                edificios.add(huella); fotos.add(e['foto'])
                yield (199 if t=='-736_56' else 299)+len(edificios),f'{t}:{huella}',opciones[:3]
                if len(edificios)==(54 if t=='-736_56' else 30): break

def elegir(tarea):
    i,edificio,opciones = tarea
    validas = [a for a in map(evaluar,opciones) if a]
    if not validas: raise ValueError(f'Sin vista original: {i}')
    return dict(max(validas,key=lambda e:e['puntuacion']),id=i,edificio=edificio,candidatas=len(validas))

if __name__=='__main__':
    raiz = Path(sys.argv[1]); os.umask(0o077)
    destino = raiz/'seleccion-2.json'
    registro = json.loads(destino.read_text()) if destino.exists() else {}
    with ThreadPoolExecutor(2) as pool:
        for fila in pool.map(elegir,[g for g in grupos(raiz) if str(g[0]) not in registro]):
            registro[str(fila['id'])] = fila
            guardar(destino,registro)
    print(len(registro))
