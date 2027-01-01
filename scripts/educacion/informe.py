#!/usr/bin/env python3
"""Conteo agregado de equipamientos educativos desde OpenStreetMap local.

Lee un PBF local de Colombia (solo lectura) o un XML .osm pequeno de prueba.
No consulta la red. No carga el pais en memoria: en PBF hace dos pasadas
acotadas y solo conserva los elementos con amenity educativa seleccionada o
building=school. Solo consulta las claves amenity y building. No lee nombres,
contactos, direcciones, horarios, rutas ni otros campos; no publica
identificadores, coordenadas, posiciones individuales ni valores de etiquetas
no reconocidos.

Uso:
  python scripts/educacion/informe.py --pbf RUTA/co.osm.pbf --salida scripts/educacion/informe.json
  python scripts/educacion/informe.py --osm scripts/educacion/ejemplo.osm --salida salida.json
  python scripts/educacion/informe.py --metodo
Dependencia para PBF: Python 3.9 o superior y pyosmium (pip install osmium).
El lector XML .osm usa solo la biblioteca estandar.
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
    'descripcion': 'OpenStreetMap, extracto local de Colombia de Geofabrik',
    'url': 'https://download.geofabrik.de/south-america/colombia.html',
    'autor_institucional': 'OpenStreetMap contributors',
    'atribucion': '© OpenStreetMap contributors, ODbL 1.0',
    'licencia': 'ODbL 1.0',
    'licencia_url': 'https://www.openstreetmap.org/copyright',
    'licencia_comprobada': 'ODbL 1.0, declarada en el README del repositorio y en la pagina de derechos de autor de OpenStreetMap',
}

LIMITACIONES = [
    'Las cifras corresponden al extracto local de Colombia de Geofabrik y a la fecha de replicacion de su cabecera. Otra fecha, otro extracto u otra consulta pueden dar resultados distintos.',
    'La seleccion es literal: amenity igual a school, kindergarten, college o university. No se deducen variantes de escritura, mayusculas, traducciones ni valores compuestos con punto y coma. Otros valores de amenity no se cuentan ni se copian a la salida.',
    'Solo se consultan localmente amenity y building. No se leen ni publican nombres, contactos, telefonos, correos, sitios web, direcciones, operadores, horarios, rutas, alumnado ni otros campos personales. Las coordenadas se usan solo en memoria para contar si un nodo o una via tienen ubicacion disponible; no se publican coordenadas, puntos medios ni identificadores de OpenStreetMap.',
    'El solapamiento con building=school se mide en el mismo elemento de OpenStreetMap: un elemento seleccionado cuenta como con_building_school solo si ademas lleva building=school. No se mide solapamiento espacial con contornos de edificios separados, ni cercania, ni pertenencia a un mismo predio.',
    'Los elementos building=school se cuentan aunque no tengan amenity educativa. Los que no la tienen se informan como sin_amenity_educativa y no se suman a los elementos educativos.',
    'Cada elemento de OpenStreetMap se cuenta una sola vez. Contar elementos unicos no equivale a contar sedes reales unicas: dos elementos distintos que representan el mismo lugar no se fusionan ni se detectan por proximidad en esta ronda.',
    'Las relaciones se cuentan pero no reciben coordenadas en esta ronda. Las vias cuentan como con coordenadas si al menos uno de sus nodos referenciados tiene ubicacion; no se publica su punto medio.',
    'La presencia en el extracto no confirma que un centro exista, este abierto, cerrado, preste servicio o tenga matricula. No se emite estado de apertura, calendario, horario ni consejo educativo, y no se leen esos campos.',
    'OpenStreetMap puede tener datos incompletos, desactualizados, duplicados o con errores de etiquetado. Las cifras describen el archivo con el SHA256 indicado y no la realidad educativa del pais.',
    'No se consultan fuentes externas, cifras publicadas, directorios oficiales ni listas de sedes. No se mezclan bases con licencias distintas ni se redistribuye una base de elementos: solo se publican agregados admisibles bajo ODbL 1.0.',
    'Los porcentajes se redondean a un decimal. Los agregados por tipo y por categoria se calculan sobre el mismo conjunto de elementos unicos.',
    'Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican unicamente resultados agregados admisibles bajo esa licencia.',
]


def metodo():
    return {
        'seleccion': {
            'claves': list(nucleo.ETIQUETAS_LEIDAS),
            'valores_amenity': list(nucleo.CATEGORIAS),
            'valor_building': nucleo.VALOR_BUILDING,
            'regla': 'elementos de OpenStreetMap con amenity igual a school, kindergarten, college o university, o con building igual a school',
            'solapamiento': 'un elemento educativo cuenta como con_building_school si en el mismo elemento building es igual a school',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS_LEIDAS),
        'categorias': list(nucleo.CATEGORIAS),
        'conteo_unico': 'cada elemento (nodo, via o relacion) se cuenta una sola vez; los elementos building=school sin amenity educativa se informan aparte y no se suman a los educativos',
        'geometria': 'nodo: coordenada propia; via: con coordenadas si al menos un nodo referenciado tiene ubicacion; relacion: sin coordenadas en esta ronda. Solo se publica cuantos elementos tienen ubicacion disponible, nunca la ubicacion',
        'privacidad': 'solo se consultan localmente amenity y building; las coordenadas se usan en memoria para contar disponibilidad de ubicacion. No se leen ni publican nombres, contactos, direcciones, operadores, horarios, rutas, alumnado ni otros campos personales, ni identificadores, coordenadas o valores de etiquetas no reconocidos',
        'estado': 'no se emite estado de apertura, disponibilidad, calendario, horario ni consejo educativo; la presencia en el extracto no confirma que un centro exista o preste servicio',
        'reproducibilidad': 'la salida no incluye fecha de ejecucion; con el mismo archivo de entrada el JSON es identico; el SHA256 se calcula por bloques; la fecha del PBF sale de la cabecera',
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
        'building_school': cls['building_school'],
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
            tags = o.tags
            cls = nucleo.clasificar_valores(tags.get('amenity'), tags.get('building'))
            if cls is None:
                return
            if o.is_node():
                con_coords = bool(o.location.valid())
                candidatos.append(_registro('nodo', cls, con_coords))
            elif o.is_way():
                refs = [n.ref for n in o.nodes]
                refs_necesarias.update(refs)
                registro = _registro('via', cls, False)
                registro['refs'] = refs
                candidatos.append(registro)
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


def _etiquetas_seleccion(elem):
    amenity = None
    building = None
    for hijo in elem.findall('tag'):
        clave = hijo.attrib.get('k')
        if clave == 'amenity':
            amenity = hijo.attrib.get('v')
        elif clave == 'building':
            building = hijo.attrib.get('v')
    return amenity, building


def leer_osm_xml(ruta):
    """Lector XML .osm solo con biblioteca estandar, pensado para pruebas pequenas."""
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
            amenity, building = _etiquetas_seleccion(elem)
            cls = nucleo.clasificar_valores(amenity, building)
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
            amenity, building = _etiquetas_seleccion(elem)
            cls = nucleo.clasificar_valores(amenity, building)
            if cls is not None:
                vias.append(_registro('via', cls, any(r in coords for r in refs)))
            elem.clear()
        elif elem.tag == 'relation':
            amenity, building = _etiquetas_seleccion(elem)
            cls = nucleo.clasificar_valores(amenity, building)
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
        'titulo': 'Equipamientos educativos en Colombia: agregados nacionales desde OpenStreetMap',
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
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Conteo agregado de equipamientos educativos desde OSM local')
    parser.add_argument('--pbf', '--osm', dest='pbf', default=PBF_POR_DEFECTO,
                        help='Ruta local del PBF de Colombia o de un XML .osm, solo lectura')
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO, help='Ruta del informe JSON agregado')
    parser.add_argument('--metodo', action='store_true', help='Imprimir solo metodo y fuente, sin leer datos')
    parser.add_argument('--autoprueba', action='store_true', help='Imprimir la autoprueba del nucleo')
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
        'elementos_educativos': informe['conteos']['elementos_educativos'],
        'con_building_school': informe['conteos']['con_building_school'],
        'building_school': informe['conteos']['building_school']['total'],
        'sha256_entrada': informe['entrada']['sha256'],
        'fecha_pbf': informe['entrada']['fecha_pbf'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
