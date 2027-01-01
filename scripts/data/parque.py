"""Recorte en metros QTS1 de una vía cerrada. Python 3 y Shapely 2."""
import argparse
import json
import random
from pathlib import Path
from shapely.geometry import Point, LineString, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep


def generar(osm, via):
    elementos = osm['elements']
    parque = next(e for e in elementos if e['type'] == 'way' and e['id'] == via)
    caja = parque['bounds']
    X = round((81.9 + (caja['minlon'] + caja['maxlon']) / 2) * 110585.9)
    Z = round((13.5 - (caja['minlat'] + caja['maxlat']) / 2) * 111195.1)

    def puntos(e):
        return [(round((p['lon'] + 81.9)*110585.9-X, 1), round((13.5-p['lat'])*111195.1-Z, 1))
                for p in e.get('geometry', [e])]

    borde = puntos(parque)
    limite = Polygon(borde)
    if not limite.is_valid or borde[0] != borde[-1]:
        raise ValueError('Se necesita una vía cerrada válida')
    datos = dict(id=via, nombre=parque['tags'].get('name'), origen=[X,Z], borde=borde,
                 bron='© OpenStreetMap contributors', licentie='ODbL 1.0', fecha=osm['osm3s']['timestamp_osm_base'],
                 nivel='generado', procedencia='id positivo: medido en OSM; negativo: estimado')
    for k in 'agua isla senda puente cancha juego arbol edificio reja entrada plaza banca luz basura'.split():
        datos[k] = []
    miembros = set()
    for e in elementos:
        if e['type'] == 'relation' and e.get('tags', {}).get('natural') == 'water':
            for m in e['members']:
                if m['type'] != 'way':
                    continue
                linea = puntos(m)
                if not limite.intersects(LineString(linea)):
                    continue
                if linea[0] != linea[-1]:
                    raise ValueError('Unir primero los anillos fragmentados')
                datos['isla' if m['role']=='inner' else 'agua'].append([m['ref'], linea])
                miembros.add(m['ref'])
    for e in elementos:
        d = e.get('tags', {})
        if not d or e['type']=='relation' or e['type']=='way' and e['id'] in miembros:
            continue
        p = puntos(e)
        fila = [e['id'], p]
        ocio, via_osm = d.get('leisure'), d.get('highway')
        if e['type']=='node':
            if not limite.buffer(3).covers(Point(p[0])):
                continue
            tipo = {'bench':'banca','waste_basket':'basura'}.get(d.get('amenity'))
            if d.get('natural')=='tree': tipo='arbol'
            if d.get('barrier') in ('gate','entrance') or 'entrance' in d: tipo='entrada'
            if via_osm=='street_lamp': tipo='luz'
            if tipo: datos[tipo].append(fila)
            continue
        linea = LineString(p)
        # Las canchas del entorno no pertenecen al Parque Central.
        if ocio=='pitch' or d.get('barrier')=='fence':
            if ocio!='pitch':
                recorte = linea.intersection(limite.buffer(85))
                for parte in getattr(recorte, 'geoms', [recorte]):
                    if not parte.is_empty and parte.geom_type=='LineString':
                        datos['reja'].append([e['id'], [(round(x,1),round(z,1)) for x,z in parte.coords]])
                continue
            if limite.distance(linea)<=85:
                datos['cancha'].append(fila+[d.get('sport','')])
        elif not limite.intersects(linea):
            continue
        elif 'building' in d: datos['edificio'].append(fila+[d.get('name','')])
        elif ocio=='playground': datos['juego'].append(fila)
        elif d.get('natural')=='water': datos['agua'].append(fila)
        elif d.get('area')=='yes' and via_osm=='pedestrian': datos['plaza'].append(fila)
        elif via_osm in ('cycleway','footway','path','pedestrian','steps','service'):
            ancho = d.get('width','').rstrip(' m')
            medido = ancho.replace('.','',1).isdigit() and 0 < float(ancho) < 30
            ancho = float(ancho) if medido else {'service':5,'cycleway':3,'pedestrian':5}.get(via_osm,2.4)
            tipo = 'puente' if d.get('bridge','no')!='no' else 'senda'
            datos[tipo].append(fila+[ancho,d.get('surface','asphalt' if via_osm=='cycleway' else 'compacted'),
                                     bool(medido),'surface' in d,via_osm])
    prohibido = [Polygon(p).buffer(1) for k in ('agua','cancha','edificio','plaza','juego')
                 for _,p,*_ in datos[k] if len(p)>=3]
    prohibido.extend(LineString(p).buffer(a/2+.45) for k in ('senda','puente') for _,p,a,*_ in datos[k])
    libre = prep(limite.difference(unary_union(prohibido)))
    arboles = [a for a in datos['arbol'] if libre.contains(Point(a[1][0]))]
    azar = random.Random(via)
    x,z,u,v = limite.bounds
    # Bosquetes, no una retícula ni una distribución uniforme por todo el prado.
    centros = [(azar.uniform(x,u),azar.uniform(z,v)) for _ in range(max(1,int(limite.area/6500)))]
    for i in range(min(14000, int(limite.area/84))):
        if i%5:
            cx,cz = azar.choice(centros)
            punto = round(azar.gauss(cx,21),1),round(azar.gauss(cz,21),1)
        else:
            punto = round(azar.uniform(x,u),1), round(azar.uniform(z,v),1)
        if libre.contains(Point(punto)) and all((a-punto[0])**2+(b-punto[1])**2>25 for _,[(a,b)] in arboles):
            arboles.append([-i-1,[punto]])
    datos['arbol'] = arboles
    return datos


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('via', type=int)
    cli.add_argument('extracto', type=Path, help='JSON de Overpass con out geom')
    cli.add_argument('salida', type=Path)
    args = cli.parse_args()
    resultado = generar(json.loads(args.extracto.read_text()), args.via)
    args.salida.parent.mkdir(parents=True, exist_ok=True)
    args.salida.write_text(json.dumps(resultado, ensure_ascii=False, separators=(',',':'))+'\n')
