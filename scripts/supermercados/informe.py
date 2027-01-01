#!/usr/bin/env python3
"""Conteo agregado de supermercados y tiendas de conveniencia desde OSM local.

Lee un PBF local de Colombia (solo lectura) o un XML .osm pequeño de prueba.
No consulta la red. No carga el país en memoria: en PBF hace dos pasadas
acotadas y solo conserva los elementos con shop en FORMATOS. Solo consulta
shop, name, brand y la presencia de addr:street y addr:housenumber; no
publica nombres de tiendas independientes, direcciones ni coordenadas
individuales.

Uso:
  python scripts/supermercados/informe.py --pbf RUTA/co.osm.pbf --salida scripts/supermercados/informe.json
  python scripts/supermercados/informe.py --osm scripts/supermercados/ejemplo.osm --salida salida.json
  python scripts/supermercados/informe.py --metodo
Dependencia para PBF: Python 3.9 o superior y pyosmium (pip install osmium).
El lector XML .osm usa solo la biblioteca estándar.
"""
import argparse
import hashlib
import json
import os
import sys
from xml.etree import ElementTree

sys.dont_write_bytecode = True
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
    'El catálogo parte de las marcas nombradas en el issue 174 y añade de forma explícita Surtimax como categoría adicional (nombrada en el issue 87, no en el 174) y los subformatos Ara Express, Carulla Express, Éxito Express y Éxito Vecino. No son variantes de escritura ni confirman sucursales. Solo se reconocen las cadenas y alias listados en el catálogo, sin adivinar por parecido; nombres con texto adicional, errores de escritura no listados, marcas ausentes o tiendas independientes quedan fuera de las cifras por cadena y solo se cuentan como no reconocidos.',
    'La marca se toma de name o brand con coincidencia exacta normalizada. No se usa operator, porque no es el nombre de marca de la tienda. Si name y brand apuntan a cadenas distintas, el elemento se cuenta como conflicto y no se suma a ninguna cadena.',
    'El formato es el valor literal de la etiqueta shop del extracto. No se deduce ni se corrige el formato por el nombre, así que un mismo formato puede estar etiquetado de forma distinta en OpenStreetMap.',
    'Los candidatos a duplicado son una señal conservadora: elementos de la misma cadena con coordenadas representativas a 50 m o menos. No confirma que sean duplicados reales, no agrupa cadenas distintas y no revisa elementos sin coordenadas, incluidas las relaciones.',
    'Las relaciones se cuentan pero no reciben coordenadas en esta ronda. Las vías usan la media de sus nodos como punto representativo.',
    'La presencia en el extracto no confirma que una tienda esté abierta, cerrada o en funcionamiento, y no confirma sucursales; no se leen horarios. No se emite ningún estado de apertura ni se inventan sucursales.',
    'Justo & Bueno y Colsubsidio se separan como cadenas históricas según el issue 174 y las fuentes públicas que cita. No se comprueba local por local su situación actual ni se confirma que existan o sigan abiertas sus sucursales; OpenStreetMap puede conservar elementos antiguos o con nombres reutilizados.',
    'Se consultan localmente shop, name y brand para clasificar cada elemento, y addr:street y addr:housenumber solo para comprobar si están presentes. Las coordenadas de nodos y vías seleccionados se usan en memoria para los conteos de ubicación y los candidatos a duplicado. No se consultan teléfonos, correos, sitios web, operator, horarios ni otros contactos. No se publican nombres de tiendas independientes, direcciones, textos de etiquetas, coordenadas individuales ni identificadores de OpenStreetMap: solo agregados por cadena y formato. No se redistribuye una base de elementos ni se genera una ficha por sucursal.',
    'Las cifras publicadas en 2026 citadas en el issue 174 no se descargan ni se mezclan en esta ronda. El informe compara únicamente lo que aparece en el extracto local de OpenStreetMap.',
    'Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente resultados agregados admisibles bajo esa licencia.',
]


def metodo():
    nacionales = [c['nombre'] for c in nucleo.CATALOGO if c['grupo'] == 'nacional']
    regionales = [c['nombre'] for c in nucleo.CATALOGO if c['grupo'] == 'regional']
    historicas = [c['nombre'] for c in nucleo.CATALOGO if c['historica']]
    return {
        'seleccion': {
            'shop': list(nucleo.FORMATOS),
            'regla': 'elementos de OpenStreetMap con shop igual a uno de los formatos listados',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS_LEIDAS),
        'catalogo': {
            'nacionales': nacionales,
            'regionales': regionales,
            'historicas': historicas,
        },
        'catalogo_alcance': {
            'base': 'marcas nacionales, regionales e históricas nombradas en el issue 174',
            'categoria_adicional': ['Surtimax'],
            'categoria_adicional_nota': 'Surtimax se añade como categoría adicional: está nombrada en el issue 87, no en el issue 174',
            'subformatos_explicitos': ['Ara Express', 'Carulla Express', 'Éxito Express', 'Éxito Vecino'],
            'nota': 'Los alias del catálogo son formas de nombre listadas explícitamente; los subformatos no son variantes de escritura y ninguna entrada confirma que existan sucursales',
        },
        'reconocimiento_marca': 'coincidencia exacta del texto normalizado de name o brand con los alias explícitos del catálogo (formas de nombre y subformatos listados; no se deducen variantes de escritura); operator no se usa; si name y brand apuntan a cadenas distintas se marca conflicto',
        'formatos': 'valor literal de shop; no se deduce formato por el nombre',
        'geometria': 'nodo: coordenada propia; vía: media de las coordenadas de sus nodos; relación: sin coordenadas en esta ronda',
        'ubicacion': 'solo agregados por cadena: con_coordenadas, sin_coordenadas, con_calle (addr:street presente) y con_numero (addr:housenumber presente)',
        'duplicados': {
            'regla': 'elementos de la misma cadena con coordenadas representativas a una distancia igual o menor que el radio',
            'radio_m': nucleo.RADIO_DUPLICADO_M,
            'limitacion': 'es una señal para revisión, no confirma duplicados reales y excluye elementos sin coordenadas',
        },
        'cadenas_historicas': lista_historica_metodo(historicas),
        'privacidad': 'se consultan localmente shop, name y brand, y la presencia de addr:street y addr:housenumber; las coordenadas de nodos y vías seleccionados se usan en memoria para agregados. No se consultan teléfonos, correos, webs, operator, horarios ni otros contactos. No se publican nombres de tiendas independientes, direcciones, coordenadas individuales ni identificadores de elementos; la salida es solo de agregados y no incluye fichas por sucursal',
        'estado': 'no se emite estado de apertura o cierre; la presencia en el extracto no prueba que una tienda esté abierta ni confirma sucursales; las cadenas históricas se separan sin comprobar cada sucursal',
        'reproducibilidad': 'la salida no incluye fecha de ejecución; con el mismo archivo de entrada el JSON es idéntico; el SHA256 se calcula por bloques; la fecha del PBF sale de la cabecera',
    }


def lista_historica_metodo(historicas):
    return ('cadenas históricas mencionadas en el issue 174: ' + ', '.join(historicas) +
            '. Su presencia en OpenStreetMap no se interpreta como apertura ni cierre, y no confirma sucursales; no se comprueba local por local su situación actual.')


def sha256_archivo(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        while True:
            bloque = f.read(1 << 20)
            if not bloque:
                break
            h.update(bloque)
    return h.hexdigest()


def _etiquetas_leidas(leer):
    return {
        'shop': leer('shop'),
        'nombre': leer('name'),
        'marca': leer('brand'),
        'calle': bool(leer('addr:street')),
        'numero': bool(leer('addr:housenumber')),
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
            shop = o.tags.get('shop')
            if shop not in nucleo.FORMATOS:
                return
            base = _etiquetas_leidas(o.tags.get)
            base['shop'] = shop
            if o.is_node():
                if o.location.valid():
                    base['lat'] = o.location.lat
                    base['lon'] = o.location.lon
                candidatos.append(base)
            elif o.is_way():
                refs = [n.ref for n in o.nodes]
                base['refs'] = refs
                refs_necesarias.update(refs)
                candidatos.append(base)
            elif o.is_relation():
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
            'shop': c['shop'],
            'nombre': c.get('nombre'),
            'marca': c.get('marca'),
            'calle': c.get('calle'),
            'numero': c.get('numero'),
        }
        if 'lat' in c and 'lon' in c:
            el['lat'] = c['lat']
            el['lon'] = c['lon']
        elif c.get('refs'):
            puntos = [coords[r] for r in c['refs'] if r in coords]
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
            shop = None
            etiquetas = {'shop': None, 'nombre': None, 'marca': None, 'calle': False, 'numero': False}
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave == 'shop':
                    shop = valor
                elif clave == 'name':
                    etiquetas['nombre'] = valor
                elif clave == 'brand':
                    etiquetas['marca'] = valor
                elif clave == 'addr:street':
                    etiquetas['calle'] = bool(valor)
                elif clave == 'addr:housenumber':
                    etiquetas['numero'] = bool(valor)
            if shop in nucleo.FORMATOS:
                etiquetas['shop'] = shop
                if lat is not None and lon is not None:
                    etiquetas['lat'] = lat
                    etiquetas['lon'] = lon
                nodos_candidatos.append(etiquetas)
            elem.clear()
        elif elem.tag == 'way':
            refs = [int(nd.attrib['ref']) for nd in elem.findall('nd') if nd.attrib.get('ref')]
            shop = None
            etiquetas = {'shop': None, 'nombre': None, 'marca': None, 'calle': False, 'numero': False}
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave == 'shop':
                    shop = valor
                elif clave == 'name':
                    etiquetas['nombre'] = valor
                elif clave == 'brand':
                    etiquetas['marca'] = valor
                elif clave == 'addr:street':
                    etiquetas['calle'] = bool(valor)
                elif clave == 'addr:housenumber':
                    etiquetas['numero'] = bool(valor)
            if shop in nucleo.FORMATOS:
                etiquetas['shop'] = shop
                etiquetas['refs'] = refs
                vias_candidatas.append(etiquetas)
            elem.clear()
        elif elem.tag == 'relation':
            shop = None
            etiquetas = {'shop': None, 'nombre': None, 'marca': None, 'calle': False, 'numero': False}
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave == 'shop':
                    shop = valor
                elif clave == 'name':
                    etiquetas['nombre'] = valor
                elif clave == 'brand':
                    etiquetas['marca'] = valor
                elif clave == 'addr:street':
                    etiquetas['calle'] = bool(valor)
                elif clave == 'addr:housenumber':
                    etiquetas['numero'] = bool(valor)
            if shop in nucleo.FORMATOS:
                etiquetas['shop'] = shop
                relaciones_candidatas.append(etiquetas)
            elem.clear()
        else:
            elem.clear()

    elementos = list(nodos_candidatos)
    for via in vias_candidatas:
        el = {
            'shop': via['shop'],
            'nombre': via.get('nombre'),
            'marca': via.get('marca'),
            'calle': via.get('calle'),
            'numero': via.get('numero'),
        }
        puntos = [coords[r] for r in via.get('refs', []) if r in coords]
        lat, lon = _punto_medio(puntos)
        if lat is not None:
            el['lat'] = lat
            el['lon'] = lon
        elementos.append(el)
    for relacion in relaciones_candidatas:
        elementos.append({
            'shop': relacion['shop'],
            'nombre': relacion.get('nombre'),
            'marca': relacion.get('marca'),
            'calle': relacion.get('calle'),
            'numero': relacion.get('numero'),
        })
    return elementos, {'fecha_pbf': fecha, 'generador': generador}


def construir_informe(elementos, ruta, entrada):
    agregado = nucleo.agregar(elementos)
    fuente = dict(FUENTE)
    fuente['fecha'] = entrada.get('fecha_pbf') or 'sin fecha en la cabecera'
    return {
        'esquema': nucleo.ESQUEMA,
        'titulo': 'Supermercados y tiendas de conveniencia en Colombia: conteo agregado por marca y formato desde OpenStreetMap',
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
        'cadenas': agregado['cadenas'],
        'cadenas_historicas': agregado['cadenas_historicas'],
        'candidatos_duplicados': agregado['candidatos_duplicados'],
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Conteo agregado de supermercados y tiendas de conveniencia desde OSM local')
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
        'reconocidos': informe['conteos']['reconocidos'],
        'sha256_entrada': informe['entrada']['sha256'],
        'fecha_pbf': informe['entrada']['fecha_pbf'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
