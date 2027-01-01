#!/usr/bin/env python3
"""Conteo agregado de equipamientos de salud desde OpenStreetMap local.

Lee un PBF local de Colombia (solo lectura) o un XML .osm pequeño de prueba.
No consulta la red. No carga el país en memoria: en PBF hace dos pasadas
acotadas y solo conserva los elementos con amenity o healthcare seleccionados.
Solo consulta amenity y healthcare. No lee nombres, contactos, direcciones,
horarios ni otros campos; no publica identificadores, coordenadas ni posiciones
individuales.

Uso:
  python scripts/salud/informe.py --pbf RUTA/co.osm.pbf --salida scripts/salud/informe.json
  python scripts/salud/informe.py --osm scripts/salud/ejemplo.osm --salida salida.json
  python scripts/salud/informe.py --metodo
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
    'La selección es literal: amenity igual a hospital, clinic, doctors, pharmacy o health_post, y healthcare igual a hospital, clinic, doctors, pharmacy o health_post. En healthcare se acepta el alias explícito doctor como doctors. No se deducen variantes de escritura, traducciones, valores compuestos con punto y coma ni otras etiquetas como dentist, laboratory, healthcare=yes o shop=pharmacy.',
    'Solo se consultan localmente amenity y healthcare. No se leen ni publican nombres, contactos, teléfonos, correos, sitios web, direcciones, operadores, horarios ni otros campos personales. Las coordenadas se usan solo en memoria para contar si un nodo o una vía tienen ubicación disponible; no se publican coordenadas, puntos medios ni identificadores de OpenStreetMap.',
    'Cada elemento de OpenStreetMap se cuenta una sola vez aunque tenga amenity y healthcare. El solapamiento se informa aparte: si ambas claves apuntan a la misma categoría suma una vez en esa categoría y una vez en el contador de solapamiento; si apuntan a categorías distintas suma una vez en el total y en conflictos, y no se suma a ninguna categoría. Los totales por clave no son elementos únicos.',
    'Contar elementos únicos de OpenStreetMap no equivale a contar centros reales únicos: dos elementos distintos que representan el mismo lugar no se fusionan ni se detectan por proximidad en esta ronda.',
    'Las relaciones se cuentan pero no reciben coordenadas en esta ronda. Las vías cuentan como con coordenadas si al menos uno de sus nodos referenciados tiene ubicación; no se publica su punto medio.',
    'La presencia en el extracto no confirma que un centro exista, esté abierto, cerrado, preste servicio, atienda urgencias o acepte pacientes. No se emite ningún estado de apertura, disponibilidad ni consejo sanitario, y no se leen horarios.',
    'OpenStreetMap puede tener datos incompletos, desactualizados, duplicados o con errores de etiquetado. Las cifras describen el archivo con el SHA256 indicado y no la realidad sanitaria del país.',
    'No se consultan fuentes externas, cifras publicadas ni listas de establecimientos. No se mezclan bases con licencias distintas ni se redistribuye una base de elementos: solo se publican agregados admisibles bajo ODbL 1.0.',
    'La categoría se toma de las claves presentes en el mismo elemento. Un elemento con una sola clave reconocida se clasifica por esa clave aunque la otra clave tenga un valor no reconocido, como healthcare=yes.',
    'Los porcentajes se redondean a un decimal. Los agregados por tipo y por categoría se calculan sobre el mismo conjunto de elementos únicos.',
    'Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente resultados agregados admisibles bajo esa licencia.',
]


def metodo():
    return {
        'seleccion': {
            'claves': list(nucleo.ETIQUETAS_LEIDAS),
            'valores_amenity': list(nucleo.CATEGORIAS),
            'valores_healthcare': list(nucleo.CATEGORIAS),
            'alias_healthcare': dict(nucleo.ALIAS_HEALTHCARE),
            'regla': 'elementos de OpenStreetMap con amenity o healthcare igual a una de las categorías listadas; en healthcare se acepta el alias explícito doctor',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS_LEIDAS),
        'categorias': list(nucleo.CATEGORIAS),
        'conteo_unico': 'cada elemento (nodo, vía o relación) se cuenta una sola vez aunque tenga amenity y healthcare',
        'solapamiento': 'si ambas claves apuntan a la misma categoría, el elemento suma una vez en la categoría y se informa aparte en cobertura_claves y en la fila de la categoría; no se suma dos veces al total',
        'conflictos': 'si amenity y healthcare apuntan a categorías distintas, el elemento suma una vez en el total y en conflictos, no se suma a ninguna categoría y se publica solo el par agregado de categorías',
        'por_clave': 'los totales por clave cuentan cada clave reconocida por separado y no son elementos únicos',
        'geometria': 'nodo: coordenada propia; vía: con coordenadas si al menos un nodo referenciado tiene ubicación; relación: sin coordenadas en esta ronda. Solo se publica cuántos elementos tienen ubicación disponible, nunca la ubicación',
        'privacidad': 'solo se consultan localmente amenity y healthcare; las coordenadas se usan en memoria para contar disponibilidad de ubicación. No se leen ni publican nombres, contactos, direcciones, operadores, horarios ni otros campos personales, ni identificadores o coordenadas individuales',
        'estado': 'no se emite estado de apertura, disponibilidad, atención ni consejo sanitario; la presencia en el extracto no confirma que un centro exista o preste servicio',
        'reproducibilidad': 'la salida no incluye fecha de ejecución; con el mismo archivo de entrada el JSON es idéntico; el SHA256 se calcula por bloques; la fecha del PBF sale de la cabecera',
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


def _registro(tipo, cls, con_coordenadas):
    return {
        'tipo': tipo,
        'categoria': cls['categoria'],
        'conflicto': cls['conflicto'],
        'par': cls['par'],
        'cat_amenity': cls['cat_amenity'],
        'cat_healthcare': cls['cat_healthcare'],
        'con_coordenadas': bool(con_coordenadas),
    }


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
            cls = nucleo.clasificar_valores(o.tags.get('amenity'), o.tags.get('healthcare'))
            if cls is None:
                return
            if o.is_node():
                con_coords = bool(o.location.valid())
                candidatos.append(_registro('nodo', cls, con_coords))
            elif o.is_way():
                refs = [n.ref for n in o.nodes]
                refs_necesarias.update(refs)
                candidatos.append(_registro('via', cls, False))
                candidatos[-1]['refs'] = refs
            elif o.is_relation():
                candidatos.append(_registro('relacion', cls, False))

        def node(self, n):
            self._ver(n)

        def way(self, w):
            self._ver(w)

        def relation(self, r):
            self._ver(r)

    Primera().apply_file(ruta, locations=False)

    nodos_con_ubicacion = set()
    if refs_necesarias:
        class Segunda(osmium.SimpleHandler):
            def node(self, n):
                if n.id in refs_necesarias and n.location.valid():
                    nodos_con_ubicacion.add(n.id)

        Segunda().apply_file(ruta, locations=False)

    elementos = []
    for c in candidatos:
        con_coords = c.get('con_coordenadas', False)
        if c['tipo'] == 'via':
            con_coords = any(r in nodos_con_ubicacion for r in c.get('refs', []))
        elementos.append(_registro(c['tipo'], c, con_coords))

    return elementos, {'fecha_pbf': fecha, 'generador': generador}


def leer_osm_xml(ruta):
    """Lector XML .osm solo con biblioteca estándar, pensado para pruebas pequeñas."""
    fecha = ''
    generador = ''
    coords = {}
    nodos = []
    vias = []
    relaciones = []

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
                con_coords = True
            except (KeyError, ValueError):
                con_coords = False
            amenity = None
            healthcare = None
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave == 'amenity':
                    amenity = valor
                elif clave == 'healthcare':
                    healthcare = valor
            cls = nucleo.clasificar_valores(amenity, healthcare)
            if cls is not None:
                nodos.append(_registro('nodo', cls, con_coords))
            elem.clear()
        elif elem.tag == 'way':
            refs = []
            for nd in elem.findall('nd'):
                try:
                    refs.append(int(nd.attrib.get('ref')))
                except (TypeError, ValueError):
                    continue
            amenity = None
            healthcare = None
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave == 'amenity':
                    amenity = valor
                elif clave == 'healthcare':
                    healthcare = valor
            cls = nucleo.clasificar_valores(amenity, healthcare)
            if cls is not None:
                reg = _registro('via', cls, any(r in coords for r in refs))
                vias.append(reg)
            elem.clear()
        elif elem.tag == 'relation':
            amenity = None
            healthcare = None
            for hijo in elem.findall('tag'):
                clave = hijo.attrib.get('k')
                valor = hijo.attrib.get('v')
                if clave == 'amenity':
                    amenity = valor
                elif clave == 'healthcare':
                    healthcare = valor
            cls = nucleo.clasificar_valores(amenity, healthcare)
            if cls is not None:
                relaciones.append(_registro('relacion', cls, False))
            elem.clear()
        else:
            elem.clear()

    return nodos + vias + relaciones, {'fecha_pbf': fecha, 'generador': generador}


def construir_informe(elementos, ruta, entrada):
    agregado = nucleo.agregar(elementos)
    fuente = dict(FUENTE)
    fuente['fecha'] = entrada.get('fecha_pbf') or 'sin fecha en la cabecera'
    return {
        'esquema': nucleo.ESQUEMA,
        'titulo': 'Equipamientos de salud en Colombia: agregados nacionales desde OpenStreetMap',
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
        'categorias': agregado['categorias'],
        'conflictos': agregado['conflictos'],
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Conteo agregado de equipamientos de salud desde OSM local')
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
        'clasificados': informe['conteos']['clasificados'],
        'conflictos_entre_claves': informe['conteos']['conflictos_entre_claves'],
        'sha256_entrada': informe['entrada']['sha256'],
        'fecha_pbf': informe['entrada']['fecha_pbf'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
