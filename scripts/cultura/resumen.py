#!/usr/bin/env python3
"""Genera el resumen legible en Markdown a partir de scripts/cultura/informe.json.

Uso (desde la raíz del repositorio):
  python scripts/cultura/resumen.py
  python scripts/cultura/resumen.py --informe scripts/cultura/informe.json --salida scripts/cultura/INFORME.md

Solo usa la biblioteca estándar. Falla si el texto resultante contiene dos
puntos seguidos o una raya larga, para no publicar descuidos de formato.
"""
import argparse
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
INFORME = os.path.join(RAIZ, 'scripts', 'cultura', 'informe.json')
SALIDA = os.path.join(RAIZ, 'scripts', 'cultura', 'INFORME.md')
TIPOS = ['Biblioteca', 'Casa de Cultura', 'Sala de Cine', 'Espacio para las Artes Escénicas']


def pct(x):
    return '%.1f' % (100 * x)


def si_no(valor):
    return 'sí' if valor else 'no'


def lista_nombres(nombres):
    return ', '.join(nombres) if nombres else 'ninguno'


def plural(n, singular, plural_):
    return '%d %s' % (n, singular if n == 1 else plural_)


def construir(r):
    mc = r['mincultura']
    osm = r['osm']
    comp = r['comparacion']
    m = r['muestra']
    fmin = r['fuentes']['mincultura']
    fosm = r['fuentes']['osm']
    ent = r['entradas']
    sedes = r['metodo']['sedes']
    enlinea = ent['mincultura']['modo'] == 'enlinea'
    lineas = []
    add = lineas.append
    add('# Espacios culturales: MinCultura frente a OpenStreetMap')
    add('')
    add('Informe agregado, generado con `scripts/cultura/informe.py` y `scripts/cultura/resumen.py`. Fecha de consulta de MinCultura: %s (hora de Colombia); informe ejecutado el %s %s.' % (
        r['fecha_consulta'], r['fecha_ejecucion'],
        'en línea' if enlinea else 'sin red, con la caché temporal de esa consulta'))
    add('')
    add('## Fuentes y licencias')
    add('')
    fecha_det = fmin.get('licencia_fecha_determinacion', fmin['fecha_consulta'])
    add('| Fuente | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |')
    add('|---|---|---|---|---|---|')
    add('| %s | %s | %s | consulta %s; datos actualizados %s; licencia determinada manualmente el %s | %s (%s) | %s |' % (
        fmin['titulo'], fmin['url'], fmin['autor'], fmin['fecha_consulta'],
        fmin['fecha_actualizacion_datos'], fecha_det, fmin['licencia'], fmin['licencia_id'], fmin['atribucion']))
    add('| OpenStreetMap, extracto local %s | %s | %s | replicación %s; licencia comprobada %s | %s | %s |' % (
        ent['pbf']['archivo'], fosm['url'], fosm['autor'], fosm['fecha'],
        'en vivo el %s' % fosm['licencia_fecha_verificacion'] if fosm['licencia_verificacion'] == 'en vivo'
        else 'desde la caché el %s' % fosm['licencia_fecha_verificacion'],
        fosm['licencia'], fosm['atribucion']))
    add('')
    add('La fuente, la licencia y la atribución de MinCultura son una determinación manual histórica del %s tomada de la lista blanca verificada en el informe o la caché; no se consultó el documento completo de metadatos ni se hace una comprobación actual automática.' % fecha_det)
    add(r['metodo']['licencias']['separacion'])
    add(r['metodo']['licencias']['comparacion'])
    add(r['metodo']['licencias']['metadatos'])
    add('')
    add('## Conteos de MinCultura')
    add('')
    add('Total de los cuatro tipos consultados: %d registros con coordenadas válidas (%d sin coordenadas).' % (mc['total'], mc['sin_coordenadas']))
    add('')
    add('| Tipo | MinCultura | OpenStreetMap |')
    add('|---|---|---|')
    pares = [
        ('Biblioteca', osm['por_tipo']['biblioteca']),
        ('Casa de Cultura', osm['por_tipo']['casa_cultura_por_nombre']),
        ('Sala de Cine', osm['por_tipo']['cine']),
        ('Espacio para las Artes Escénicas', osm['por_tipo']['teatro']),
    ]
    for tipo, valor_osm in pares:
        add('| %s | %d | %d |' % (tipo, mc['por_tipo'][tipo], valor_osm))
    add('')
    add('OpenStreetMap se cuenta por elemento y por categoría: `amenity=library`, `theatre`, `cinema`, `arts_centre` y Casa de Cultura por nombre (cualquier elemento). Un mismo elemento puede aparecer en dos categorías, por eso las sumas por categoría no equivalen al total de elementos únicos. Centro cultural (`arts_centre`) suma %d elementos.' % osm['por_tipo']['centro_cultural'])
    add('')
    ref = comp['referencia_bibliotecas_pnleob']
    if ref['coincide']:
        add('La cifra de bibliotecas de MinCultura coincide con las %d bibliotecas públicas del Plan Nacional de Lectura 2026-2031. %s' % (ref['bibliotecas_publicas'], ref['nota']))
    else:
        add('La cifra de bibliotecas de MinCultura (%d) no coincide con las %d bibliotecas públicas del Plan Nacional de Lectura 2026-2031.' % (mc['por_tipo']['Biblioteca'], ref['bibliotecas_publicas']))
    add('El conteo de Salas de Cine tiene un problema de nombres: %d de %d registros se llaman genéricamente `Sala de Cine`, lo que impide comparar por nombre.' % (mc['salas_de_cine_con_nombre_generico'], mc['por_tipo']['Sala de Cine']))
    add('')
    add('## Puntos repetidos y posibles centros municipales')
    add('')
    d = mc['duplicados']
    add('- Igualdad exacta de coordenadas: %s y %s (el resto tiene ruido de precisión float32).' % (plural(d['grupos_exactos'], 'grupo', 'grupos'), plural(d['filas_exactas'], 'fila', 'filas')))
    add('- Tolerancia de 25 m: %d grupos, %d filas, %d filas en exceso.' % (d['grupos_25m'], d['filas_en_grupos_25m'], d['exceso_25m']))
    add('- Tolerancia de 50 m: %d grupos, %d filas, %d filas en exceso; diámetro mediano %.1f m y tamaño máximo %d.' % (d['grupos_50m'], d['filas_en_grupos_50m'], d['exceso_50m'], d['diametro_mediano_m'], d['tamano_maximo_50m']))
    add('- Tolerancia de 100 m: %d grupos, %d filas, %d filas en exceso.' % (d['grupos_100m'], d['filas_en_grupos_100m'], d['exceso_100m']))
    add('- Mezcla más frecuente a 50 m: %s en %d grupos.' % (d['mezclas_50m'][0]['tipos'], d['mezclas_50m'][0]['grupos']))
    add('')
    cd = comp['duplicados']
    add('De los %d grupos a 50 m, %d grupos (%d filas) están a 250 m o menos de la sede municipal deducida de OpenStreetMap. Sede emparejada en %d de %d municipios: %d por nombre exacto, %d aproximados por contención de palabras y %d ambiguos; %d sin sede. Sin la prioridad de nombre exacto, %d sedes serían otras.' % (
        cd['grupos_50m'], cd['cerca_sede_250m']['grupos'], cd['cerca_sede_250m']['filas'],
        sedes['emparejadas'], sedes['municipios'], sedes['exactas'], sedes['aproximadas'], sedes['ambiguas'],
        sedes['sin_sede'], sedes['cambian_sin_prioridad']))
    add('')
    add('Clasificación conservadora por fila:')
    add('')
    add('| Clase | Filas | Significado |')
    add('|---|---|---|')
    cl = mc['clasificacion']
    add('| sospecha_centro_municipal | %d | punto compartido a 50 m con otro tipo, cerca de la sede municipal, sin coincidencia de nombre y tipo a 150 m ni lugar OSM del mismo tipo a 100 m |' % cl['sospecha_centro_municipal'])
    add('| referencia_osm | %d | nombre compatible y mismo tipo a 150 m o menos en OpenStreetMap |' % cl['referencia_osm'])
    add('| punto_compartido | %d | comparte un punto a 50 m con otro registro, sin cumplir la regla anterior |' % cl['punto_compartido'])
    add('| resto | %d | cerca del mismo tipo (150 m), lejos (hasta 500 m) o sin referencia OSM cercana |' % cl['resto'])
    add('')
    add('## Comparación de distancias por tipo')
    add('')
    add('| Tipo | MC | OSM | Nombre y tipo <=150 m | Mismo tipo <=50 m | <=100 m | <=250 m | <=500 m | Mediana distancia (m) |')
    add('|---|---|---|---|---|---|---|---|---|')
    for tipo in TIPOS:
        c = comp['por_tipo'][tipo]
        add('| %s | %d | %d | %d | %d | %d | %d | %d | %.1f |' % (
            tipo, c['mincultura'], c['osm'], c['coincidencia_nombre_150m'],
            c['mismo_tipo_50m'], c['mismo_tipo_100m'], c['mismo_tipo_250m'],
            c['mismo_tipo_500m'], c['mediana_distancia_m']))
    add('')
    add('La ausencia de un lugar en OpenStreetMap no demuestra que no exista, y la distancia grande puede deberse a coordenadas de MinCultura en el centro del municipio o a la falta de cobertura OSM. Elementos de OpenStreetMap a 100 m o menos de un registro de MinCultura: %s.' % ', '.join(
        '%s %d de %d' % (tipo.lower(), comp['por_tipo'][tipo]['osm_con_mincultura_100m'], comp['por_tipo'][tipo]['osm']) for tipo in TIPOS))
    add('')
    add('## Conteos por departamento (MinCultura)')
    add('')
    add('| Departamento | Biblioteca | Casa de Cultura | Sala de Cine | Artes escénicas | Total |')
    add('|---|---|---|---|---|---|')
    for depto, v in sorted(mc['por_departamento'].items(), key=lambda x: (-x[1]['total'], x[0])):
        add('| %s | %d | %d | %d | %d | %d |' % (
            depto, v['Biblioteca'], v['Casa de Cultura'], v['Sala de Cine'],
            v['Espacio para las Artes Escénicas'], v['total']))
    add('')
    add('OpenStreetMap no tiene campo de departamento en el extracto; no se publica un desglose departamental de OSM para no inventar la asignación.')
    add('')
    add('## Muestra de 100 lugares y márgenes de error')
    add('')
    add('Muestra aleatoria simple sin reemplazo de los %d registros de MinCultura, semilla %d. Composición: %s.' % (
        m['poblacion'], m['semilla'],
        ', '.join('%s %d' % (k, v) for k, v in sorted(m['por_tipo'].items()))))
    add('')
    add('| Estado en la comparación | k | p | IC 95 % Wilson | Margen (pp) | Margen con población finita (pp) |')
    add('|---|---|---|---|---|---|')
    for estado, v in m['errores'].items():
        add('| %s | %d | %s | [%.3f, %.3f] | %.1f | %.1f |' % (
            estado, v['k'], pct(v['p']), v['ic95'][0], v['ic95'][1],
            v['margen_pp'], v['margen_fpc_pp']))
    add('')
    des = m['desplazamiento_m']
    add('Distancias de la muestra al mismo tipo en OSM (m): p25 %.1f, mediana %.1f, p75 %.1f, p90 %.1f. El porcentaje de `sin_referencia` (%.0f %%) refleja a la vez la cobertura desigual de OSM y las coordenadas de municipio de MinCultura; no es solo un error de MinCultura.' % (
        des['p25'], des['mediana'], des['p75'], des['p90'],
        100 * m['errores']['sin_referencia']['p']))
    add('')
    add('## Lugares prioritarios')
    add('')
    add('El nombre se busca en todas las categorías y tipos, pero la distancia entre fuentes y el estado usan solo los registros del mismo tipo en las dos fuentes: un parque o un edificio con el mismo nombre no cuentan como biblioteca, teatro o cine.')
    add('')
    add('| Lugar | MinCultura (mismo tipo) | MinCultura (otro tipo) | OpenStreetMap (mismo tipo) | OpenStreetMap (otro tipo) | Distancia entre fuentes (m) | Estado |')
    add('|---|---|---|---|---|---|---|')
    for p in comp['prioritarios']:
        add('| %s | %s | %s | %s | %s | %s | %s |' % (
            p['nombre'], si_no(p['en_mincultura_mismo_tipo']), si_no(p['en_mincultura_otro_tipo']),
            si_no(p['en_osm_mismo_tipo']), si_no(p['en_osm_otro_tipo']),
            'sin dato' if p['distancia_m'] is None else '%.1f' % p['distancia_m'],
            p['estado']))
    add('')
    pri = comp['prioritarios']
    ambos = [p['nombre'] for p in pri if p['estado'] == 'en_mincultura_y_openstreetmap']
    solo_osm = [p['nombre'] for p in pri if p['estado'] == 'solo_en_openstreetmap']
    solo_mc = [p['nombre'] for p in pri if p['estado'] == 'solo_en_mincultura']
    ninguno = [p['nombre'] for p in pri if p['estado'] == 'sin_registro_en_las_dos_fuentes']
    add('Hallazgo: con el nombre y el tipo buscados, %d aparecen en las dos fuentes: %s; %d solo en OpenStreetMap: %s; %d solo en MinCultura: %s; %d en ninguna: %s. Para modelar hay que revisar además el estado físico y los cierres, que no se deducen de estos datos.' % (
        len(ambos), lista_nombres(ambos), len(solo_osm), lista_nombres(solo_osm),
        len(solo_mc), lista_nombres(solo_mc), len(ninguno), lista_nombres(ninguno)))
    add('')
    add('## Limitaciones')
    add('')
    for x in r['limitaciones']:
        add('- %s' % x)
    add('')
    add('## Reproducir')
    add('')
    add('Desde la raíz del repositorio. Dependencias: Python 3.9 o superior; pyosmium %s (`pip install osmium`) para leer el PBF, porque el resto es biblioteca estándar; Node 24 solo para la prueba. La caché temporal queda fuera del repositorio, por defecto en `$TMPDIR/cultura-186/cache`, y contiene solo las columnas seleccionadas y las licencias, nunca contactos.' % (
        r['entorno']['osmium'] or 'sin versión registrada'))
    add('')
    add('```sh')
    add('# En línea: consulta las filas de MinCultura con selección explícita, guarda la caché y lee el PBF local (unos tres minutos). La licencia de MinCultura es una determinación manual histórica.')
    add('python3 scripts/cultura/informe.py --pbf ruta/a/co.osm.pbf --salida scripts/cultura/informe.json')
    add('python3 scripts/cultura/resumen.py --informe scripts/cultura/informe.json --salida scripts/cultura/INFORME.md')
    add('node --test test/cultura.test.mjs')
    add('')
    add('# Solo las entradas: consulta las filas de MinCultura, guarda la caché e imprime los SHA256.')
    add('python3 scripts/cultura/informe.py --solo-entradas')
    add('')
    add('# Sin red: reutiliza la caché de la consulta del %s y comprueba su SHA256 antes de analizar.' % ent['mincultura']['fecha_consulta'])
    add('python3 scripts/cultura/informe.py --offline --pbf ruta/a/co.osm.pbf --salida scripts/cultura/informe.json')
    add('python3 scripts/cultura/resumen.py')
    add('```')
    add('')
    add('### Entradas de esta ejecución')
    add('')
    add('| Entrada | Valor |')
    add('|---|---|')
    add('| Columnas seleccionadas de MinCultura | %s |' % ', '.join(ent['mincultura']['campos']))
    add('| Filas consultadas | %d |' % ent['mincultura']['filas'])
    add('| SHA256 de las columnas seleccionadas | `%s` |' % ent['mincultura']['sha256_columnas_seleccionadas'])
    add('| Fecha de consulta (hora de Colombia) | %s |' % ent['mincultura']['fecha_consulta'])
    add('| Archivo PBF | %s, %d bytes, replicación %s |' % (ent['pbf']['archivo'], ent['pbf']['bytes'], ent['pbf']['timestamp_osmosis']))
    add('| SHA256 del PBF | `%s` |' % ent['pbf']['sha256'])
    add('| Modo | %s |' % ('en línea' if enlinea else 'sin red, desde la caché'))
    add('| Fecha de ejecución | %s |' % r['fecha_ejecucion'])
    add('')
    add('El script valida la licencia CC BY-SA 4.0 y la atribución institucional en la lista blanca histórica de MinCultura, con fecha de determinación manual, y comprueba ODbL en la página de derechos de OpenStreetMap antes de escribir; en modo offline usa la comprobación guardada con su fecha. %s En otra ejecución, compare los dos SHA256: si coinciden, las entradas fueron las mismas; en modo offline el script rechaza una caché cuyo SHA256 no corresponda a sus filas. Los temporales no se guardan en el repositorio y la comparación se hace en memoria.' % r['metodo']['reproducibilidad']['columnas_seleccionadas'])
    return lineas


def main():
    parser = argparse.ArgumentParser(description='Resumen Markdown del informe cultural')
    parser.add_argument('--informe', default=INFORME, help='Ruta del informe JSON agregado')
    parser.add_argument('--salida', default=SALIDA, help='Ruta del resumen Markdown')
    args = parser.parse_args()
    with open(args.informe, encoding='utf-8') as f:
        r = json.load(f)
    texto = '\n'.join(construir(r)) + '\n'
    if '..' in texto:
        raise SystemExit('El resumen contiene dos puntos seguidos; corrija la frase antes de publicarlo')
    if '\u2014' in texto:
        raise SystemExit('El resumen contiene una raya larga; no se permite')
    with open(args.salida, 'w', encoding='utf-8') as f:
        f.write(texto)
    print('Resumen escrito: %s (%d bytes)' % (os.path.basename(args.salida), len(texto.encode('utf-8'))))


if __name__ == '__main__':
    main()
