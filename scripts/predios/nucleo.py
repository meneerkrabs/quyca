#!/usr/bin/env python3
"""Núcleo puro del agregado de predios agrícolas de Colombia.

Solo biblioteca estándar. Clasifica un elemento a partir de tres valores
obtenidos con get directo sobre claves fijas: place, landuse y building.
No recibe, lee ni guarda nombres, contactos, direcciones, operadores,
identificadores ni coordenadas. Los conteos son agregados nacionales.

Uso:
  python scripts/predios/nucleo.py autoprueba
  python scripts/predios/nucleo.py fixture -
"""
import json
import sys
from collections import Counter
from itertools import combinations

ESQUEMA = 1
ETIQUETAS_LEIDAS = ('place', 'landuse', 'building')
VALORES_EDIFICIO_AGRICOLA = (
    'farm',
    'barn',
    'cowshed',
    'stable',
    'greenhouse',
    'glasshouse',
    'sty',
    'poultry_house',
    'agricultural',
)
CONJUNTOS = (
    'lugar_finca',
    'patio_finca',
    'cultivo',
    'huerto',
    'edificio_agricola',
)
ELEMENTOS = ('node', 'way', 'relation')
DISTRIBUCION = ('uno', 'dos', 'tres', 'cuatro', 'cinco')
PARES = tuple(
    '%s+%s' % (a, b)
    for a, b in combinations(CONJUNTOS, 2)
)


def clasificar(place, landuse, building):
    """Devuelve los conjuntos que cumple un elemento, en orden fijo.

    La comparación es literal contra valores exactos. No se separan valores
    compuestos con punto y coma ni se deducen sinónimos fuera de la lista
    explícita de edificios agrícolas.
    """
    flags = []
    if place == 'farm':
        flags.append('lugar_finca')
    if landuse == 'farmyard':
        flags.append('patio_finca')
    if landuse == 'farmland':
        flags.append('cultivo')
    if landuse == 'orchard':
        flags.append('huerto')
    if building in VALORES_EDIFICIO_AGRICOLA:
        flags.append('edificio_agricola')
    return flags


def valores_fijos(place, landuse, building):
    """Devuelve solo valores reconocidos de las claves fijas.

    Cualquier otro texto de esas claves, aunque el elemento entre por otra
    clave, se sustituye por None y no se copia a memoria.
    """
    return (
        place if place == 'farm' else None,
        landuse if landuse in ('farmyard', 'farmland', 'orchard') else None,
        building if building in VALORES_EDIFICIO_AGRICOLA else None,
    )


def _conjunto_vacio():
    return {
        'total': 0,
        'por_elemento': {elemento: 0 for elemento in ELEMENTOS},
        'way_cerrado': 0,
        'way_abierto': 0,
    }


def agregar(registros):
    """Agrega registros con solo los campos fijos de selección y forma.

    Cada registro contiene osm (node, way o relation), los valores de place,
    landuse y building cuando existen y, para vías, way_cerrado booleano.
    Los registros sin ningún conjunto se descartan sin contarse.
    """
    conjuntos = {nombre: _conjunto_vacio() for nombre in CONJUNTOS}
    por_numero = {clave: 0 for clave in DISTRIBUCION}
    pares = {par: 0 for par in PARES}
    combinaciones = Counter()
    elementos_unicos = 0

    for registro in registros:
        flags = clasificar(
            registro.get('place'),
            registro.get('landuse'),
            registro.get('building'),
        )
        if not flags:
            continue
        osm = registro.get('osm')
        if osm not in ELEMENTOS:
            raise ValueError('Tipo de elemento no reconocido: %r' % (osm,))
        elementos_unicos += 1
        por_numero[DISTRIBUCION[len(flags) - 1]] += 1
        for nombre in flags:
            actual = conjuntos[nombre]
            actual['total'] += 1
            actual['por_elemento'][osm] += 1
            if osm == 'way':
                if registro.get('way_cerrado') is True:
                    actual['way_cerrado'] += 1
                else:
                    actual['way_abierto'] += 1
        for a, b in combinations(flags, 2):
            pares['%s+%s' % (a, b)] += 1
        if len(flags) >= 2:
            combinaciones[tuple(flags)] += 1

    orden = {nombre: indice for indice, nombre in enumerate(CONJUNTOS)}
    lista_combinaciones = [
        {'conjuntos': list(clave), 'total': total}
        for clave, total in sorted(
            combinaciones.items(),
            key=lambda item: (len(item[0]), tuple(orden[n] for n in item[0])),
        )
    ]
    return {
        'elementos_unicos': elementos_unicos,
        'por_numero_de_conjuntos': por_numero,
        'conjuntos': conjuntos,
        'pares': pares,
        'combinaciones': lista_combinaciones,
    }


def autoprueba():
    def sel(place=None, landuse=None, building=None):
        return clasificar(place, landuse, building)

    return {
        'esquema': ESQUEMA,
        'etiquetas_leidas': list(ETIQUETAS_LEIDAS),
        'valores_edificio_agricola': list(VALORES_EDIFICIO_AGRICOLA),
        'conjuntos': list(CONJUNTOS),
        'pares': list(PARES),
        'selectores': {
            'solo_finca': sel('farm', None, None),
            'solo_patio': sel(None, 'farmyard', None),
            'solo_cultivo': sel(None, 'farmland', None),
            'solo_huerto': sel(None, 'orchard', None),
            'solo_edificio': sel(None, None, 'farm'),
            'finca_patio': sel('farm', 'farmyard', None),
            'finca_patio_edificio': sel('farm', 'farmyard', 'cowshed'),
            'edificio_almacen': sel(None, None, 'warehouse'),
            'edificio_casa': sel(None, None, 'yes'),
            'valor_compuesto': sel(None, 'farmland;orchard', None),
            'sin_etiquetas': sel(None, None, None),
        },
    }


def main(argv):
    if len(argv) >= 2 and argv[1] == 'autoprueba':
        print(json.dumps(autoprueba(), ensure_ascii=False, indent=2))
        return 0
    if len(argv) >= 3 and argv[1] == 'fixture':
        ruta = argv[2]
        if ruta == '-':
            datos = json.load(sys.stdin)
        else:
            with open(ruta, encoding='utf-8') as f:
                datos = json.load(f)
        registros = datos.get('registros') if isinstance(datos, dict) else datos
        print(json.dumps({'conteos': agregar(registros or [])}, ensure_ascii=False, indent=2))
        return 0
    print('Uso: nucleo.py autoprueba | nucleo.py fixture RUTA|-', file=sys.stderr)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv))
