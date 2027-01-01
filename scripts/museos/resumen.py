#!/usr/bin/env python3
"""Genera el resumen legible en espanol a partir de los JSON agregados.

Uso:
  python3 scripts/museos/resumen.py --salida scripts/museos/INFORME.md
"""
import argparse
import json
import os

DIR = os.path.dirname(os.path.abspath(__file__))


def leer(nombre):
    with open(os.path.join(DIR, nombre), encoding='utf-8') as f:
        return json.load(f)


def construir(mc, osm, inf):
    l = []
    l.append('# Museos de Colombia: MinCultura frente a OpenStreetMap')
    l.append('')
    l.append('Informe agregado, generado con `scripts/museos/museos.py` y `scripts/museos/resumen.py`. '
             'Fecha de consulta de MinCultura: %s (hora de Colombia); informe ejecutado el %s.'
             % (inf['fecha_consulta'], inf['fecha_ejecucion']))
    l.append('')
    l.append('## Fuentes y licencias')
    l.append('')
    l.append('| Fuente | URL | Autor institucional | Fecha | Licencia comprobada | Atribucion |')
    l.append('|---|---|---|---|---|---|')
    fmc = inf['fuentes']['mincultura']
    fosm = inf['fuentes']['osm']
    l.append('| Espacios de las Artes, las Culturas y los Saberes | %s | %s | consulta %s; datos actualizados %s | %s (%s), comprobada el %s | %s |' % (
        fmc['url'], fmc['autor_institucional'], fmc['fecha_consulta'], fmc['fecha_actualizacion_datos'],
        fmc['licencia'], fmc['licencia_id'], fmc['licencia_comprobada_fecha'], fmc['atribucion']))
    l.append('| OpenStreetMap, extracto local %s | %s | %s | PBF %s | %s, comprobada el %s | %s |' % (
        fosm['archivo'], fosm['url'], fosm['autor'], fosm['fecha'], fosm['licencia'], fosm['licencia_comprobada_fecha'], fosm['atribucion']))
    l.append('')
    l.append('Las dos fuentes se procesan por separado y se publican en archivos distintos por licencia. '
             'No se publica una base fusionada ni se redistribuyen registros de OpenStreetMap junto con MinCultura. '
             'La comparacion se hace solo en memoria y solo con conteos agregados.')
    l.append('')
    red = inf['metodo']['red']
    l.append('No se consulta el documento de metadatos de datos.gov.co, porque un catalogo puede traer contactos, correos y propietarios. '
             'Fuente, licencia y atribucion institucional de MinCultura vienen de la ficha historica del %s conservada en el agregado existente, '
             'y la licencia se valida en cada ejecucion sin abrir conexiones (%s; %s).'
             % (fmc['licencia_comprobada_fecha'], red['mincultura'], red['osm']))
    l.append('')
    l.append('## MinCultura: conteos agregados')
    l.append('')
    m = inf['mincultura']
    l.append('Categoria consultada en el servidor: `%s`. Total de registros: %d en %d filas de departamento y municipio. '
             'Hay %d valores de departamento, de los cuales %d son departamentos con nombre y %d registro queda en "Por regionalizar".'
             % (m['categoria'], m['total'], m['filas'], m['departamentos'], m['departamentos_con_registro'], m['sin_regionalizar']))
    l.append('')
    l.append('La consulta usa `$select=departamento,municipio,tipo_lugar,count(*) as museos`, '
             '`$where=tipo_lugar=\'Museo / Entidad Museal\'` y `$group=departamento,municipio,tipo_lugar`. '
             'No se descargan coordenadas, nombres, descripciones, direcciones, DIVIPOLA ni filas de sitios arqueologicos. '
             'El archivo original incluye otras categorias, entre ellas sitios arqueologicos, que quedan fuera mediante filtro en el servidor.')
    l.append('')
    l.append('| Departamento | Museos |')
    l.append('|---|---|')
    for d in m['por_departamento']:
        l.append('| %s | %d |' % (d['departamento'], d['museos']))
    l.append('')
    l.append('Los conteos por municipio estan en `scripts/museos/mincultura-museos.json` con la misma seleccion de campos.')
    l.append('')
    l.append('## OpenStreetMap: conteos y faltantes')
    l.append('')
    o = inf['osm']
    l.append('Elementos con `tourism=museum` o `amenity=museum` en el PBF local del %s: %d. '
             'Por tipo: %d nodos, %d vias y %d relaciones. Por etiqueta: %d con `tourism=museum` y %d con `amenity=museum`.'
             % (fosm['fecha'], o['total_elementos'], o['por_tipo_elemento']['nodo'], o['por_tipo_elemento']['via'],
                o['por_tipo_elemento']['relacion'], o['por_etiqueta']['tourism=museum'], o['por_etiqueta']['amenity=museum']))
    l.append('')
    l.append('| Falta | Elementos | Presente |')
    l.append('|---|---|---|')
    f = o['faltantes']
    l.append('| Sin nombre | %d | %d |' % (f['sin_nombre'], f['con_nombre']))
    l.append('| Sin tipo de museo (`museum`) | %d | %d |' % (f['sin_tipo_museo'], f['con_tipo_museo']))
    l.append('| Sin direccion (`addr:street` o `addr:city`) | %d | %d |' % (f['sin_direccion'], o['total_elementos'] - f['sin_direccion']))
    l.append('| Sin sitio web (`website` o `contact:website`) | %d | %d |' % (f['sin_sitio_web'], o['total_elementos'] - f['sin_sitio_web']))
    l.append('| Sin etiqueta de horario (`opening_hours`) | %d | %d |' % (f['sin_etiqueta_horario'], f['con_etiqueta_horario']))
    l.append('| Sin accesibilidad (`wheelchair`) | %d | %d |' % (f['sin_accesibilidad'], o['total_elementos'] - f['sin_accesibilidad']))
    l.append('| Sin identificador externo (`wikidata` o `wikipedia`) | %d | %d |' % (f['sin_identificador_externo'], o['total_elementos'] - f['sin_identificador_externo']))
    l.append('| Sin operador (`operator`) | %d | %d |' % (f['sin_operador'], o['total_elementos'] - f['sin_operador']))
    l.append('| Sin tarifa (`fee`) | %d | %d |' % (f['sin_tarifa'], o['total_elementos'] - f['sin_tarifa']))
    l.append('| Sin departamento (`addr:state`) | %d | %d |' % (f['sin_addr_state'], f['con_addr_state']))
    l.append('')
    l.append('La etiqueta `opening_hours` se cuenta solo por presencia, sin interpretar su valor y sin derivar apertura. '
             'No se resuelven geometrias de vias ni relaciones: solo se comprueba ubicacion de nodos (nodos sin ubicacion: %d).'
             % o['geometria']['nodos_sin_ubicacion'])
    l.append('')
    p = o['privacidad']
    l.append('Privacidad: no se leen nombres ni valores de etiquetas; solo el valor de `%s` para seleccionar elementos y la presencia '
             'de las demas claves vigiladas. Por eso no se miden duplicados por nombre ni se agrupan valores en memoria: un mismo museo '
             'puede estar mapeado mas de una vez y ese solape no se cuantifica. El conteo es por elemento (nodo, via o relacion).'
             % ('` y `'.join(p['valores_leidos_para_seleccion'])))
    l.append('')
    l.append('## Comparacion nacional')
    l.append('')
    c = inf['comparacion']
    l.append('MinCultura: %d registros. OpenStreetMap local: %d elementos. Diferencia: %d. Razon: %.2f.'
             % (c['mincultura_total'], c['osm_total'], c['diferencia'], c['razon']))
    l.append('')
    l.append('Estas cifras no son comparables: MinCultura cuenta registros o entidades museales y OpenStreetMap cuenta elementos del mapa, '
             'con fechas y criterios distintos. El issue 171 cita un conteo de Overpass de %d museos el %s; '
             'el PBF local es del %s y da %d elementos, diferencia que puede deberse a fecha, metodo y duplicados.'
             % (o['referencia_overpass']['museos'], o['referencia_overpass']['fecha'], fosm['fecha'], o['total_elementos']))
    l.append('')
    l.append('Solo %d de %d elementos OSM tiene `addr:state`, asi que no se publica comparacion por departamento ni por municipio. '
             'Tampoco se usan nombres ni coordenadas de MinCultura para emparejar.' % (f['con_addr_state'], o['total_elementos']))
    l.append('')
    l.append('## Limitaciones')
    l.append('')
    for x in inf['limitaciones']:
        l.append('- ' + x)
    l.append('')
    l.append('## Reproducir')
    l.append('')
    l.append('Sin red, desde los agregados existentes y el PBF local:')
    l.append('')
    l.append('```sh')
    l.append('python3 scripts/museos/museos.py --solo-osm --pbf co.osm.pbf --salida scripts/museos/osm-museos.json')
    l.append('python3 scripts/museos/museos.py --usar-mincultura scripts/museos/mincultura-museos.json --usar-osm scripts/museos/osm-museos.json --salida scripts/museos/informe.json')
    l.append('python3 scripts/museos/resumen.py --salida scripts/museos/INFORME.md')
    l.append('node --test test/museos.test.mjs')
    l.append('```')
    l.append('')
    l.append('El agregado de MinCultura se obtuvo una sola vez el %s con la consulta agregada de arriba (`--solo-mincultura` es la unica '
             'consulta en linea y nunca pide metadatos); las regeneraciones siguientes reutilizan ese archivo en el modo estandar, '
             'que no abre conexiones y comprueba la presencia de claves sin iterar la lista de etiquetas. '
             'Dependencias: Python 3.9 o superior y pyosmium (`pip install osmium`) solo para leer el PBF. '
             'Las pruebas no exigen PBF ni red: validan los agregados y usan un ejemplo sintetico si pyosmium esta disponible.'
             % inf['entradas']['mincultura']['fecha_consulta'])
    l.append('')
    l.append('Entradas reproducibles:')
    l.append('')
    l.append('- Fecha de consulta de MinCultura: %s.' % inf['entradas']['mincultura']['fecha_consulta'])
    l.append('- Campos de MinCultura: `%s` con `%s`.' % (','.join(inf['entradas']['mincultura']['campos']), inf['entradas']['mincultura']['agregado']))
    l.append('- SHA256 de las filas agregadas de MinCultura: `%s`.' % inf['entradas']['mincultura']['sha256_filas'])
    l.append('- PBF local `%s`, %d bytes, fecha %s, SHA256 `%s`.' % (
        inf['entradas']['pbf']['archivo'], inf['entradas']['pbf']['bytes'],
        inf['entradas']['pbf']['timestamp_osmosis'], inf['entradas']['pbf']['sha256']))
    l.append('')
    return '\n'.join(l)


def main():
    ap = argparse.ArgumentParser(description='Resumen legible de museos')
    ap.add_argument('--salida', default=os.path.join(DIR, 'INFORME.md'))
    args = ap.parse_args()
    mc = leer('mincultura-museos.json')
    osm = leer('osm-museos.json')
    inf = leer('informe.json')
    texto = construir(mc, osm, inf)
    tmp = args.salida + '.tmp'
    os.makedirs(os.path.dirname(os.path.abspath(args.salida)), exist_ok=True)
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(texto)
    os.replace(tmp, args.salida)
    print(args.salida)


if __name__ == '__main__':
    main()
