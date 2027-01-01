#!/usr/bin/env python3
"""Genera el informe legible INFORME.md a partir de informe.json.

No lee el PBF ni la red. Solo biblioteca estándar.
Uso: python scripts/recintos/resumen.py [--informe RUTA] [--salida RUTA]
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
FECHA = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$')


def validar(informe):
    if informe.get('esquema') != 1:
        raise SystemExit('Esquema de informe no reconocido: %r' % (informe.get('esquema'),))
    fuente = informe.get('fuente') or {}
    if fuente.get('licencia') != 'ODbL 1.0':
        raise SystemExit('La licencia de la fuente no es ODbL 1.0')
    if 'OpenStreetMap contributors' not in (fuente.get('atribucion') or ''):
        raise SystemExit('Falta la atribución de OpenStreetMap')
    if not fuente.get('url') or not fuente.get('autor'):
        raise SystemExit('Faltan URL o autor institucional en la fuente')
    entrada = informe.get('entrada') or {}
    if not SHA256.match(entrada.get('sha256') or ''):
        raise SystemExit('El SHA256 del PBF no tiene formato válido')
    if not FECHA.match(entrada.get('fecha_replicacion') or ''):
        raise SystemExit('Falta o es inválida la fecha de replicación del PBF')

    conteos = informe.get('conteos') or {}
    total = conteos.get('total')
    if not isinstance(total, int) or total <= 0:
        raise SystemExit('El total de candidatos no es válido')
    for nombre in ('por_tipo', 'por_turismo', 'por_clase_subtipo'):
        if sum((conteos.get(nombre) or {}).values()) != total:
            raise SystemExit('Los subtotales de %s no suman el total' % nombre)
    if sum((conteos.get('por_subtipo_zoo') or {}).values()) != (conteos.get('por_turismo') or {}).get('zoo'):
        raise SystemExit('Los subtipos de zoo no suman el total de zoo')
    if sum((conteos.get('por_subtipo_aquarium') or {}).values()) != (conteos.get('por_turismo') or {}).get('aquarium'):
        raise SystemExit('Los subtipos de aquarium no suman el total de aquarium')
    for turismo, bloque in (conteos.get('por_tipo_y_turismo') or {}).items():
        if sum((bloque or {}).values()) != (conteos.get('por_turismo') or {}).get(turismo):
            raise SystemExit('Los subtotales por tipo de %s no suman su turismo' % turismo)

    geo = informe.get('geometria') or {}
    if geo.get('con_poligono', 0) + geo.get('sin_poligono_con_punto', 0) + geo.get('sin_geometria', 0) != total:
        raise SystemExit('Los subtotales de geometría no suman el total')
    if sum((geo.get('area_bandas') or {}).values()) != total:
        raise SystemExit('Las bandas de área no suman el total')
    if (geo.get('area_bandas') or {}).get('sin_poligono') != geo.get('sin_poligono_con_punto', 0) + geo.get('sin_geometria', 0):
        raise SystemExit('Los elementos sin polígono no coinciden con las bandas de área')

    contencion = informe.get('contencion') or {}
    if sum((contencion.get('pares_por_tipo') or {}).values()) != contencion.get('pares_dirigidos'):
        raise SystemExit('Los pares de contención por tipo no suman los pares dirigidos')

    relaciones = informe.get('relaciones') or {}
    if sum((relaciones.get('por_type') or {}).values()) != relaciones.get('candidatas_osm'):
        raise SystemExit('Los tipos de relación no suman las relaciones candidatas')

    papel = informe.get('papel') or {}
    roles = papel.get('roles') or []
    for radio, cuenta in (papel.get('por_radio') or {}).items():
        if sum((cuenta or {}).values()) != total:
            raise SystemExit('Los papeles del radio %s no suman el total' % radio)
        if set((cuenta or {}).keys()) != set(roles):
            raise SystemExit('Los papeles del radio %s no coinciden con la lista de roles' % radio)
    for radio, clases in (papel.get('clases_por_radio') or {}).items():
        if sum((clases or {}).values()) != total:
            raise SystemExit('Las clases de papel del radio %s no suman el total' % radio)

    grupos = informe.get('grupos') or {}
    if not grupos.get('radios_m') or grupos.get('radio_base_m') not in grupos.get('radios_m'):
        raise SystemExit('Faltan los radios de agrupación o el radio base')
    for radio, gr in (grupos.get('por_radio') or {}).items():
        if gr.get('exceso') != gr.get('elementos_en_grupos', 0) - gr.get('grupos', 0):
            raise SystemExit('El exceso de grupos del radio %s no es coherente' % radio)
        if gr.get('sitios_candidatos') != total - gr.get('elementos_en_grupos', 0) + gr.get('grupos', 0):
            raise SystemExit('Los sitios candidatos del radio %s no son coherentes' % radio)
        if sum((gr.get('tamanos') or {}).values()) != gr.get('grupos'):
            raise SystemExit('Los tamaños de grupo del radio %s no suman los grupos' % radio)
    return True


def tabla_fuente(informe):
    f = informe['fuente']
    e = informe['entrada']
    return '\n'.join([
        '| Fuente | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |',
        '|---|---|---|---|---|---|',
        '| %s | %s | %s | replicación %s en la cabecera del PBF | %s, verificada en %s y en la documentación del repositorio | %s |' % (
            f['bron'], f['url'], f['autor'], e['fecha_replicacion'], f['licencia'], f['licencia_url'], f['atribucion']),
    ])


def tabla_conteos(conteos):
    t = conteos['por_tipo']
    tt = conteos['por_tipo_y_turismo']
    lineas = [
        '| Grupo | Total | Node | Way | Relation |',
        '|---|---|---|---|---|',
        '| Candidatos | %d | %d | %d | %d |' % (conteos['total'], t['node'], t['way'], t['relation']),
        '| tourism=zoo | %d | %d | %d | %d |' % (
            conteos['por_turismo']['zoo'], tt['zoo']['node'], tt['zoo']['way'], tt['zoo']['relation']),
        '| tourism=aquarium | %d | %d | %d | %d |' % (
            conteos['por_turismo']['aquarium'], tt['aquarium']['node'], tt['aquarium']['way'], tt['aquarium']['relation']),
    ]
    return '\n'.join(lineas)


def tabla_subtipos(conteos):
    lineas = ['| Clase de subtipo | Candidatos |', '|---|---|']
    for clase in ('recinto', 'parque', 'otro', 'sin_subtipo'):
        lineas.append('| %s | %d |' % (clase, conteos['por_clase_subtipo'][clase]))
    lineas.append('')
    lineas.append('| Subtipo declarado en zoo= | Candidatos zoo |')
    lineas.append('|---|---|')
    for valor, cuenta in sorted(conteos['por_subtipo_zoo'].items()):
        lineas.append('| %s | %d |' % (valor, cuenta))
    lineas.append('')
    lineas.append('| Subtipo declarado en aquarium= | Candidatos aquarium |')
    lineas.append('|---|---|')
    for valor, cuenta in sorted(conteos['por_subtipo_aquarium'].items()):
        lineas.append('| %s | %d |' % (valor, cuenta))
    return '\n'.join(lineas)


def tabla_geometria(geo, total):
    lineas = [
        '| Medida | Valor |',
        '|---|---|',
        '| Candidatos | %d |' % total,
        '| Con polígono | %d |' % geo['con_poligono'],
        '| Sin polígono, con punto representativo | %d |' % geo['sin_poligono_con_punto'],
        '| Sin geometría utilizable | %d |' % geo['sin_geometria'],
        '',
        '| Banda de área | Candidatos |',
        '|---|---|',
    ]
    for banda in ('sin_poligono', 'menos_1000', '1000_a_10000', '10000_a_100000', '100000_o_mas'):
        lineas.append('| %s | %d |' % (banda, geo['area_bandas'][banda]))
    lineas.append('')
    lineas.append('Polígonos con área menor que el umbral (margen de sensibilidad):')
    lineas.append('')
    lineas.append('| Umbral (m2) | Polígonos |')
    lineas.append('|---|---|')
    for umbral, cuenta in sorted(geo['area_sensibilidad_m2'].items(), key=lambda par: int(par[0])):
        lineas.append('| %s | %d |' % (umbral, cuenta))
    return '\n'.join(lineas)


def tabla_grupos(grupos, total):
    radios = grupos['radios_m']
    lineas = [
        '| Radio (m) | Pares | Proximidad | Contención | Relación explícita | Grupos | Elementos en grupos | Exceso | Sitios candidatos |',
        '|---|---|---|---|---|---|---|---|---|',
    ]
    for radio in radios:
        g = grupos['por_radio'][str(radio)]
        lineas.append('| %d | %d | %d | %d | %d | %d | %d | %d | %d |' % (
            radio, g['pares'], g['pares_por_proximidad'], g['pares_por_contencion'],
            g['pares_por_relacion_explicita'], g['grupos'], g['elementos_en_grupos'],
            g['exceso'], g['sitios_candidatos']))
    lineas.append('')
    lineas.append('Tamaño de los grupos con dos o más elementos:')
    lineas.append('')
    lineas.append('| Radio (m) | Tamaños (elementos: grupos) |')
    lineas.append('|---|---|')
    for radio in radios:
        g = grupos['por_radio'][str(radio)]
        tam = ', '.join('%s: %d' % (k, g['tamanos'][k]) for k in sorted(g['tamanos'], key=int)) or 'sin grupos'
        lineas.append('| %d | %s |' % (radio, tam))
    lineas.append('')
    lineas.append('Sitios candidatos = elementos sueltos + grupos. Es una estimación por geometría: %d elementos en %d grupos dejan %d sitios candidatos en el radio base, frente a %d elementos sin agrupar; el rango según los radios publicados va de %d a %d sitios.' % (
        grupos['por_radio'][str(grupos['radio_base_m'])]['elementos_en_grupos'],
        grupos['por_radio'][str(grupos['radio_base_m'])]['grupos'],
        grupos['por_radio'][str(grupos['radio_base_m'])]['sitios_candidatos'],
        total,
        min(grupos['por_radio'][str(r)]['sitios_candidatos'] for r in radios),
        max(grupos['por_radio'][str(r)]['sitios_candidatos'] for r in radios),
    ))
    return '\n'.join(lineas)


def tabla_papel(papel, grupos):
    roles = papel['roles']
    radios = grupos['radios_m']
    lineas = ['| Papel candidato | %s |' % ' | '.join('%d m' % r for r in radios), '|---|%s' % ('---|' * len(radios))]
    for rol in roles:
        lineas.append('| %s | %s |' % (rol, ' | '.join(str(papel['por_radio'][str(r)][rol]) for r in radios)))
    lineas.append('')
    lineas.append('| Clase candidata | %s |' % ' | '.join('%d m' % r for r in radios))
    lineas.append('|---|%s' % ('---|' * len(radios)))
    for clase in ('parque_candidato', 'recinto_candidato', 'indeterminado', 'sin_geometria'):
        lineas.append('| %s | %s |' % (clase, ' | '.join(str(papel['clases_por_radio'][str(r)][clase]) for r in radios)))
    lineas.append('')
    lineas.append('Por turismo en el radio base:')
    lineas.append('')
    lineas.append('| Clase candidata | zoo | aquarium |')
    lineas.append('|---|---|---|')
    por_t = papel['clases_por_turismo_base']
    for clase in ('parque_candidato', 'recinto_candidato', 'indeterminado', 'sin_geometria'):
        lineas.append('| %s | %d | %d |' % (clase, por_t['zoo'][clase], por_t['aquarium'][clase]))
    return '\n'.join(lineas)


def construir_md(informe):
    f = informe['fuente']
    e = informe['entrada']
    c = informe['conteos']
    geo = informe['geometria']
    ct = informe['contencion']
    rel = informe['relaciones']
    grupos = informe['grupos']
    papel = informe['papel']
    m = informe['metodo']

    partes = []
    partes.append('# Recintos y parques con tourism=zoo o tourism=aquarium en Colombia')
    partes.append('')
    partes.append('Análisis agregado a partir del extracto local de OpenStreetMap. No contiene nombres, contactos, especies, horarios, coordenadas individuales ni identificadores de elementos. El objetivo es separar candidatos que parecen parques completos de candidatos que parecen recintos sueltos de un mismo lugar, con márgenes de incertidumbre publicados.')
    partes.append('')
    partes.append('## Fuentes y licencias')
    partes.append('')
    partes.append(tabla_fuente(informe))
    partes.append('')
    partes.append('Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente agregados; no se redistribuye una base de elementos ni se mezcla con otras licencias.')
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
    partes.append(tabla_conteos(c))
    partes.append('')
    partes.append('La suma de zoo y aquarium es %d. El issue cita 77 puntos de zoológico en Overpass del 1 de enero de 2027; el extracto local se informa tal como está, sin ajustar cifras.' % c['total'])
    partes.append('')
    partes.append('### Subtipos explícitos')
    partes.append('')
    partes.append(tabla_subtipos(c))
    partes.append('')
    partes.append('Solo se publican subtipos de la lista admitida, normalizados a minúsculas. Los demás se agrupan como otro sin mostrar el texto libre. La ausencia de subtipo no significa que el objeto sea un parque o un recinto.')
    partes.append('')
    partes.append('## Geometría y área')
    partes.append('')
    partes.append(tabla_geometria(geo, c['total']))
    partes.append('')
    partes.append('El área es una aproximación plana local de los anillos exteriores; los huecos interiores no se restan. Las bandas y los umbrales alternativos son márgenes de sensibilidad, no una separación real entre parque y recinto.')
    partes.append('')
    partes.append('## Contención entre candidatos')
    partes.append('')
    partes.append('| Medida | Valor |')
    partes.append('|---|---|')
    partes.append('| Pares dirigidos de contención | %d |' % ct['pares_dirigidos'])
    partes.append('| Elementos dentro de otro polígono | %d |' % ct['elementos_dentro_de_otro'])
    partes.append('| Elementos que contienen otro candidato | %d |' % ct['elementos_que_contienen'])
    partes.append('| Elementos que contienen y están contenidos a la vez | %d |' % ct['elementos_en_ambos'])
    partes.append('')
    if ct['pares_por_tipo']:
        partes.append('| Tipo de par de contención (contenedor_contenido) | Pares |')
        partes.append('|---|---|')
        for clave, cuenta in sorted(ct['pares_por_tipo'].items()):
            partes.append('| %s | %d |' % (clave, cuenta))
        partes.append('')
    partes.append('La contención se mide con el punto representativo dentro de algún anillo exterior. Los huecos interiores no se descuentan y el borde cuenta como dentro. Un solapamiento parcial sin punto representativo dentro no se detecta.')
    partes.append('')
    partes.append('## Relaciones explícitas')
    partes.append('')
    partes.append('| Medida | Valor |')
    partes.append('|---|---|')
    partes.append('| Candidatos que son relación OSM | %d |' % rel['candidatas_osm'])
    partes.append('| Relaciones que tienen candidatos como miembros | %d |' % rel['relaciones_con_miembros_candidatos'])
    partes.append('| Candidatos que son miembros de alguna relación | %d |' % rel['candidatos_miembro_de_relacion'])
    partes.append('| Relaciones que agrupan varios candidatos | %d |' % rel['relaciones_que_agrupan_varios_candidatos'])
    partes.append('| Candidatos agrupados por relación explícita | %d |' % rel['candidatos_agrupados_por_relacion'])
    partes.append('')
    partes.append('Tipos de relación candidata: %s.' % (', '.join('%s %d' % (k, v) for k, v in sorted(rel['por_type'].items())) or 'ninguno'))
    partes.append('')
    partes.append('Una relación explícita agrupa candidatos solo cuando enumera varios de ellos como miembros. Los multipolígono y los site candidatos cuentan como un elemento cada uno; su geometría se reconstruye con las vías miembro cuando forman anillos cerrados.')
    partes.append('')
    partes.append('## Grupos candidatos y margen geométrico')
    partes.append('')
    partes.append(tabla_grupos(grupos, c['total']))
    partes.append('')
    partes.append(grupos['nota'])
    partes.append('')
    partes.append('## Papel candidato: parque o recinto')
    partes.append('')
    partes.append(tabla_papel(papel, grupos))
    partes.append('')
    partes.append('Reglas de papel, en orden de precedencia: sin geometría; recinto con subtipo explícito; parque con subtipo explícito; polígono que contiene otro candidato sin estar contenido; polígono que se contiene y está contenido a la vez; polígono de 100000 m2 o más sin evidencia previa; punto representativo dentro de otro polígono; miembro de un grupo con polígono ausente o menor de 10000 m2; polígono mediano; polígono pequeño; punto suelto.')
    partes.append('')
    partes.append('Parque candidato reúne parque_explicito, parque_por_contencion y parque_por_tamano. Recinto candidato reúne recinto_explicito, recinto_por_contencion y recinto_por_grupo. Indeterminado reúne poligono_solapado, poligono_mediano, poligono_pequeno y punto_suelto. Es una separación de candidatos para revisión, no una confirmación de campo.')
    partes.append('')
    partes.append('## Lectura de los resultados')
    partes.append('')
    base = grupos['por_radio'][str(grupos['radio_base_m'])]
    clases_base = papel['clases_por_radio'][str(grupos['radio_base_m'])]
    partes.append('- En el radio base de %d m hay %d grupos con %d elementos; quedan %d sitios candidatos frente a %d candidatos sin agrupar.' % (
        grupos['radio_base_m'], base['grupos'], base['elementos_en_grupos'], base['sitios_candidatos'], c['total']))
    partes.append('- En el radio base hay %d candidatos de parque, %d de recinto, %d indeterminados y %d sin geometría.' % (
        clases_base['parque_candidato'], clases_base['recinto_candidato'], clases_base['indeterminado'], clases_base['sin_geometria']))
    partes.append('- El margen de agrupación entre %d y %d m cambia el número de sitios candidatos entre %d y %d; el margen de área se publica con umbrales alternativos en la tabla de geometría.' % (
        min(grupos['radios_m']), max(grupos['radios_m']),
        min(grupos['por_radio'][str(r)]['sitios_candidatos'] for r in grupos['radios_m']),
        max(grupos['por_radio'][str(r)]['sitios_candidatos'] for r in grupos['radios_m'])))
    partes.append('- Los grupos, la contención y los papeles son candidatos; no se inventan especies, horarios de apertura, nombres de parques ni animales. Ningún nombre real de parque se publica en este informe.')
    partes.append('- El total de %d candidatos con tourism=zoo o tourism=aquarium no es una lista de parques: incluye puntos sueltos, polígonos pequeños, recintos y relaciones.' % c['total'])
    partes.append('')
    partes.append('## Método')
    partes.append('')
    partes.append('- Selección: %s.' % m['seleccion']['candidatos'])
    partes.append('- Etiquetas leídas: %s. En relaciones se lee además %s y la estructura de miembros. Nunca se leen nombres, operadores, direcciones, teléfonos, correos, sitios web, opening_hours, species, wikidata ni identificadores en la salida.' % (
        ', '.join(m['etiquetas_leidas']), ', '.join(m['etiquetas_estructura_relacion'])))
    partes.append('- Punto representativo: %s.' % m['punto_representativo'])
    partes.append('- Contención: %s.' % m['contencion'])
    partes.append('- Área: %s.' % m['area'])
    partes.append('- Grupos: %s. Radios evaluados: %s m; radio base: %d m.' % (
        m['grupos']['regla'], ', '.join(str(r) for r in m['grupos']['radios_m']), m['grupos']['radio_base_m']))
    reglas = m['reglas_papel']
    partes.append('- Papel candidato: recinto explícito si %s; parque explícito si %s; parque por contención si %s; parque por tamaño si %s; polígono solapado si %s; recinto por contención si %s; recinto por grupo si %s; polígono mediano si %s; polígono pequeño si %s; punto suelto si %s; sin geometría si %s.' % (
        reglas['recinto_explicito'], reglas['parque_explicito'], reglas['parque_por_contencion'],
        reglas['parque_por_tamano'], reglas['poligono_solapado'], reglas['recinto_por_contencion'],
        reglas['recinto_por_grupo'], reglas['poligono_mediano'], reglas['poligono_pequeno'],
        reglas['punto_suelto'], reglas['sin_geometria']))
    partes.append('- Privacidad: %s.' % m['privacidad'])
    partes.append('- Sin inferencia: %s.' % m['no_inferencia'])
    partes.append('- Reproducibilidad: %s.' % m['reproducibilidad'])
    partes.append('')
    partes.append('## Limitaciones')
    partes.append('')
    for linea in informe['limitaciones']:
        partes.append('- %s' % linea)
    partes.append('')
    partes.append('## Reproducir')
    partes.append('')
    partes.append('Dependencia para leer el PBF: Python 3.9 o superior y pyosmium (`pip install osmium`). La prueba de Node usa solo Python 3 estándar, sin PBF local, sin pyosmium y sin red; la prueba opcional con ejemplo.osm usa pyosmium si está disponible. En los comandos siguientes se usa el Python del entorno local si existe.')
    partes.append('')
    partes.append('```sh')
    partes.append('# Desde la raíz del repositorio')
    partes.append('~/projects/quyca-tools/venv/bin/python scripts/recintos/informe.py --pbf ~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf --salida scripts/recintos/informe.json')
    partes.append('~/projects/quyca-tools/venv/bin/python scripts/recintos/resumen.py')
    partes.append('node --test test/recintos.test.mjs')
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
