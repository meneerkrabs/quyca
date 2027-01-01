#!/usr/bin/env python3
"""Genera el informe legible INFORME.md a partir de informe.json.

No lee el PBF ni la red. Solo biblioteca estándar.
Uso: python scripts/predios/resumen.py [--informe RUTA] [--salida RUTA]
"""
import argparse
import json
import os
import re
import sys

DIR = os.path.dirname(os.path.abspath(__file__))
if DIR not in sys.path:
    sys.path.insert(0, DIR)
sys.dont_write_bytecode = True
import nucleo  # noqa: E402
from informe import generador_fijo, validar_fecha  # noqa: E402

INFORME_POR_DEFECTO = os.path.join(DIR, 'informe.json')
SALIDA_POR_DEFECTO = os.path.join(DIR, 'INFORME.md')
SHA256 = re.compile(r'[0-9a-f]{64}')
NOMBRES = {
    'lugar_finca': 'Lugares place=farm',
    'patio_finca': 'Patios landuse=farmyard',
    'cultivo': 'Cultivos landuse=farmland',
    'huerto': 'Huertos landuse=orchard',
    'edificio_agricola': 'Edificios agrícolas',
}
NUMERO_TEXTO = {
    'uno': '1',
    'dos': '2',
    'tres': '3',
    'cuatro': '4',
    'cinco': '5',
}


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
    if not isinstance(entrada.get('sha256'), str) or not SHA256.fullmatch(entrada['sha256']):
        raise SystemExit('El SHA256 del PBF no tiene formato válido')
    validar_fecha(entrada.get('fecha_replicacion'))
    generador = entrada.get('generador')
    if generador != generador_fijo(generador):
        raise SystemExit('El generador del PBF no tiene formato válido')
    archivo = entrada.get('archivo') or ''
    if not archivo or '/' in archivo or '\\' in archivo:
        raise SystemExit('El nombre del archivo de entrada no debe incluir rutas')
    if not isinstance(entrada.get('bytes'), int) or entrada.get('bytes') <= 0:
        raise SystemExit('Los bytes del PBF no son válidos')

    metodo = informe.get('metodo') or {}
    if list(metodo.get('etiquetas_leidas') or []) != list(nucleo.ETIQUETAS_LEIDAS):
        raise SystemExit('Las etiquetas leídas no son las claves fijas esperadas')
    if list(metodo.get('valores_edificio_agricola') or []) != list(nucleo.VALORES_EDIFICIO_AGRICOLA):
        raise SystemExit('La lista de edificios agrícolas no coincide con el núcleo')
    seleccion = metodo.get('seleccion') or {}
    for nombre in nucleo.CONJUNTOS:
        if not (seleccion.get(nombre) or '').strip():
            raise SystemExit('Falta el selector de %s' % nombre)

    conteos = informe.get('conteos') or {}
    conjuntos = conteos.get('conjuntos') or {}
    if set(conjuntos) != set(nucleo.CONJUNTOS):
        raise SystemExit('Los conjuntos del informe no coinciden con los esperados')
    for nombre in nucleo.CONJUNTOS:
        c = conjuntos.get(nombre) or {}
        total = c.get('total')
        if not isinstance(total, int) or total < 0:
            raise SystemExit('Total inválido en %s' % nombre)
        por_elemento = c.get('por_elemento') or {}
        if set(por_elemento) != set(nucleo.ELEMENTOS):
            raise SystemExit('Faltan tipos de elemento en %s' % nombre)
        if sum(por_elemento.values()) != total:
            raise SystemExit('Los subtotales por elemento de %s no suman el total' % nombre)
        if c.get('way_cerrado', 0) + c.get('way_abierto', 0) != por_elemento.get('way', 0):
            raise SystemExit('Las vías cerradas y abiertas de %s no suman las vías' % nombre)

    unicos = conteos.get('elementos_unicos')
    if not isinstance(unicos, int) or unicos <= 0:
        raise SystemExit('Los elementos únicos no son válidos')
    distribucion = conteos.get('por_numero_de_conjuntos') or {}
    if list(distribucion.keys()) != list(nucleo.DISTRIBUCION):
        raise SystemExit('La distribución por número de conjuntos no tiene las claves esperadas')
    if any(type(n) is not int or n < 0 for n in distribucion.values()):
        raise SystemExit('La distribución contiene cantidades inválidas')
    if sum(distribucion.values()) != unicos:
        raise SystemExit('La distribución por número de conjuntos no suma los elementos únicos')
    ponderada = sum(i * distribucion[k] for i, k in enumerate(nucleo.DISTRIBUCION, 1))
    if ponderada != sum(c['total'] for c in conjuntos.values()):
        raise SystemExit('La distribución ponderada no coincide con la suma de los totales por conjunto')

    pares = conteos.get('pares') or {}
    if set(pares) != set(nucleo.PARES):
        raise SystemExit('Los cruces por pares no coinciden con los esperados')
    for par, valor in pares.items():
        a, b = par.split('+')
        if not isinstance(valor, int) or valor < 0:
            raise SystemExit('Cruce por par inválido en %s' % par)
        if valor > min(conjuntos[a]['total'], conjuntos[b]['total']):
            raise SystemExit('El cruce por par %s supera los totales de sus conjuntos' % par)

    combinaciones = conteos.get('combinaciones')
    if not isinstance(combinaciones, list):
        raise SystemExit('Faltan las combinaciones exactas')
    vistos = set()
    orden = {nombre: indice for indice, nombre in enumerate(nucleo.CONJUNTOS)}
    totales_por_tamano = {}
    for item in combinaciones:
        nombres = item.get('conjuntos') if isinstance(item, dict) else None
        total = item.get('total') if isinstance(item, dict) else None
        if not isinstance(nombres, list) or len(nombres) < 2:
            raise SystemExit('Combinación inválida: debe tener al menos dos conjuntos')
        if len(set(nombres)) != len(nombres) or any(n not in orden for n in nombres):
            raise SystemExit('Combinación con conjuntos repetidos o desconocidos')
        if nombres != sorted(nombres, key=lambda n: orden[n]):
            raise SystemExit('Los conjuntos de una combinación deben ir en orden fijo')
        if len({'patio_finca', 'cultivo', 'huerto'}.intersection(nombres)) > 1:
            raise SystemExit('Un elemento no puede tener varios valores de landuse a la vez')
        clave = tuple(nombres)
        if clave in vistos:
            raise SystemExit('Combinación repetida')
        vistos.add(clave)
        if not isinstance(total, int) or total <= 0:
            raise SystemExit('Total inválido en una combinación')
        totales_por_tamano[len(nombres)] = totales_por_tamano.get(len(nombres), 0) + total

    for indice, clave in enumerate(nucleo.DISTRIBUCION):
        tamano = indice + 1
        if tamano >= 2 and totales_por_tamano.get(tamano, 0) != distribucion[clave]:
            raise SystemExit('Las combinaciones de %d conjuntos no suman la distribución' % tamano)
    for par in nucleo.PARES:
        a, b = par.split('+')
        esperado = sum(
            item['total'] for item in combinaciones
            if a in item['conjuntos'] and b in item['conjuntos']
        )
        if pares[par] != esperado:
            raise SystemExit('El cruce por par %s no coincide con las combinaciones' % par)
    return True


def tabla_conteos(conteos):
    lineas = [
        '| Conjunto | Total | Node | Way | Relation | Way cerrado | Way abierto |',
        '|---|---|---|---|---|---|---|',
    ]
    for nombre in nucleo.CONJUNTOS:
        c = conteos['conjuntos'][nombre]
        e = c['por_elemento']
        lineas.append('| %s | %d | %d | %d | %d | %d | %d |' % (
            NOMBRES[nombre], c['total'], e['node'], e['way'], e['relation'],
            c['way_cerrado'], c['way_abierto']))
    return '\n'.join(lineas)


def tabla_distribucion(conteos):
    lineas = [
        '| Conjuntos simultáneos | Elementos |',
        '|---|---|',
    ]
    for clave in nucleo.DISTRIBUCION:
        lineas.append('| %s | %d |' % (NUMERO_TEXTO[clave], conteos['por_numero_de_conjuntos'][clave]))
    return '\n'.join(lineas)


def tabla_pares(conteos):
    lineas = [
        '| Par de conjuntos | Elementos en ambos |',
        '|---|---|',
    ]
    for par in nucleo.PARES:
        lineas.append('| %s | %d |' % (par, conteos['pares'][par]))
    return '\n'.join(lineas)


def tabla_combinaciones(conteos):
    lineas = [
        '| Conjuntos simultáneos exactos | Elementos |',
        '|---|---|',
    ]
    if not conteos['combinaciones']:
        lineas.append('| Sin elementos en más de un conjunto | 0 |')
    for item in conteos['combinaciones']:
        lineas.append('| %s | %d |' % (', '.join(item['conjuntos']), item['total']))
    return '\n'.join(lineas)


def construir_md(informe):
    validar(informe)
    f = informe['fuente']
    e = informe['entrada']
    conteos = informe['conteos']
    m = informe['metodo']
    seleccion = m['seleccion']

    partes = []
    partes.append('# Predios agrícolas de Colombia')
    partes.append('')
    partes.append('Conteo agregado a partir del extracto local de OpenStreetMap. No contiene nombres, identificadores, coordenadas, contactos ni datos personales de elementos individuales. Tampoco estima producción, superficie ni número real de fincas.')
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
    partes.append('| Generador del PBF | %s |' % e['generador'])
    partes.append('')
    partes.append('La fecha de replicación se toma de la cabecera del PBF. No se registra fecha de ejecución ni fecha de extracción manual.')
    partes.append('')
    partes.append('## Conteos')
    partes.append('')
    partes.append(tabla_conteos(conteos))
    partes.append('')
    partes.append('Cada fila cuenta elementos de OpenStreetMap sin deduplicar. Los totales por conjunto no se pueden sumar porque un elemento puede cumplir varios conjuntos a la vez.')
    partes.append('')
    partes.append('## Solapamiento')
    partes.append('')
    partes.append('Elementos únicos que cumplen al menos un conjunto: %d.' % conteos['elementos_unicos'])
    partes.append('')
    partes.append(tabla_distribucion(conteos))
    partes.append('')
    partes.append('Al multiplicar cada cantidad de elementos por su número de conjuntos y sumar los resultados se obtiene la suma de los totales por conjunto. Como landuse solo admite aquí un valor literal por elemento, patio, cultivo y huerto se excluyen entre sí.')
    partes.append('')
    partes.append('### Cruces por pares')
    partes.append('')
    partes.append(tabla_pares(conteos))
    partes.append('')
    partes.append('Un cruce por par cuenta elementos que cumplen los dos conjuntos, aunque cumplan también otros. Por eso los pares no suman los elementos con más de un conjunto.')
    partes.append('')
    partes.append('### Combinaciones exactas')
    partes.append('')
    partes.append(tabla_combinaciones(conteos))
    partes.append('')
    partes.append('Cada combinación cuenta elementos que cumplen exactamente ese grupo de conjuntos. La suma de estas filas es igual a los elementos con más de un conjunto.')
    partes.append('')
    partes.append('## Método')
    partes.append('')
    partes.append('- Selección: lugar_finca %s; patio_finca %s; cultivo %s; huerto %s; edificio_agricola %s.' % (
        seleccion['lugar_finca'], seleccion['patio_finca'], seleccion['cultivo'], seleccion['huerto'], seleccion['edificio_agricola']))
    partes.append('- Etiquetas leídas: %s.' % ', '.join(m['etiquetas_leidas']))
    partes.append('- Acceso a etiquetas: %s.' % m['acceso_etiquetas'])
    partes.append('- Edificios agrícolas: lista cerrada %s. No se deduce ningún otro valor.' % ', '.join(m['valores_edificio_agricola']))
    partes.append('- Solapamiento: %s.' % m['solapamiento'])
    partes.append('- Geometría: %s.' % m['geometria'])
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
    partes.append('Versiones usadas para este informe: Python 3.12.12 y pyosmium (`osmium` 4.4.0). Las pruebas se ejecutaron con Node.js 24.24.0 y Python estándar, sin PBF local, sin pyosmium y sin red.')
    partes.append('')
    partes.append('```sh')
    partes.append('# Desde la raíz del repositorio')
    partes.append('python3 scripts/predios/informe.py --pbf RUTA/co.osm.pbf --salida scripts/predios/informe.json')
    partes.append('python3 scripts/predios/resumen.py')
    partes.append('node --test test/predios.test.mjs')
    partes.append('```')
    partes.append('')
    partes.append('El informe JSON no incluye fecha de ejecución ni ruta local: al repetirlo sobre el mismo PBF y la misma versión de pyosmium, el resultado es idéntico.')
    return '\n'.join(partes) + '\n'


def main():
    parser = argparse.ArgumentParser(description='Genera INFORME.md desde informe.json')
    parser.add_argument('--informe', default=INFORME_POR_DEFECTO)
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO)
    cfg = parser.parse_args()
    with open(cfg.informe, encoding='utf-8') as f:
        informe = json.load(f)
    texto = construir_md(informe)
    if chr(0x2014) in texto:
        raise SystemExit('El informe contiene una raya larga no permitida')
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        f.write(texto)
    print(json.dumps({'informe': os.path.basename(cfg.salida), 'bytes': os.path.getsize(cfg.salida)}, ensure_ascii=False))


if __name__ == '__main__':
    sys.exit(main())
