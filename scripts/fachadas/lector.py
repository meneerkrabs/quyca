"""Proyección en memoria y lectura local. No se escribe la URL de descarga."""
from base64 import b64encode
from io import BytesIO
from pathlib import Path
import sys, json, time
import requests
import numpy as np
from PIL import Image
from cobertura import guardar

imagen = BytesIO

def muestra(raiz):
    c = json.loads((raiz/'control.json').read_text())
    for f in c['frentes']:
        este = f['huella'] in (37537,40501,40503,40508,40531,40538,40548,40675,37586)
        yield dict(foto=c['fotos'][str(f['foto'])],huella=f['huella'],giro=122 if este else 302)
    enlaces = json.loads((raiz/'-732_71.enlaces.json').read_text())['enlaces']
    elegidas = set()
    for e in sorted(enlaces,key=lambda e:-e['confianza']):
        if e['huella'] in elegidas or e['huella']>=1000000 or not 4<=e['ancho']<=20: continue
        elegidas.add(e['huella'])
        yield dict(e,tesela='-732_71')
        if len(elegidas)==40: break

def proyectar(e):
    clave = (Path.home()/'.config/quyca/mapillary-token').read_text().strip()
    assert e['foto'].isdigit()
    r = requests.get('https://graph.mapillary.com/'+e['foto'],headers={'Authorization':'OAuth '+clave},
                     params={'fields':'id,creator,captured_at,computed_compass_angle,compass_angle,thumb_2048_url'},timeout=25)
    if r.status_code!=200: raise RuntimeError(r.status_code)
    d = r.json()
    e.update(autor=d['creator']['username'],fecha=d['captured_at'],licencia='CC BY-SA 4.0',fuente='Mapillary')
    centro = d.get('computed_compass_angle')
    if centro is None: centro = d['compass_angle']
    try:
        foto = requests.get(d['thumb_2048_url'],timeout=35)
        if foto.status_code!=200: raise RuntimeError(foto.status_code)
    except requests.RequestException:
        raise RuntimeError('Fallo de descarga') from None
    with imagen(foto.content) as b, Image.open(b) as img:
        w,h = img.size
        if abs(w/h-2)>.03: raise ValueError('No es equirectangular')
        y,x = np.mgrid[0:384,0:448]
        x,y = (x-224)/208,(290-y)/208
        u = ((.5+(e['giro']-centro)/360+np.arctan(x)/(2*np.pi))*w).astype(int)%w
        v = ((.5-np.arctan2(y,np.hypot(x,1))/np.pi)*h).astype(int)
        return Image.fromarray(np.asarray(img.convert('RGB'))[v,u])

COLORES = ['blanco','gris','amarillo','azul','verde','rojo','naranja','marron','rosa']
ESQUEMA = dict(pisos=dict(type='integer',minimum=1,maximum=6),color=dict(type='string',enum=COLORES),
               vanos=dict(type='string',pattern='^[pv-]{1,9}(/[v-]{1,9}){0,5}$'),
               balcon=dict(type='boolean'),techo=dict(type='string',enum=['plano','teja','fronton']))

def leer(img,version=1):
    with imagen() as b:
        img.save(b,'JPEG',quality=93)
        url = 'data:image/jpeg;base64,'+b64encode(b.getvalue()).decode()
    texto = ('Describe only the central building facade. pisos: visible floor count. color: main wall color in Spanish. '
             'vanos: one row per floor bottom up, separated by /, left to right p door v window - blank. '
             'balcon: visible projecting balcony. techo: plano flat, teja sloped tiles, fronton pediment. No names or text.')
    if version==2:
        texto += (' Never guess obscured fields: use null. One continuous shop opening counts once. '
                  'Use exactly one row per visible floor. A double door is one opening.')
    contenido = [dict(type='image_url' ,image_url=dict(url=url)),dict(type='text',text=texto)]
    propiedades = ESQUEMA if version==1 else {k:{'anyOf':[v,{'type':'null'}]} for k,v in ESQUEMA.items()}
    esquema = dict(type='object',properties=propiedades,required=list(ESQUEMA),additionalProperties=False)
    r = requests.post('http://127.0.0.1:18972/v1/chat/completions',timeout=90,json=dict(
        model='local',temperature=0,seed=282,max_tokens=120,messages=[dict(role='user',content=contenido)],
        response_format=dict(type='json_schema',json_schema=dict(name='fachada',strict=True,schema=esquema))))
    if r.status_code!=200: raise RuntimeError(r.status_code)
    return json.loads(r.json()['choices'][0]['message']['content'])

if __name__=='__main__':
    raiz = Path(sys.argv[1]); destino = raiz/'lecturas.json'
    registros = json.loads(destino.read_text()) if destino.exists() else {}
    for i,e in enumerate(muestra(raiz)):
        if str(i) in registros: continue
        with proyectar(e) as img:
            inicio = time.monotonic()
            campos = leer(img)
            registros[str(i)] = dict(enlace=e,campos=campos,segundos=time.monotonic()-inicio,lector='Qwen3-VL-2B-Instruct-Q8_0',version='1')
            guardar(destino,registros)
        if len(registros)>=int(sys.argv[2]): break
