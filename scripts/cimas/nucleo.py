#!/usr/bin/env python3
"""Funciones puras de los agregados de cimas, volcanes, glaciares, pasos y miradores.

Solo biblioteca estándar. Se usan desde informe.py y se prueban con
`python nucleo.py autoprueba` y con `python nucleo.py fixture ARCHIVO`.
No leen nombres, coordenadas, identificadores ni datos personales: reciben
solo el booleano de presencia de name, los valores de ele y la estructura
mínima para contar elementos y contornos.
"""
import json
import re
import sys

ESQUEMA = 1
CONJUNTOS = ('cimas', 'volcanes', 'glaciares', 'pasos', 'miradores')
ETIQUETAS_LEIDAS = ('natural', 'tourism', 'mountain_pass', 'ele')
ETIQUETAS_PRESENCIA = ('name',)
ETIQUETAS_ESTRUCTURA_RELACION = ('type',)
ELEMENTOS = ('node', 'way', 'relation')
CONTORNOS = ('way_cerrado', 'way_abierto', 'relacion_multipoligono', 'relacion_otro', 'node')
PATRON_ENTERO = re.compile(r'^[0-9]+(?:\.[0-9]+)?$')
PATRON_MILES = re.compile(r'^[1-9]\.[0-9]{3}$')


def clasificar_selectores(feature):
    """Devuelve los conjuntos a los que pertenece un elemento por sus etiquetas.

    Las selecciones son excluyentes entre sí para un mismo rasgo, pero un
    elemento puede cumplir varias a la vez (por ejemplo natural=glacier y
    tourism=viewpoint) y se cuenta en cada conjunto sin deduplicar.
    """
    natural = feature.get('natural')
    tourism = feature.get('tourism')
    paso = feature.get('mountain_pass')
    salida = []
    if natural == 'peak':
        salida.append('cimas')
    if natural == 'volcano':
        salida.append('volcanes')
    if natural == 'glacier':
        salida.append('glaciares')
    if paso == 'yes':
        salida.append('pasos')
    if tourism == 'viewpoint':
        salida.append('miradores')
    return salida


def interpretar_ele(valor):
    """Devuelve (estado, número en metros o None).

    ausente: sin etiqueta ele o con solo espacios.
    válida: número no negativo en metros, con o sin sufijo m. Se admite un
      punto decimal normal. Un único dígito inicial seguido de punto y tres
      cifras se interpreta como separador de miles (1.331 m = 1331 m), una
      convención observada en el extracto local; con más de un dígito antes
      del punto el valor es decimal (12.345 = 12.345 m). La lectura de miles
      o decimal solo cambia el número devuelto, nunca el estado: en ambas
      lecturas la etiqueta cuenta como válida, así que la ambigüedad de
      1.331 m no cambia ningún conteo del informe, que no publica valores.
      El resto de formatos es inválida: letras, negativos, comas, sufijos
      distintos de m y demás.
    """
    if valor is None:
        return 'ausente', None
    texto = str(valor).strip()
    if not texto:
        return 'ausente', None
    if texto[-1] in 'mM':
        texto = texto[:-1].strip()
    if PATRON_MILES.match(texto):
        return 'valida', int(texto.replace('.', ''))
    if PATRON_ENTERO.match(texto):
        numero = float(texto)
        if numero >= 0:
            if numero.is_integer():
                return 'valida', int(numero)
            return 'valida', numero
    return 'invalida', None


def _contorno(feature, osm):
    if osm == 'node':
        return 'node'
    if osm == 'way':
        return 'way_cerrado' if feature.get('way_cerrado') else 'way_abierto'
    return 'relacion_multipoligono' if feature.get('relacion_multipoligono') else 'relacion_otro'


def _nuevo_conteo():
    return {
        'total': 0,
        'por_elemento': {clave: 0 for clave in ELEMENTOS},
        'con_nombre': 0,
        'sin_nombre': 0,
        'ele_valida': 0,
        'ele_ausente': 0,
        'ele_invalida': 0,
        'nombre_ele_valida': 0,
        'nombre_ele_ausente': 0,
        'nombre_ele_invalida': 0,
    }


def agregar(features):
    """Agrega una lista de elementos ya reducidos a etiquetas y estructura."""
    conteos = {nombre: _nuevo_conteo() for nombre in CONJUNTOS}
    conteos['glaciares']['contornos'] = {clave: 0 for clave in CONTORNOS}

    for feature in features:
        conjuntos = clasificar_selectores(feature)
        if not conjuntos:
            continue
        osm = feature.get('osm')
        if osm not in ELEMENTOS:
            osm = 'relation'
        nombre = bool(feature.get('name_presente'))
        estado_ele, _ = interpretar_ele(feature.get('ele'))
        for nombre_conjunto in conjuntos:
            c = conteos[nombre_conjunto]
            c['total'] += 1
            c['por_elemento'][osm] += 1
            if nombre:
                c['con_nombre'] += 1
                c['nombre_ele_' + estado_ele] += 1
            else:
                c['sin_nombre'] += 1
            c['ele_' + estado_ele] += 1
            if nombre_conjunto == 'glaciares':
                c['contornos'][_contorno(feature, osm)] += 1

    return {'conteos': conteos}


def _autoprueba():
    return {
        'selectores': {
            'cima': clasificar_selectores({'natural': 'peak'}),
            'volcan': clasificar_selectores({'natural': 'volcano'}),
            'glaciar': clasificar_selectores({'natural': 'glacier'}),
            'paso': clasificar_selectores({'mountain_pass': 'yes'}),
            'mirador': clasificar_selectores({'tourism': 'viewpoint'}),
            'glaciar_mirador': clasificar_selectores({'natural': 'glacier', 'tourism': 'viewpoint'}),
            'arbol': clasificar_selectores({'natural': 'tree'}),
        },
        'ele': {
            'entero': interpretar_ele('4500'),
            'con_m': interpretar_ele('4500 m'),
            'miles_punto': interpretar_ele('1.331 m'),
            'miles_ambiguo_sin_m': interpretar_ele('1.331'),
            'miles_punto_m': interpretar_ele('4.368m'),
            'decimal': interpretar_ele('1010.6'),
            'decimal_12': interpretar_ele('12.345'),
            'decimal_cero': interpretar_ele('0.500'),
            'ausente': interpretar_ele(None),
            'vacia': interpretar_ele('   '),
            'letra': interpretar_ele('P.'),
            'negativo': interpretar_ele('-5'),
            'coma': interpretar_ele('45,00'),
            'solo_m': interpretar_ele('m'),
        },
        'etiquetas_leidas': list(ETIQUETAS_LEIDAS),
        'etiquetas_presencia': list(ETIQUETAS_PRESENCIA),
    }


def main(argv):
    if len(argv) >= 2 and argv[1] == 'autoprueba':
        print(json.dumps(_autoprueba(), ensure_ascii=False, sort_keys=True))
        return 0
    if len(argv) >= 2 and argv[1] == 'fixture':
        if len(argv) < 3:
            raise SystemExit('Uso: nucleo.py fixture ARCHIVO.json o -')
        if argv[2] == '-':
            doc = json.load(sys.stdin)
        else:
            with open(argv[2], encoding='utf-8') as f:
                doc = json.load(f)
        features = doc.get('features', doc) if isinstance(doc, dict) else doc
        print(json.dumps(agregar(features), ensure_ascii=False, sort_keys=True))
        return 0
    raise SystemExit('Uso: nucleo.py autoprueba | fixture ARCHIVO.json')


if __name__ == '__main__':
    sys.exit(main(sys.argv))
