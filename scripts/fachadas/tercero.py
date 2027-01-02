"""Vistas frontales privadas. Ejes locales este, norte, arriba."""
import json, os, sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial.transform import Rotation
from scipy.ndimage import map_coordinates
from PIL import ImageDraw
from originales import descargar, np, Image, requests
from vincular import metros, PILOTOS
from segundo import filas


def candidatos(raiz):
    control = json.loads((raiz/'control.json').read_text())
    previas = filas(raiz/'lote-esteban.jsonl') + list(json.loads((raiz/'seleccion-2.json').read_text()).values())
    fotos = {e['foto'] for e in previas} | set(control['fotos'].values())
    usados = {e['edificio'] for e in previas} | {'-741_45:'+k for k in control['ids']}
    for n,(lon,lat) in enumerate(PILOTOS,1):
        t = f'{int(lon*10//1)}_{int(lat*10//1)}'
        enlaces = json.loads((raiz/(t+'.enlaces.json')).read_text())['enlaces']
        anillos = {a['id']:a['ring'] for p in sorted((raiz/'huellas').glob(t+'.*.json')) for a in json.loads(p.read_text())}
        i = 0
        for e in sorted(enlaces,key=lambda a:a['angulo']+abs(a['distancia']-10)):
            k = t+':'+str(e['huella'])
            if k in usados or e['foto'] in fotos or not 4<=e['ancho']<=24 or e['angulo']>35: continue
            anillo = anillos[e['huella']]
            j = e['arista']
            extremos = [anillo[j],anillo[(j+1)%len(anillo)]]
            if abs(np.linalg.norm(np.subtract(*extremos))-e['ancho'])>.01: continue
            usados.add(k); fotos.add(e['foto']); i+=1
            yield dict(id=n*1000+i,edificio=k,extremos=extremos,foto=e['foto'])


def proyectar(img, extremos, camara, rotacion, lado=640, altura=None):
    a,b = (np.array(extremos)-camara)*[1,-1]
    ancho = np.linalg.norm(b-a)
    derecha = (b-a)/ancho
    frente = np.array([-derecha[1],derecha[0]])
    if frente@a<0: derecha,frente = -derecha,-frente
    fondo = frente@a
    centro = (a+b)/2
    if fondo<2 or abs(centro@derecha)>fondo: raise ValueError('Vista rasante')
    # Plano paralelo al muro; el margen representa 8 % del ancho a cada lado.
    alto = altura or max(10,1.25*ancho)
    if altura: lado = min(lado,round(1200*1.16*ancho/alto))
    escala = 1.16*ancho/lado
    y,x = np.ogrid[:min(1280,round(alto/escala)),:lado]
    horizontal = centro + (x.T-lado/2)*escala*derecha
    vertical = (len(y)-y)*escala-(4.6 if altura else 3.2)
    rayos = [horizontal[:,0]*r[0]+horizontal[:,1]*r[1]+vertical*r[2] for r in rotacion]
    u = (.5+np.arctan2(rayos[0],rayos[2])/(2*np.pi))*img.width
    v = (.5+np.arctan2(rayos[1],np.hypot(rayos[0],rayos[2]))/np.pi)*img.height
    rgb = np.asarray(img)
    vista = Image.fromarray(np.stack([map_coordinates(c,[v,u],order=1,mode='grid-wrap') for c in rgb.transpose(2,0,1)],axis=2))
    for borde in (.08,1.08):
        i = round(lado*borde/1.16)
        ImageDraw.Draw(vista).line((i,0,i,vista.height),fill='#00ffff',width=2)
    return vista


def preparar(raiz,e):
    ruta = raiz/f"{e['id']}.jpg"
    if ruta.exists(): return
    clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()
    if not e['foto'].isdigit(): raise ValueError('Foto')
    resp = requests.get('https://graph.mapillary.com/'+e['foto'],headers={'Authorization':'OAuth '+clave},
        params={'fields':'id,creator,captured_at,computed_geometry,computed_rotation,thumb_original_url'},timeout=25,allow_redirects=False)
    if resp.status_code!=200: raise ValueError('Metadatos')
    d = resp.json()
    camara = metros(*d['computed_geometry']['coordinates'][:2])
    rotacion = Rotation.from_rotvec(d['computed_rotation']).as_matrix()
    with descargar(d['thumb_original_url']) as img:
        if img.width!=2*img.height: raise ValueError('No es panorama')
        vista = proyectar(img,e['extremos'],camara,rotacion)
    datos = dict(e,autor=d['creator']['username'],fecha=d['captured_at'],camara=camara,rotacion=d['computed_rotation'])
    ruta.with_suffix('.json').write_text(json.dumps(datos))
    vista.save(ruta,quality=94)


if __name__=='__main__':
    os.umask(0o077)
    raiz = Path(sys.argv[1]); carpeta = raiz/'candidatas-3'; carpeta.mkdir(exist_ok=True)
    def procesar(e):
        try: preparar(carpeta,e)
        except (ValueError,KeyError,requests.RequestException,RuntimeError) as error:
            print(e['id'],type(error).__name__,flush=True)
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(procesar,sorted((e for e in candidatos(raiz) if e['id']%1000<=int(sys.argv[2])),key=lambda e:e['id']%1000)))
