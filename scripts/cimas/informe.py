#!/usr/bin/env python3
"""Agregado nacional de cimas, volcanes, glaciares, pasos y miradores desde un PBF local.

Lee en una sola pasada el PBF de OpenStreetMap indicado con --pbf, sin red y
sin cargar el país en memoria. La ruta del PBF no está fijada en el
repositorio: se indica con --pbf o con la variable CIMAS_PBF, y el informe
solo guarda el nombre del archivo, nunca la ruta local. Solo selecciona
natural=peak, natural=volcano, natural=glacier, mountain_pass=yes y
tourism=viewpoint. De name únicamente comprueba la presencia de la clave con
el operador de pertenencia, sin leer ni guardar su valor. De ele lee el texto
para clasificarlo como valor válido en metros, ausente o inválido. Para
comprobar si un contorno de glaciar cierra, pyosmium compara en memoria la
primera y la última referencia de nodo del way; ninguna referencia se guarda
ni se publica. No lee identificadores, coordenadas, direcciones, contactos ni
otros datos personales. La salida contiene solo agregados.

Uso:
  python scripts/cimas/informe.py --pbf RUTA/co.osm.pbf --salida scripts/cimas/informe.json
  CIMAS_PBF=RUTA/co.osm.pbf python scripts/cimas/informe.py --salida scripts/cimas/informe.json
  python scripts/cimas/informe.py --metodo
Dependencia: Python 3.9 o superior y pyosmium (pip install osmium) para leer el PBF.
"""
import argparse
import hashlib
import json
import os
import sys

DIR = os.path.dirname(os.path.abspath(__file__))
if DIR not in sys.path:
    sys.path.insert(0, DIR)
sys.dont_write_bytecode = True
import nucleo  # noqa: E402

SALIDA_POR_DEFECTO = os.path.join(DIR, 'informe.json')
FUENTE = {
    'bron': 'OpenStreetMap, extracto de Geofabrik co.osm.pbf',
    'url': 'https://download.geofabrik.de/south-america/colombia.html',
    'autor': '© OpenStreetMap contributors',
    'atribucion': '© OpenStreetMap contributors, ODbL 1.0',
    'licencia': 'ODbL 1.0',
    'licencia_url': 'https://www.openstreetmap.org/copyright',
}
LIMITACIONES = [
    'Los conteos corresponden al extracto local de Geofabrik para Colombia y a la fecha de replicación de la cabecera del PBF. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas.',
    'Los conteos son de elementos de OpenStreetMap sin deduplicar: incluyen duplicados, nodos superpuestos y tramos sueltos si existen. No se hacen cruces espaciales ni se confirma que dos elementos sean el mismo lugar.',
    'La selección de cimas es natural=peak, la de volcanes natural=volcano, la de glaciares natural=glacier, la de pasos mountain_pass=yes y la de miradores tourism=viewpoint. Un elemento natural=saddle sin mountain_pass=yes queda fuera de pasos; un elemento puede entrar en más de un conjunto si cumple varios selectores.',
    'La presencia de name solo indica que la clave existe en el elemento, sin leer ni guardar su valor. No se valida que el valor tenga texto útil, no se distingue idioma ni se revisan etiquetas alternativas como name:es o alt_name.',
    'ele es una etiqueta de OpenStreetMap, no una medición propia ni una altura verificada. válida significa que el texto se puede interpretar como un número no negativo en metros, con o sin sufijo m. Un valor ausente o inválido no implica que el lugar no tenga altura real.',
    'Un valor ele con un único dígito inicial, punto y tres cifras, como 1.331 m, es ambiguo: puede ser 1331 m con punto de miles o 1,331 m con punto decimal. Se toma como separador de miles, una convención observada en el extracto local; con más de un dígito antes del punto, como 12.345, se toma como decimal. Esa ambigüedad no cambia ningún conteo: en ambas lecturas la etiqueta cuenta como válida y el valor numérico no se publica.',
    'Los contornos de glaciar son la geometría mapeada en OpenStreetMap con natural=glacier en la fecha del extracto. El informe no mide el hielo actual, no confirma que el hielo exista hoy, no calcula área, volumen ni retroceso y puede incluir contornos de hielo desaparecido o faltar glaciares.',
    'Los pasos y miradores son solo elementos etiquetados así en OpenStreetMap. El informe no evalúa accesibilidad, permisos, cierres, propiedad del terreno ni condiciones de visita, y no emite juicios de acceso.',
    'No se leen ni publican nombres, coordenadas, direcciones, teléfonos, correos, sitios web, operadores ni otros datos personales. Las referencias de nodo de los ways de glaciar se comparan solo en memoria para comprobar si el contorno cierra: no se guardan, no se publican y ningún identificador de elemento aparece en la salida. No se usan otras fuentes distintas del PBF local de OpenStreetMap.',
    'Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente agregados; no se redistribuye una base de elementos ni se mezcla con otras licencias.',
]


def metodo():
    return {
        'seleccion': {
            'cimas': 'natural=peak',
            'volcanes': 'natural=volcano',
            'glaciares': 'natural=glacier',
            'pasos': 'mountain_pass=yes',
            'miradores': 'tourism=viewpoint',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS_LEIDAS),
        'etiquetas_presencia': list(nucleo.ETIQUETAS_PRESENCIA),
        'etiquetas_estructura_relacion': list(nucleo.ETIQUETAS_ESTRUCTURA_RELACION),
        'nombre': 'presencia de la clave name con el operador de pertenencia, sin leer ni guardar su valor; no se distingue el contenido ni el idioma',
        'ele': 'número no negativo en metros, con o sin sufijo m; vacío o ausente cuenta como ausente; el resto como inválida. Un dígito inicial con punto y tres cifras (1.331 m) se toma como separador de miles (1331 m) y con más de un dígito antes del punto (12.345) como decimal. La lectura de miles o decimal solo cambia el valor numérico, que no se publica: en ambas la etiqueta cuenta como válida, así que la ambigüedad de 1.331 m no cambia ningún conteo',
        'contornos_glaciar': 'para way se comprueba en memoria si el contorno cierra (al menos cuatro referencias y primera igual a la última, con is_closed de pyosmium); para relation se distingue multipolygon de otra; node se cuenta aparte. Las referencias de nodo se usan solo para esa comprobación y no se guardan ni se publican',
        'privacidad': 'no se lee ni escribe el valor de name; solo se comprueba su presencia con el operador de pertenencia. Las referencias de nodo de los ways de glaciar se comparan solo en memoria para comprobar el cierre del contorno; no se guardan ni se publican y ningún identificador de elemento llega a la salida. No se leen ni escriben coordenadas, direcciones, contactos ni otros datos personales',
        'reproducibilidad': 'la salida no incluye fecha de ejecución ni la ruta local del PBF, solo el nombre del archivo; con el mismo PBF el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF',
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


def leer_osm(pbf):
    import osmium

    reader = osmium.io.Reader(pbf)
    header = reader.header()
    fecha = header.get('osmosis_replication_timestamp') or header.get('timestamp') or ''
    generador = header.get('generator') or ''
    reader.close()

    class Lector(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.features = []

        def _ver(self, o):
            tags = o.tags
            natural = tags.get('natural')
            tourism = tags.get('tourism')
            paso = tags.get('mountain_pass')
            if natural not in ('peak', 'volcano', 'glacier') and tourism != 'viewpoint' and paso != 'yes':
                return
            osm = 'node' if o.is_node() else ('way' if o.is_way() else 'relation')
            feature = {
                'osm': osm,
                'natural': natural,
                'tourism': tourism,
                'mountain_pass': paso,
                'name_presente': 'name' in tags,
                'ele': tags.get('ele'),
            }
            if osm == 'way' and natural == 'glacier':
                # El cierre se comprueba en memoria comparando la primera y la
                # última referencia del way dentro de pyosmium. Ninguna
                # referencia se copia a la salida ni se guarda.
                feature['way_cerrado'] = len(o.nodes) >= 4 and o.is_closed()
            elif osm == 'relation' and natural == 'glacier':
                feature['relacion_multipoligono'] = (tags.get('type') or '') == 'multipolygon'
            self.features.append(feature)

        def node(self, n):
            self._ver(n)

        def way(self, w):
            self._ver(w)

        def relation(self, r):
            self._ver(r)

    lector = Lector()
    lector.apply_file(pbf, locations=False)
    return lector.features, {
        'fecha_replicacion': fecha,
        'generador': generador,
    }


def construir_informe(features, pbf, entrada):
    agregado = nucleo.agregar(features)
    return {
        'esquema': nucleo.ESQUEMA,
        'titulo': 'Cimas, volcanes, glaciares, pasos y miradores de Colombia: agregado de OpenStreetMap',
        'fuente': dict(FUENTE),
        'entrada': {
            'archivo': os.path.basename(pbf),
            'bytes': os.path.getsize(pbf),
            'sha256': sha256_archivo(pbf),
            'fecha_replicacion': entrada['fecha_replicacion'],
            'generador': entrada['generador'],
            'lectura': 'local, solo lectura',
        },
        'metodo': metodo(),
        'conteos': agregado['conteos'],
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Agregado nacional de cimas, volcanes, glaciares, pasos y miradores desde OSM')
    parser.add_argument('--pbf', default=os.environ.get('CIMAS_PBF') or None,
                        help='Ruta local del PBF de Colombia, solo lectura. Obligatoria salvo con --metodo; también se admite la variable CIMAS_PBF')
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO, help='Ruta del informe JSON agregado')
    parser.add_argument('--metodo', action='store_true', help='Imprimir solo método, fuente y reglas, sin leer el PBF')
    cfg = parser.parse_args()

    if cfg.metodo:
        print(json.dumps({'esquema': nucleo.ESQUEMA, 'fuente': FUENTE, 'metodo': metodo()},
                         ensure_ascii=False, indent=2))
        return

    if not cfg.pbf:
        parser.error('falta --pbf (o la variable CIMAS_PBF) con la ruta local del PBF; la ruta no está fijada en el repositorio')
    if not os.path.isfile(cfg.pbf):
        raise SystemExit('No existe el PBF: %s' % cfg.pbf)
    features, entrada = leer_osm(cfg.pbf)
    informe = construir_informe(features, cfg.pbf, entrada)
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        json.dump(informe, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(json.dumps({
        'informe': os.path.basename(cfg.salida),
        'bytes': os.path.getsize(cfg.salida),
        'totales': {nombre: informe['conteos'][nombre]['total'] for nombre in nucleo.CONJUNTOS},
        'sha256_pbf': informe['entrada']['sha256'],
        'fecha_replicacion': informe['entrada']['fecha_replicacion'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
