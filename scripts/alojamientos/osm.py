"""Extrae alojamientos turísticos de un archivo local de OpenStreetMap (solo lectura).

Uso:
  python scripts/alojamientos/osm.py ARCHIVO.osm.pbf --salida osm-alojamientos.json
         [--almacen flex_mem] [--fecha AAAA-MM-DD]

Lee el archivo en streaming con pyosmium (dos pasadas cuando hace falta armar áreas).
Toma nodos, vías y relaciones con tourism en TIPOS y descarta las viviendas
(tourism=apartment) y los moteles (van en el issue 93). Copia solo etiquetas no
personales: nombre comercial, tipo, dirección, edificio y número de habitaciones.
Nunca copia teléfono, correo, sitio web, operador ni propietario.
Calcula el municipio con los polígonos de boundary=administrative admin_level=6
dentro de Colombia (admin_level=2, name=Colombia). Sin polígono que lo contenga,
el objeto queda con municipio nulo.
El resultado es la capa ODbL 1.0, separada del registro del RNT (CC BY-SA 4.0).

La fuente es © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org.
"""
import argparse
import json
import sys
import time

import osmium
from osmium.filter import TagFilter
from shapely import STRtree
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

FUENTE = 'https://www.openstreetmap.org'
LICENCIA = 'ODbL 1.0'
AUTOR = '© OpenStreetMap contributors'
ATRIBUCION = '© OpenStreetMap contributors, ODbL 1.0'

TIPOS = ('hotel', 'hostel', 'guest_house', 'camp_site', 'chalet', 'alpine_hut', 'wilderness_hut')
EXCLUIDOS = {'apartment': 'vivienda', 'motel': 'fuera_de_alcance'}
# Únicas etiquetas que se copian al resultado.
ETIQUETAS_PERMITIDAS = ('name', 'tourism', 'addr:housenumber', 'addr:street', 'addr:city', 'building', 'rooms')

PARES_FILTRO = tuple(('tourism', t) for t in TIPOS + tuple(EXCLUIDOS)) + (('boundary', 'administrative'),)


def limpiar(valor, maximo=180):
    if valor is None:
        return ''
    return ' '.join(str(valor).split())[:maximo]


def poligono_de_area(area):
    """Convierte un área de osmium en un polígono de shapely. None si no se puede."""
    partes = []
    for exterior in area.outer_rings():
        anillo = [(n.location.lon, n.location.lat) for n in exterior if n.location.valid()]
        if len(anillo) < 4:
            continue
        huecos = []
        for interior in area.inner_rings(exterior):
            agujero = [(n.location.lon, n.location.lat) for n in interior if n.location.valid()]
            if len(agujero) >= 4:
                huecos.append(agujero)
        try:
            partes.append(Polygon(anillo, huecos))
        except ValueError:
            continue
    if not partes:
        return None
    return partes[0] if len(partes) == 1 else unary_union(partes)


def entero(valor):
    try:
        n = int(str(valor).strip())
    except (TypeError, ValueError):
        return None
    return n if n >= 0 else None


def datos_objeto(clave, tags, lat, lon, es_area):
    habitaciones = entero(tags.get('rooms'))
    return {
        'osm': clave,
        'tourism': tags.get('tourism'),
        'nombre': limpiar(tags.get('name')),
        'calle': limpiar(tags.get('addr:street')) or None,
        'numero': limpiar(tags.get('addr:housenumber')) or None,
        'ciudad': limpiar(tags.get('addr:city')) or None,
        'edificio': limpiar(tags.get('building')) or None,
        'habitaciones': habitaciones,
        'area': es_area,
        'lat': round(lat, 5) if lat is not None else None,
        'lon': round(lon, 5) if lon is not None else None,
        'municipio': None,
    }


def extraer(ruta, almacen='flex_mem'):
    inicio = time.time()
    limites = {2: [], 6: []}
    alojamientos = {}
    excluidos = {k: 0 for k in EXCLUIDOS}
    sin_nombre = 0
    sin_geometria = 0
    relaciones_vistas = set()

    procesador = (osmium.FileProcessor(ruta, osmium.osm.ALL)
                  .with_locations(almacen)
                  .with_areas(TagFilter(*PARES_FILTRO))
                  .with_filter(TagFilter(*PARES_FILTRO)))

    for obj in procesador:
        tags = obj.tags
        clase = obj.type_str()
        if clase == 'a':
            tourism = tags.get('tourism')
            if tags.get('boundary') == 'administrative' and tags.get('admin_level') in ('2', '6'):
                poligono = poligono_de_area(obj)
                if poligono is not None and not poligono.is_empty:
                    nombre = limpiar(tags.get('name'))
                    limites[int(tags.get('admin_level'))].append((obj.orig_id(), nombre, poligono))
                continue
            if tourism in EXCLUIDOS:
                excluidos[tourism] += 1
                continue
            if tourism in TIPOS:
                nombre = limpiar(tags.get('name'))
                if not nombre:
                    sin_nombre += 1
                    continue
                poligono = poligono_de_area(obj)
                if poligono is None or poligono.is_empty:
                    sin_geometria += 1
                    continue
                centro = poligono.centroid
                origen = 'w' if obj.from_way() else 'r'
                clave = f'{origen}{obj.orig_id()}'
                alojamientos[clave] = datos_objeto(clave, tags, centro.y, centro.x, True)
            continue
        if clase == 'n':
            tourism = tags.get('tourism')
            if tourism in EXCLUIDOS:
                excluidos[tourism] += 1
                continue
            if tourism in TIPOS:
                if not limpiar(tags.get('name')):
                    sin_nombre += 1
                    continue
                if not obj.location.valid():
                    sin_geometria += 1
                    continue
                clave = f'n{obj.id}'
                alojamientos[clave] = datos_objeto(clave, tags, obj.location.lat, obj.location.lon, False)
            continue
        if clase == 'w':
            tourism = tags.get('tourism')
            if tourism in EXCLUIDOS:
                excluidos[tourism] += 1
                continue
            if tourism in TIPOS:
                if not limpiar(tags.get('name')):
                    sin_nombre += 1
                    continue
                puntos = [(n.location.lon, n.location.lat) for n in obj.nodes if n.location.valid()]
                if not puntos:
                    sin_geometria += 1
                    continue
                lat = sum(p[1] for p in puntos) / len(puntos)
                lon = sum(p[0] for p in puntos) / len(puntos)
                clave = f'w{obj.id}'
                alojamientos[clave] = datos_objeto(clave, tags, lat, lon, False)
            continue
        if clase == 'r':
            if tags.get('tourism') in TIPOS:
                relaciones_vistas.add(obj.id)

    # Polígono de Colombia para descartar límites de países vecinos.
    colombia = [p for (_, nombre, p) in limites[2] if nombre.lower() == 'colombia']
    colombia = unary_union(colombia) if colombia else None

    zonas = []
    for _, nombre, poligono in limites[6]:
        if not nombre:
            continue
        if colombia is not None:
            try:
                if not colombia.intersects(poligono):
                    continue
                if not colombia.buffer(0.01).contains(poligono.representative_point()):
                    continue
            except Exception:
                continue
        partes = list(poligono.geoms) if hasattr(poligono, 'geoms') else [poligono]
        for parte in partes:
            if parte.is_empty or parte.area <= 0:
                continue
            zonas.append((nombre, parte))

    arbol = STRtree([z[1] for z in zonas]) if zonas else None

    def municipio_de(lat, lon):
        if arbol is None:
            return None
        punto = Point(lon, lat)
        indices = arbol.query(punto)
        mejor = None
        for i in indices:
            nombre, poligono = zonas[int(i)]
            if poligono.contains(punto) or poligono.touches(punto):
                if mejor is None or poligono.area < mejor[0]:
                    mejor = (poligono.area, nombre)
        return mejor[1] if mejor else None

    con_municipio = 0
    for objeto in alojamientos.values():
        if objeto['lat'] is None:
            continue
        nombre = municipio_de(objeto['lat'], objeto['lon'])
        objeto['municipio'] = nombre.upper() if nombre else None
        if nombre:
            con_municipio += 1

    relaciones_sueltas = sum(1 for rid in relaciones_vistas if f'r{rid}' not in alojamientos)
    objetos = sorted(alojamientos.values(), key=lambda o: (o['tourism'], o['osm']))
    resumen = {
        'objetos': len(objetos),
        'conMunicipio': con_municipio,
        'sinMunicipio': len(objetos) - con_municipio,
        'sinNombre': sin_nombre,
        'sinGeometria': sin_geometria,
        'relacionesSinArea': relaciones_sueltas,
        'excluidos': excluidos,
        'limitesNivel6': len(zonas),
        'segundos': round(time.time() - inicio, 1),
    }
    return objetos, resumen


def fecha_archivo(ruta):
    try:
        cabecera = osmium.io.Reader(osmium.io.File(ruta), osmium.osm.NOTHING).header()
        valor = cabecera.get('timestamp', '') or ''
        return valor[:10] if len(valor) >= 10 and valor[4] == '-' else None
    except Exception:
        return None


def main(argv=None):
    parser = argparse.ArgumentParser(description='Extrae alojamientos turísticos de un archivo OSM local.')
    parser.add_argument('entrada')
    parser.add_argument('--salida', required=True)
    parser.add_argument('--almacen', default='flex_mem')
    parser.add_argument('--fecha', default=None)
    opciones = parser.parse_args(argv)
    objetos, resumen = extraer(opciones.entrada, opciones.almacen)
    documento = {
        'bron': FUENTE,
        'licentie': LICENCIA,
        'autor': AUTOR,
        'fuente': FUENTE,
        'fecha': opciones.fecha or fecha_archivo(opciones.entrada),
        'licencia': LICENCIA,
        'atribucion': ATRIBUCION,
        'alcance': 'Alojamientos turísticos en OpenStreetMap. Viviendas (tourism=apartment) y moteles excluidos.',
        'tipos': list(TIPOS),
        'etiquetas': list(ETIQUETAS_PERMITIDAS),
        'resumen': resumen,
        'objetos': objetos,
    }
    with open(opciones.salida, 'w', encoding='utf8') as f:
        json.dump(documento, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print(json.dumps(resumen))
    return 0


if __name__ == '__main__':
    sys.exit(main())
