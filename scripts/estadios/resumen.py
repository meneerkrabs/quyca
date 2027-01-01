#!/usr/bin/env python3
"""Genera el informe legible INFORME.md a partir de informe.json.

No lee el PBF ni la red. Solo biblioteca estándar.
Uso: python scripts/estadios/resumen.py [--informe RUTA] [--salida RUTA]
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


def validar(informe):
    if informe.get('esquema') != 1:
        raise SystemExit('Esquema de informe no reconocido: %r' % (informe.get('esquema'),))
    fuente = informe.get('fuente') or {}
    if fuente.get('licencia') != 'ODbL 1.0':
        raise SystemExit('La licencia de la fuente no es ODbL 1.0')
    if 'OpenStreetMap contributors' not in (fuente.get('atribucion') or ''):
        raise SystemExit('Falta la atribución de OpenStreetMap')
    entrada = informe.get('entrada') or {}
    if not SHA256.match(entrada.get('sha256') or ''):
        raise SystemExit('El SHA256 del PBF no tiene formato válido')
    if not entrada.get('fecha_replicacion'):
        raise SystemExit('Falta la fecha de replicación del PBF')
    conteos = informe.get('conteos') or {}
    for nombre in ('estadios', 'canchas'):
        c = conteos.get(nombre) or {}
        if sum((c.get('por_elemento') or {}).values()) != c.get('total'):
            raise SystemExit('Los subtotales por elemento de %s no suman el total' % nombre)
        if sum((c.get('por_deporte') or {}).values()) != c.get('total'):
            raise SystemExit('Los subtotales por deporte de %s no suman el total' % nombre)
    cap = informe.get('capacidad') or {}
    if cap.get('valida', 0) + cap.get('ausente', 0) + cap.get('invalida', 0) != conteos['estadios']['total']:
        raise SystemExit('Los subtotales de capacidad no suman el total de estadios')
    return True


def tabla_conteos(conteos):
    lineas = [
        '| Elemento | Total | Node | Way | Relation | Fútbol | Desconocido | Otros | Fútbol con otros deportes | Sin geometría |',
        '|---|---|---|---|---|---|---|---|---|---|',
    ]
    for clave, nombre in (('estadios', 'Estadios'), ('canchas', 'Canchas')):
        c = conteos[clave]
        e = c['por_elemento']
        d = c['por_deporte']
        lineas.append('| %s | %d | %d | %d | %d | %d | %d | %d | %d | %d |' % (
            nombre, c['total'], e['node'], e['way'], e['relation'],
            d['futbol'], d['desconocido'], d['otros'],
            c['futbol_con_otros_deportes'], c['sin_geometria']))
    return '\n'.join(lineas)


def construir_md(informe):
    f = informe['fuente']
    e = informe['entrada']
    conteos = informe['conteos']
    cap = informe['capacidad']
    esp = informe['espacial']
    dentro = esp['canchas_dentro_de_estadio']
    cerca = esp['canchas_cerca_de_estadio_nodo']
    dup = esp['posibles_duplicados']

    partes = []
    partes.append('# Estadios y canchas de todos los deportes en Colombia')
    partes.append('')
    partes.append('Conteo agregado a partir del extracto local de OpenStreetMap. No contiene nombres, clubes, contactos ni datos personales de elementos individuales.')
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
    partes.append('Fútbol reúne los tokens sport soccer, football, futbol y fútbol. Desconocido es un elemento sin sport o con sport vacío. Otros es un sport declarado sin ningún token de fútbol (por ejemplo multi, futsal, microfútbol o variantes). Fútbol con otros deportes se cuenta dentro de fútbol y se muestra aparte. Sin geometría indica que el elemento no tiene coordenada o anillo utilizable y queda fuera de los cruces espaciales.')
    partes.append('')
    partes.append('## Capacidad de los estadios')
    partes.append('')
    partes.append('| Estado | Estadios |')
    partes.append('|---|---|')
    partes.append('| Con capacidad válida | %d |' % cap['valida'])
    partes.append('| Sin etiqueta capacity o vacía | %d |' % cap['ausente'])
    partes.append('| Capacidad inválida | %d |' % cap['invalida'])
    partes.append('')
    if cap['valida']:
        partes.append('Entre los valores válidos: mínimo %s, mediana %s, máximo %s. Solo se acepta un entero positivo estricto.' % (
            cap['min'], cap['mediana'], cap['max']))
    else:
        partes.append('Ningún estadio del extracto tiene una etiqueta capacity válida. La ausencia del dato en OpenStreetMap no significa que el estadio no tenga aforo real.')
    partes.append('')
    partes.append('## Relaciones espaciales')
    partes.append('')
    partes.append('### Canchas dentro de un estadio')
    partes.append('')
    partes.append('- Canchas cuyo punto representativo cae dentro del anillo exterior de un estadio con polígono: %d (fútbol %d, desconocido %d, otros %d).' % (
        dentro['total'], dentro['por_deporte']['futbol'], dentro['por_deporte']['desconocido'], dentro['por_deporte']['otros']))
    partes.append('- Estadios con al menos una cancha dentro: %d de %d estadios con polígono.' % (
        dentro['estadios_con_canchas'], dentro['estadios_con_poligono']))
    partes.append('- De esas canchas, %d también forman parte de un posible duplicado de cancha.' % dentro['que_tambien_son_duplicado_de_cancha'])
    partes.append('- Los huecos interiores de un multipolígono no se descuentan, para que la cancha del campo cuente como dentro del estadio. Los estadios representados solo como nodo no tienen polígono y no entran aquí.')
    partes.append('')
    partes.append('### Canchas cerca de un estadio representado como nodo')
    partes.append('')
    partes.append('- Canchas fuera de polígonos de estadio a %d m o menos de un estadio nodo: %d (fútbol %d, desconocido %d, otros %d), entre %d estadios nodo.' % (
        cerca['radio_m'], cerca['total'], cerca['por_deporte']['futbol'], cerca['por_deporte']['desconocido'],
        cerca['por_deporte']['otros'], cerca['estadios_nodo']))
    partes.append('- Es una aproximación por cercanía, no una prueba de que la cancha esté dentro del estadio.')
    partes.append('')
    partes.append('### Posibles duplicados')
    partes.append('')
    partes.append('| Tipo | Grupos | Elementos | Exceso | Pares | Pares por proximidad | Pares por contención | Radio (m) |')
    partes.append('|---|---|---|---|---|---|---|---|')
    for clave, nombre in (('estadios', 'Estadios'), ('canchas', 'Canchas')):
        d = dup[clave]
        partes.append('| %s | %d | %d | %d | %d | %d | %d | %g |' % (
            nombre, d['grupos'], d['elementos'], d['exceso'], d['pares'],
            d['pares_por_proximidad'], d['pares_por_contencion'], d['radio_m']))
    partes.append('')
    partes.append('Un posible duplicado es del mismo tipo de elemento: estadio con estadio o cancha con cancha. Dos elementos del mismo tipo se agrupan si sus puntos representativos quedan dentro del radio indicado o si un punto representativo cae dentro del anillo exterior del otro. Una cancha dentro de un estadio no se cuenta como duplicado porque es otro tipo de elemento. Grupos, elementos y exceso son de posible duplicado, no una confirmación.')
    partes.append('')
    partes.append('## Método')
    partes.append('')
    m = informe['metodo']
    partes.append('- Selección: estadios por leisure=stadium y canchas por leisure=pitch.')
    partes.append('- Etiquetas leídas: %s. En relaciones se lee además type y los miembros para reconstruir la geometría; nunca nombres, clubes, operadores, direcciones, teléfonos, correos, sitios web ni identificadores en la salida.' % ', '.join(m['etiquetas_leidas']))
    partes.append('- Punto representativo: %s.' % m['punto_representativo'])
    clas = m['clasificacion_deporte']
    partes.append('- Clasificación de deporte: tres clases (%s). Fútbol: %s. Desconocido: %s. Otros: %s.' % (
        ', '.join(clas['clases']), clas['futbol'], clas['desconocido'], clas['otros']))
    partes.append('- Capacidad: %s.' % m['capacidad'])
    partes.append('- Duplicados: %s. Radios: estadios %g m, canchas %g m.' % (
        m['duplicados']['regla'], m['duplicados']['radio_estadio_m'], m['duplicados']['radio_cancha_m']))
    partes.append('- Canchas dentro de estadio: %s.' % m['canchas_dentro_de_estadio'])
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
    partes.append('```sh')
    partes.append('# Desde la raíz del repositorio')
    partes.append('python3 scripts/estadios/informe.py --pbf ~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf --salida scripts/estadios/informe.json')
    partes.append('python3 scripts/estadios/resumen.py')
    partes.append('node --test test/estadios.test.mjs')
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
