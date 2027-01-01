#!/usr/bin/env python3
"""Conteo agregado de restaurantes, cafés, comida rápida y panaderías desde OSM.

Lee un PBF local de Colombia (solo lectura) o un XML .osm pequeño de prueba.
No consulta la red. No carga el país en memoria: en PBF hace dos pasadas
acotadas y solo conserva los elementos que cumplen una de las cuatro
condiciones.

Uso:
  python scripts/comidas/informe.py --pbf RUTA/co.osm.pbf --salida scripts/comidas/informe.json
  python scripts/comidas/informe.py --osm scripts/comidas/ejemplo.osm --salida salida.json
  python scripts/comidas/informe.py --metodo
Dependencia para PBF: Python 3.9 o superior y pyosmium (pip install osmium).
El lector XML .osm usa solo la biblioteca estándar.
"""
import argparse
import hashlib
import json
import os
import sys
from xml.etree import ElementTree

DIR = os.path.dirname(os.path.abspath(__file__))
if DIR not in sys.path:
    sys.path.insert(0, DIR)
import nucleo  # noqa: E402

PBF_POR_DEFECTO = os.path.expanduser('~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf')
SALIDA_POR_DEFECTO = os.path.join(DIR, 'informe.json')

FUENTE = {
    'nombre': 'OpenStreetMap, extracto local de Colombia',
    'url': 'https://download.geofabrik.de/south-america/colombia.html',
    'autor_institucional': 'OpenStreetMap contributors',
    'atribucion': '© OpenStreetMap contributors, ODbL 1.0',
    'licencia': 'ODbL 1.0',
    'licencia_url': 'https://www.openstreetmap.org/copyright',
    'licencia_comprobada': 'ODbL 1.0, declarada en el README del repositorio y en la página de derechos de autor de OpenStreetMap',
}

LIMITACIONES = [
    'Las cifras corresponden al extracto local de Colombia y a la fecha de replicación de su cabecera. Otra fecha, otro extracto u otra consulta pueden dar resultados distintos.',
    'Solo se cuentan cuatro condiciones literales: amenity=restaurant, amenity=cafe, amenity=fast_food y shop=bakery. Otros valores como amenity=bar, amenity=ice_cream, amenity=food_court, shop=pastry, shop=confectionery o shop=coffee quedan fuera. No se deduce ni se corrige la categoría por el nombre, así que un mismo lugar puede estar etiquetado de otra forma en OpenStreetMap.',
    'El solapamiento solo se detecta cuando un mismo elemento cumple más de una de las cuatro condiciones, por ejemplo shop=bakery con amenity=cafe. Como amenity admite un solo valor por elemento, los solapamientos reales se concentran en panaderías con otra etiqueta. No se comparan elementos distintos para buscar duplicados ni locales de la misma marca.',
    'La cobertura de cuisine es la presencia literal de la etiqueta cuisine. Su ausencia no prueba que el lugar no tenga cocina. Los valores se normalizan a minúsculas sin tildes, con guion bajo como espacio y separados por punto y coma. Solo se publican los veinte valores más frecuentes; los valores raros quedan resumidos en el recuento de valores distintos.',
    'Las coordenadas se usan solo en memoria para contar cuántos elementos tienen un punto representativo. Nodo: su coordenada. Vía: media de las coordenadas disponibles de sus nodos. Relación: sin coordenadas en esta ronda. No se publican coordenadas individuales ni identificadores de OpenStreetMap.',
    'La presencia en el extracto no confirma que un lugar esté abierto, cerrado o en funcionamiento. No se leen horarios, no se emite ningún estado de apertura o cierre y no se infiere una fecha de apertura.',
    'No se leen ni publican nombres, marcas, operadores, cadenas, sucursales, direcciones, teléfonos, correos, sitios web, horarios ni identificadores. No se agrupan locales por marca ni se infiere si un lugar es una sucursal o un local independiente.',
    'OpenStreetMap puede contener elementos duplicados, etiquetas equivocadas o lugares ya inexistentes. Como no se leen nombres ni identificadores, no se hace depuración de duplicados y las cifras son recuentos directos de etiquetado.',
    'Las cifras del registro mercantil y de Overpass citadas en el issue 175 no se descargan ni se mezclan en esta ronda. El informe compara únicamente lo que aparece en el extracto local de OpenStreetMap.',
    'Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente resultados agregados admisibles bajo esa licencia y no se redistribuye una base de elementos.',
]


def metodo():
    return {
        'seleccion': {
            'amenity': ['restaurant', 'cafe', 'fast_food'],
            'shop': ['bakery'],
            'regla': 'elementos de OpenStreetMap con amenity en la lista o shop=bakery',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS_LEIDAS),
        'categorias': {
            'restaurant': 'amenity=restaurant',
            'cafe': 'amenity=cafe',
            'fast_food': 'amenity=fast_food',
            'bakery': 'shop=bakery',
        },
        'solapamiento': 'elementos que cumplen más de una de las cuatro condiciones literales; se publican combinaciones y pares con su recuento',
        'cuisine': 'presencia literal de cuisine; cobertura global y por categoría; los valores se separan por punto y coma, se normalizan a minúsculas sin tildes y con guion bajo como espacio; se publican los veinte valores más frecuentes',
        'geometria': 'nodo: coordenada propia; vía: media de las coordenadas disponibles de sus nodos; relación: sin coordenadas en esta ronda; solo se publican recuentos agregados',
        'privacidad': 'no se leen ni escriben nombres, marcas, operadores, direcciones, coordenadas individuales, teléfonos, correos, webs, horarios ni identificadores de elementos; la salida es solo de agregados',
        'estado': 'no se emite estado de apertura o cierre y no se infiere apertura; la presencia en el extracto no prueba que un lugar esté abierto o cerrado',
        'agrupacion': 'No se agrupan locales por marca ni se infiere si un elemento es una sucursal o un local independiente. No se inventan sucursales.',
        'reproducibilidad': 'la salida no incluye fecha de ejecución; con el mismo archivo de entrada el JSON es idéntico; el SHA256 se calcula por bloques; la fecha sale de la cabecera del archivo',
    }


def sha256_archivo(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        while True:
            bloque = f.read(1 << 20)
            if not bloque:
                break
            h.update(bloque)
    return h.hexdigest()


def _leer_etiquetas(leer):
    """Solo amenity, shop y cuisine. Ninguna otra etiqueta se guarda."""
    return {
        'amenity': leer('amenity'),
        'shop': leer('shop'),
        'cuisine': leer('cuisine'),
    }


def _punto_medio(puntos):
    if len(puntos) < 2:
        return None, None
    lat = sum(p[1] for p in puntos) / len(puntos)
    lon = sum(p[0] for p in puntos) / len(puntos)
    return lat, lon


def leer_osm_pbf(ruta):
    import osmium

    reader = osmium.io.Reader(ruta)
    header = reader.header()
    fecha = header.get('osmosis_replication_timestamp') or header.get('timestamp') or ''
    generador = header.get('generator') or ''
    reader.close()

    candidatos = []
    refs_necesarias = set()

    class Primera(osmium.SimpleHandler):
        def _ver(self, o):
            base = _leer_etiquetas(o.tags.get)
            if not nucleo.categorias_de(base):
                return
            if o.is_node():
                base['tipo'] = 'node'
                if o.location.valid():
                    base['lat'] = o.location.lat
                    base['lon'] = o.location.lon
                candidatos.append(base)
            elif o.is_way():
                base['tipo'] = 'way'
                refs = [n.ref for n in o.nodes]
                base['refs'] = refs
                refs_necesarias.update(refs)
                candidatos.append(base)
            elif o.is_relation():
                base['tipo'] = 'relation'
                candidatos.append(base)

        def node(self, n):
            self._ver(n)

        def way(self, w):
            self._ver(w)

        def relation(self, r):
            self._ver(r)

    Primera().apply_file(ruta, locations=False)

    coords = {}
    if refs_necesarias:
        class Segunda(osmium.SimpleHandler):
            def node(self, n):
                if n.id in refs_necesarias and n.location.valid():
                    coords[n.id] = (n.location.lon, n.location.lat)

        Segunda().apply_file(ruta, locations=False)

    elementos = []
    for c in candidatos:
        el = {
            'amenity': c.get('amenity'),
            'shop': c.get('shop'),
            'cuisine': c.get('cuisine'),
            'tipo': c.get('tipo'),
        }
        if c.get('tipo') == 'node':
            if 'lat' in c and 'lon' in c:
                el['lat'] = c['lat']
                el['lon'] = c['lon']
        elif c.get('tipo') == 'way':
            puntos = [coords[r] for r in c.get('refs', []) if r in coords]
            lat, lon = _punto_medio(puntos)
            if lat is not None:
                el['lat'] = lat
                el['lon'] = lon
        elementos.append(el)

    return elementos, {'fecha_pbf': fecha, 'generador': generador}


def leer_osm_xml(ruta):
    """Lector XML .osm solo con biblioteca estándar, pensado para pruebas pequeñas."""
    fecha = ''
    generador = ''
    coords = {}
    nodos_candidatos = []
    vias_candidatas = []
    relaciones_candidatas = []

    for evento, elem in ElementTree.iterparse(ruta, events=('start', 'end')):
        if evento == 'start' and elem.tag == 'osm':
            fecha = elem.attrib.get('osm_base') or elem.attrib.get('timestamp') or ''
            generador = elem.attrib.get('generator') or ''
            continue
        if evento != 'end':
            continue
        if elem.tag in ('tag', 'nd', 'member'):
            continue
        if elem.tag == 'node':
            try:
                nid = int(elem.attrib['id'])
                lat = float(elem.attrib['lat'])
                lon = float(elem.attrib['lon'])
                coords[nid] = (lon, lat)
            except (KeyError, ValueError):
                nid = None
                lat = lon = None
            etiquetas = {'amenity': None, 'shop': None, 'cuisine': None, 'tipo': 'node'}
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave in nucleo.ETIQUETAS_LEIDAS:
                    etiquetas[clave] = valor
            if lat is not None and lon is not None:
                etiquetas['lat'] = lat
                etiquetas['lon'] = lon
            if nucleo.categorias_de(etiquetas):
                nodos_candidatos.append(etiquetas)
            elem.clear()
        elif elem.tag == 'way':
            refs = [int(nd.attrib['ref']) for nd in elem.findall('nd') if nd.attrib.get('ref')]
            etiquetas = {'amenity': None, 'shop': None, 'cuisine': None, 'tipo': 'way'}
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave in nucleo.ETIQUETAS_LEIDAS:
                    etiquetas[clave] = valor
            if nucleo.categorias_de(etiquetas):
                etiquetas['refs'] = refs
                vias_candidatas.append(etiquetas)
            elem.clear()
        elif elem.tag == 'relation':
            etiquetas = {'amenity': None, 'shop': None, 'cuisine': None, 'tipo': 'relation'}
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave in nucleo.ETIQUETAS_LEIDAS:
                    etiquetas[clave] = valor
            if nucleo.categorias_de(etiquetas):
                relaciones_candidatas.append(etiquetas)
            elem.clear()
        else:
            elem.clear()

    elementos = list(nodos_candidatos)
    for via in vias_candidatas:
        el = {
            'amenity': via.get('amenity'),
            'shop': via.get('shop'),
            'cuisine': via.get('cuisine'),
            'tipo': 'way',
        }
        puntos = [coords[r] for r in via.get('refs', []) if r in coords]
        lat, lon = _punto_medio(puntos)
        if lat is not None:
            el['lat'] = lat
            el['lon'] = lon
        elementos.append(el)
    for relacion in relaciones_candidatas:
        elementos.append({
            'amenity': relacion.get('amenity'),
            'shop': relacion.get('shop'),
            'cuisine': relacion.get('cuisine'),
            'tipo': 'relation',
        })
    return elementos, {'fecha_pbf': fecha, 'generador': generador}


def construir_informe(elementos, ruta, entrada):
    agregado = nucleo.agregar(elementos)
    fuente = dict(FUENTE)
    fuente['fecha'] = entrada.get('fecha_pbf') or 'sin fecha en la cabecera'
    return {
        'esquema': nucleo.ESQUEMA,
        'titulo': 'Restaurantes, cafés, comida rápida y panaderías en Colombia: conteo agregado y cobertura de cuisine desde OpenStreetMap',
        'fuente': fuente,
        'entrada': {
            'archivo': os.path.basename(ruta),
            'bytes': os.path.getsize(ruta),
            'sha256': sha256_archivo(ruta),
            'fecha_pbf': entrada.get('fecha_pbf') or '',
            'generador': entrada.get('generador') or '',
            'lectura': 'local, solo lectura',
        },
        'metodo': metodo(),
        'conteos': agregado['conteos'],
        'combinaciones': agregado['combinaciones'],
        'solapamiento': agregado['solapamiento'],
        'cuisine': agregado['cuisine'],
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Conteo agregado de comida desde OSM local')
    parser.add_argument('--pbf', '--osm', dest='pbf', default=PBF_POR_DEFECTO,
                        help='Ruta local del PBF de Colombia o de un XML .osm, solo lectura')
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO, help='Ruta del informe JSON agregado')
    parser.add_argument('--metodo', action='store_true', help='Imprimir solo método y fuente, sin leer datos')
    parser.add_argument('--autoprueba', action='store_true', help='Imprimir la autoprueba del núcleo')
    cfg = parser.parse_args()

    if cfg.autoprueba:
        print(json.dumps(nucleo._autoprueba(), ensure_ascii=False, sort_keys=True))
        return
    if cfg.metodo:
        print(json.dumps({'esquema': nucleo.ESQUEMA, 'fuente': FUENTE, 'metodo': metodo()},
                         ensure_ascii=False, indent=2))
        return
    if not os.path.isfile(cfg.pbf):
        raise SystemExit('No existe el archivo de entrada: %s' % cfg.pbf)
    if cfg.pbf.lower().endswith('.osm'):
        elementos, entrada = leer_osm_xml(cfg.pbf)
    else:
        elementos, entrada = leer_osm_pbf(cfg.pbf)
    informe = construir_informe(elementos, cfg.pbf, entrada)
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        json.dump(informe, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(json.dumps({
        'informe': os.path.basename(cfg.salida),
        'bytes': os.path.getsize(cfg.salida),
        'elementos': informe['conteos']['elementos'],
        'por_categoria': informe['conteos']['por_categoria'],
        'solapamiento': informe['conteos']['elementos_en_solapamiento'],
        'cuisine': informe['cuisine']['porcentaje_con_cuisine'],
        'sha256_entrada': informe['entrada']['sha256'],
        'fecha_pbf': informe['entrada']['fecha_pbf'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
