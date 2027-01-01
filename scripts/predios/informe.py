#!/usr/bin/env python3
"""Agregado nacional de predios agrícolas desde un PBF local de OpenStreetMap.

Lee el PBF de Colombia indicado en una sola pasada, sin red y sin cargar el
país en memoria. Selecciona place=farm, landuse=farmyard, landuse=farmland,
landuse=orchard y edificios con valores explícitos de building. Solo consulta
esas tres claves con get directo, sin iterar ni listar las etiquetas del
elemento. No lee ni guarda nombres, direcciones, contactos, operadores
ni coordenadas. Las referencias de nodos se comparan solo en memoria para
comprobar el cierre de las vías. La salida contiene solo agregados.

Uso:
  python scripts/predios/informe.py --pbf RUTA/co.osm.pbf --salida scripts/predios/informe.json
  python scripts/predios/informe.py --metodo
Dependencia: Python 3.9 o superior y pyosmium (pip install osmium) para leer el PBF.
"""
import argparse
import hashlib
import json
import os
import re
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
TITULO = 'Predios agrícolas de Colombia: agregado de OpenStreetMap'
SIN_GENERADOR = 'sin dato'
FECHA = re.compile(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z')


def generador_fijo(valor):
    if isinstance(valor, str) and re.fullmatch(r'osmium/[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}', valor):
        return valor
    return SIN_GENERADOR


def validar_fecha(valor):
    if not isinstance(valor, str) or not FECHA.fullmatch(valor):
        raise SystemExit('La fecha de replicación del PBF no tiene formato válido')
    return valor


LIMITACIONES = [
    'Los conteos corresponden al extracto local de Geofabrik para Colombia y a la fecha de replicación de la cabecera del PBF. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas.',
    'Los conteos son de elementos de OpenStreetMap sin deduplicar: una misma finca puede estar trazada como nodo, vía y relación, o repetida con geometrías distintas. No se hacen cruces espaciales ni se confirma que dos elementos representen el mismo predio.',
    'La selección es literal: place=farm, landuse=farmyard, landuse=farmland, landuse=orchard y building con uno de los valores explícitos de edificio agrícola. Quedan fuera building=yes, warehouse, farm_auxiliary y cualquier otro valor, así como los valores compuestos con punto y coma. La lista de edificios es cerrada y no deduce sinónimos ni variantes de escritura.',
    'Los totales por conjunto no se pueden sumar: un mismo elemento puede cumplir varios conjuntos a la vez. Se publican aparte los elementos únicos, la distribución por número de conjuntos, los cruces por pares y las combinaciones exactas.',
    'Contar elementos etiquetados en OpenStreetMap no equivale a contar fincas, cultivos, edificios ni hectáreas reales. El informe no verifica propiedad, tenencia, producción, área, rendimiento, ganado, especie cultivada ni estado de actividad.',
    'Los edificios seleccionados también pueden ser viviendas, por ejemplo con building=farm. La etiqueta no demuestra un uso productivo.',
    'Solo se consultan place, landuse y building mediante get directo, sin iterar las etiquetas. Las referencias de los nodos extremos de cada vía se comparan solo en memoria para comprobar el cierre. No se guardan ni se publican identificadores ni coordenadas.',
    'OpenStreetMap está incompleto y puede tener etiquetas erróneas, duplicadas, desactualizadas o ausentes. Las cifras describen el archivo con el SHA256 indicado y no la realidad agrícola del país.',
    'No se consultan fuentes externas, cifras oficiales, registros cafeteros, ganaderos o catastrales ni listas de empresas. No se mezclan bases con otras licencias y no se redistribuye una base de elementos: solo se publican agregados admisibles bajo ODbL 1.0.',
    'La salida no registra fecha de ejecución ni fecha de extracción manual. La única fecha es la de replicación de la cabecera del PBF. Con el mismo PBF y la misma versión de pyosmium el JSON es idéntico.',
    'Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente resultados agregados admisibles bajo esa licencia.',
]


def metodo():
    return {
        'seleccion': {
            'lugar_finca': 'place=farm',
            'patio_finca': 'landuse=farmyard',
            'cultivo': 'landuse=farmland',
            'huerto': 'landuse=orchard',
            'edificio_agricola': 'building en {' + ', '.join(nucleo.VALORES_EDIFICIO_AGRICOLA) + '}',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS_LEIDAS),
        'valores_edificio_agricola': list(nucleo.VALORES_EDIFICIO_AGRICOLA),
        'acceso_etiquetas': 'get directo sobre las claves fijas place, landuse y building; sin iterar, listar ni copiar el resto de etiquetas del elemento',
        'privacidad': 'no se consultan las etiquetas name ni ref, direcciones, contactos, operadores ni coordenadas; solo se publican agregados',
        'solapamiento': 'cada elemento se cuenta en todos los conjuntos que cumple; los totales por conjunto no se suman entre sí; los elementos únicos, la distribución, los pares y las combinaciones exactas se informan aparte',
        'geometria': 'para las vías se comprueba en memoria si la lista de nodos cierra (al menos cuatro referencias y primera igual a la última); no se usan coordenadas',
        'reproducibilidad': 'la salida no incluye fecha de ejecución; con el mismo PBF el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF',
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
    generador = generador_fijo(header.get('generator'))
    reader.close()
    validar_fecha(fecha)

    class Lector(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.registros = []

        def _ver(self, o):
            tags = o.tags
            place = tags.get('place')
            landuse = tags.get('landuse')
            building = tags.get('building')
            flags = nucleo.clasificar(place, landuse, building)
            if not flags:
                return
            place_fijo, landuse_fijo, building_fijo = nucleo.valores_fijos(place, landuse, building)
            osm = 'node' if o.is_node() else ('way' if o.is_way() else 'relation')
            registro = {
                'osm': osm,
                'place': place_fijo,
                'landuse': landuse_fijo,
                'building': building_fijo,
            }
            if osm == 'way':
                refs = o.nodes
                registro['way_cerrado'] = len(refs) >= 4 and refs[0].ref == refs[-1].ref
            self.registros.append(registro)

        def node(self, n):
            self._ver(n)

        def way(self, w):
            self._ver(w)

        def relation(self, r):
            self._ver(r)

    lector = Lector()
    lector.apply_file(pbf, locations=False)
    return lector.registros, {
        'fecha_replicacion': fecha,
        'generador': generador,
    }


def construir_informe(registros, pbf, entrada):
    agregado = nucleo.agregar(registros)
    return {
        'esquema': nucleo.ESQUEMA,
        'titulo': TITULO,
        'fuente': dict(FUENTE),
        'entrada': {
            'archivo': os.path.basename(pbf),
            'bytes': os.path.getsize(pbf),
            'sha256': sha256_archivo(pbf),
            'fecha_replicacion': validar_fecha(entrada['fecha_replicacion']),
            'generador': generador_fijo(entrada.get('generador')),
            'lectura': 'local, solo lectura',
        },
        'metodo': metodo(),
        'conteos': agregado,
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Agregado nacional de predios agrícolas desde un PBF local de OpenStreetMap')
    parser.add_argument('--pbf', default=None, help='Ruta local del PBF de Colombia, solo lectura')
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO, help='Ruta del informe JSON agregado')
    parser.add_argument('--metodo', action='store_true', help='Imprimir solo método, fuente y reglas, sin leer el PBF')
    cfg = parser.parse_args()

    if cfg.metodo:
        print(json.dumps({'esquema': nucleo.ESQUEMA, 'fuente': FUENTE, 'metodo': metodo()},
                         ensure_ascii=False, indent=2))
        return

    if not cfg.pbf:
        parser.error('Falta --pbf con la ruta local del extracto co.osm.pbf')
    if not os.path.isfile(cfg.pbf):
        raise SystemExit('No existe el archivo PBF indicado.')
    registros, entrada = leer_osm(cfg.pbf)
    informe = construir_informe(registros, cfg.pbf, entrada)
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        json.dump(informe, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(json.dumps({
        'informe': os.path.basename(cfg.salida),
        'bytes': os.path.getsize(cfg.salida),
        'elementos_unicos': informe['conteos']['elementos_unicos'],
        'totales': {nombre: informe['conteos']['conjuntos'][nombre]['total'] for nombre in nucleo.CONJUNTOS},
        'sha256_pbf': informe['entrada']['sha256'],
        'fecha_replicacion': informe['entrada']['fecha_replicacion'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
