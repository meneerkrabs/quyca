#!/usr/bin/env python3
"""Genera el informe legible INFORME.md a partir de informe.json.

No lee el PBF ni la red. Solo biblioteca estándar.
Uso: python scripts/cimas/resumen.py [--informe RUTA] [--salida RUTA]
"""
import argparse
import json
import os
import re
import sys

DIR = os.path.dirname(os.path.abspath(__file__))
INFORME_POR_DEFECTO = os.path.join(DIR, 'informe.json')
SALIDA_POR_DEFECTO = os.path.join(DIR, 'INFORME.md')
SHA256 = re.compile(r'^[0-9a-f]{64}$')
CONJUNTOS = (
    ('cimas', 'Cimas'),
    ('volcanes', 'Volcanes'),
    ('glaciares', 'Glaciares'),
    ('pasos', 'Pasos'),
    ('miradores', 'Miradores'),
)


def validar(informe):
    if informe.get('esquema') != 1:
        raise SystemExit('Esquema de informe no reconocido: %r' % (informe.get('esquema'),))
    fuente = informe.get('fuente') or {}
    if fuente.get('licencia') != 'ODbL 1.0':
        raise SystemExit('La licencia de la fuente no es ODbL 1.0')
    if 'OpenStreetMap contributors' not in (fuente.get('atribucion') or ''):
        raise SystemExit('Falta la atribución de OpenStreetMap')
    if 'geofabrik' not in (fuente.get('url') or '').lower():
        raise SystemExit('La URL de la fuente no es de Geofabrik')
    entrada = informe.get('entrada') or {}
    if not SHA256.match(entrada.get('sha256') or ''):
        raise SystemExit('El SHA256 del PBF no tiene formato válido')
    if not entrada.get('fecha_replicacion'):
        raise SystemExit('Falta la fecha de replicación del PBF')
    conteos = informe.get('conteos') or {}
    for clave, nombre in CONJUNTOS:
        c = conteos.get(clave) or {}
        total = c.get('total')
        if sum((c.get('por_elemento') or {}).values()) != total:
            raise SystemExit('Los subtotales por elemento de %s no suman el total' % clave)
        if c.get('con_nombre', 0) + c.get('sin_nombre', 0) != total:
            raise SystemExit('Los subtotales de nombre de %s no suman el total' % clave)
        if c.get('ele_valida', 0) + c.get('ele_ausente', 0) + c.get('ele_invalida', 0) != total:
            raise SystemExit('Los subtotales de ele de %s no suman el total' % clave)
        if (c.get('nombre_ele_valida', 0) + c.get('nombre_ele_ausente', 0)
                + c.get('nombre_ele_invalida', 0) != c.get('con_nombre', 0)):
            raise SystemExit('El cruce de nombre y ele de %s no suma con nombre' % clave)
    contornos = (conteos.get('glaciares') or {}).get('contornos') or {}
    if sum(contornos.values()) != (conteos.get('glaciares') or {}).get('total'):
        raise SystemExit('Los contornos de glaciar no suman el total de glaciares')
    return True


def tabla_conteos(conteos):
    lineas = [
        '| Conjunto | Total | Node | Way | Relation | Con nombre | Sin nombre | ele válida | ele ausente | ele inválida | Nombre y ele válida |',
        '|---|---|---|---|---|---|---|---|---|---|---|',
    ]
    for clave, nombre in CONJUNTOS:
        c = conteos[clave]
        e = c['por_elemento']
        lineas.append('| %s | %d | %d | %d | %d | %d | %d | %d | %d | %d | %d |' % (
            nombre, c['total'], e['node'], e['way'], e['relation'],
            c['con_nombre'], c['sin_nombre'], c['ele_valida'], c['ele_ausente'],
            c['ele_invalida'], c['nombre_ele_valida']))
    return '\n'.join(lineas)


def tabla_contornos(contornos):
    lineas = [
        '| Forma | Contornos |',
        '|---|---|',
        '| Way cerrado | %d |' % contornos['way_cerrado'],
        '| Way abierto | %d |' % contornos['way_abierto'],
        '| Relación multipolígono | %d |' % contornos['relacion_multipoligono'],
        '| Otra relación | %d |' % contornos['relacion_otro'],
        '| Node | %d |' % contornos['node'],
    ]
    return '\n'.join(lineas)


def construir_md(informe):
    f = informe['fuente']
    e = informe['entrada']
    conteos = informe['conteos']
    glaciares = conteos['glaciares']

    partes = []
    partes.append('# Cimas, volcanes, glaciares, pasos y miradores de Colombia')
    partes.append('')
    partes.append('Conteo agregado a partir del extracto local de OpenStreetMap. No contiene nombres, identificadores, coordenadas, contactos ni datos personales de elementos individuales. Tampoco emite juicios de acceso ni afirma nada sobre el hielo actual.')
    partes.append('')
    partes.append('## Fuentes y licencias')
    partes.append('')
    partes.append('| Fuente | URL | Autor institucional | Fecha | Licencia | Atribución |')
    partes.append('|---|---|---|---|---|---|')
    partes.append('| %s | %s | %s | replicación %s | %s, verificada en %s | %s |' % (
        f['bron'], f['url'], f['autor'], e['fecha_replicacion'], f['licencia'], f['licencia_url'], f['atribucion']))
    partes.append('')
    partes.append('Los datos de OpenStreetMap se publican solo como agregados. No se redistribuye una base de elementos ni se mezcla con otras licencias.')
    partes.append('')
    partes.append('## Entrada')
    partes.append('')
    partes.append('| Campo | Valor |')
    partes.append('|---|---|')
    partes.append('| Archivo | %s (lectura local, solo lectura; no se copia al repositorio) |' % e['archivo'])
    partes.append('| Bytes | %d |' % e['bytes'])
    partes.append('| SHA256 | `%s` |' % e['sha256'])
    partes.append('| Fecha de replicación en la cabecera del PBF | %s |' % e['fecha_replicacion'])
    partes.append('| Generador del PBF | %s |' % (e.get('generador') or 'sin dato'))
    partes.append('')
    partes.append('## Conteos')
    partes.append('')
    partes.append(tabla_conteos(conteos))
    partes.append('')
    partes.append('Cada fila cuenta elementos de OpenStreetMap sin deduplicar. Un elemento puede aparecer en más de un conjunto si cumple varios selectores; los totales de cada fila son independientes.')
    partes.append('')
    partes.append('## Contornos de glaciar')
    partes.append('')
    partes.append(tabla_contornos(glaciares['contornos']))
    partes.append('')
    partes.append('Los contornos son la geometría mapeada con natural=glacier. Este informe no mide el hielo actual, no confirma que el hielo exista hoy y no calcula área, volumen ni retroceso.')
    partes.append('')
    partes.append('## Método')
    partes.append('')
    m = informe['metodo']
    seleccion = m['seleccion']
    partes.append('- Selección: cimas %s; volcanes %s; glaciares %s; pasos %s; miradores %s.' % (
        seleccion['cimas'], seleccion['volcanes'], seleccion['glaciares'], seleccion['pasos'], seleccion['miradores']))
    partes.append('- Etiquetas leídas: %s. En relaciones de glaciar se lee además type para distinguir multipolígono. Nunca se leen coordenadas, direcciones, teléfonos, correos ni sitios web, y ningún identificador de elemento llega a la salida.' % ', '.join(m['etiquetas_leidas']))
    partes.append('- Nombre: %s.' % m['nombre'])
    partes.append('- Altura: %s.' % m['ele'])
    partes.append('- Contornos: %s.' % m['contornos_glaciar'])
    partes.append('- Privacidad: %s.' % m['privacidad'])
    partes.append('- Reproducibilidad: %s.' % m['reproducibilidad'])
    partes.append('')
    partes.append('## Limitaciones')
    partes.append('')
    for linea in informe['limitaciones']:
        partes.append('- %s' % linea)
    partes.append('')
    partes.append('## Reproducir')
    partes.append('')
    partes.append('Dependencia para leer el PBF: Python 3.9 o superior y pyosmium (`pip install osmium`). La prueba de Node usa solo Python 3 estándar, sin PBF local, sin pyosmium y sin red.')
    partes.append('')
    partes.append('La ruta del PBF no está fijada en el repositorio: se pasa con `--pbf` o con la variable `CIMAS_PBF`, y el informe solo guarda el nombre del archivo, nunca la ruta local. RUTA es la carpeta local con el extracto `co.osm.pbf` descargado de Geofabrik.')
    partes.append('')
    partes.append('```sh')
    partes.append('# Desde la raíz del repositorio')
    partes.append('python3 scripts/cimas/informe.py --pbf RUTA/co.osm.pbf --salida scripts/cimas/informe.json')
    partes.append('# o bien, sin repetir la ruta en cada orden:')
    partes.append('CIMAS_PBF=RUTA/co.osm.pbf python3 scripts/cimas/informe.py --salida scripts/cimas/informe.json')
    partes.append('python3 scripts/cimas/resumen.py')
    partes.append('node --test test/cimas.test.mjs')
    partes.append('```')
    partes.append('')
    partes.append('El informe JSON no incluye fecha de ejecución: al repetirlo sobre el mismo PBF y la misma versión de pyosmium, el resultado es idéntico.')
    return '\n'.join(partes) + '\n'


def main():
    parser = argparse.ArgumentParser(description='Genera INFORME.md desde informe.json')
    parser.add_argument('--informe', default=INFORME_POR_DEFECTO)
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO)
    cfg = parser.parse_args()
    with open(cfg.informe, encoding='utf-8') as f:
        informe = json.load(f)
    validar(informe)
    texto = construir_md(informe)
    if '\u2014' in texto:
        raise SystemExit('El informe contiene una raya larga no permitida')
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        f.write(texto)
    print(json.dumps({'informe': os.path.basename(cfg.salida), 'bytes': os.path.getsize(cfg.salida)}, ensure_ascii=False))


if __name__ == '__main__':
    sys.exit(main())
