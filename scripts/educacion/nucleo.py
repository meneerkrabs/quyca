#!/usr/bin/env python3
"""Funciones puras del conteo agregado de equipamientos educativos.

Solo biblioteca estandar. Se usan desde informe.py y se prueban con
`python nucleo.py autoprueba`.

Reglas de privacidad y honestidad:
- Solo se leen las claves amenity y building. No se leen nombres, contactos,
  direcciones, horarios, operadores, rutas, alumnado ni otros campos.
- No se publican identificadores, coordenadas ni posiciones individuales. Las
  coordenadas solo se usan en memoria para contar si un elemento tiene
  geometria con ubicacion disponible.
- La salida es solo de agregados nacionales. Solo se publican categorias fijas
  y conteos; ningun valor de etiqueta no reconocido se copia a la salida.
- Cada elemento de OpenStreetMap se cuenta una sola vez. El solapamiento con
  building=school se mide en el mismo elemento y se informa aparte.
"""
import json
import sys

ESQUEMA = 1
CATEGORIAS = ('school', 'kindergarten', 'college', 'university')
ETIQUETAS_LEIDAS = ('amenity', 'building')
VALOR_BUILDING = 'school'
TIPOS = ('nodo', 'via', 'relacion')


def normalizar_categoria(valor):
    """Devuelve la categoria normalizada o None.

    Solo coincidencia literal con las categorias listadas. No se deduce por
    parecido, no se separan valores compuestos y no se copian valores ajenos.
    """
    if valor is None:
        return None
    texto = str(valor).strip()
    if texto in CATEGORIAS:
        return texto
    return None


def es_building_school(valor):
    """True solo si building es literalmente school."""
    if valor is None:
        return False
    return str(valor).strip() == VALOR_BUILDING


def clasificar_valores(amenity, building):
    """Clasifica un elemento a partir de amenity y building.

    Devuelve None si el elemento no tiene ninguna etiqueta seleccionada.
    Si solo tiene building=school, la categoria es None y building_school es
    True. Si tiene amenity educativa, la categoria es esa y building_school
    indica si ademas lleva building=school en el mismo elemento.
    """
    categoria = normalizar_categoria(amenity)
    bschool = es_building_school(building)
    if categoria is None and not bschool:
        return None
    return {
        'categoria': categoria,
        'building_school': bschool,
    }


def _porcentaje(parte, total):
    if not total:
        return 0.0
    return round(100.0 * parte / total, 1)


def agregar(elementos):
    """Calcula los agregados a partir de una lista de elementos clasificados.

    Cada entrada debe incluir tipo, categoria (None solo si es building=school
    sin amenity educativa), building_school y con_coordenadas. La lista
    representa objetos de OpenStreetMap distintos; cada entrada se cuenta una
    sola vez.
    """
    filas = {}
    for categoria in CATEGORIAS:
        filas[categoria] = {
            'total': 0,
            'por_tipo': {t: 0 for t in TIPOS},
            'con_coordenadas': 0,
            'sin_coordenadas': 0,
            'con_building_school': 0,
            'sin_building_school': 0,
        }
    por_tipo_educativos = {t: 0 for t in TIPOS}
    por_tipo_building = {t: 0 for t in TIPOS}
    educativos = 0
    con_coordenadas = 0
    sin_coordenadas = 0
    con_building_school = 0
    building_total = 0
    building_con_amenity = 0
    building_sin_amenity = 0

    for el in elementos:
        tipo = el['tipo']
        if tipo not in TIPOS:
            raise ValueError('Tipo de elemento desconocido: %r' % (tipo,))
        categoria = el.get('categoria')
        bschool = bool(el.get('building_school'))
        coords = bool(el.get('con_coordenadas'))
        if categoria is None and not bschool:
            raise ValueError('Elemento sin categoria ni building=school')
        if categoria is not None and categoria not in filas:
            raise ValueError('Categoria desconocida: %r' % (categoria,))

        if bschool:
            building_total += 1
            por_tipo_building[tipo] += 1
        if categoria is None:
            building_sin_amenity += 1
            continue

        fila = filas[categoria]
        educativos += 1
        por_tipo_educativos[tipo] += 1
        fila['total'] += 1
        fila['por_tipo'][tipo] += 1
        if coords:
            con_coordenadas += 1
            fila['con_coordenadas'] += 1
        else:
            sin_coordenadas += 1
            fila['sin_coordenadas'] += 1
        if bschool:
            con_building_school += 1
            building_con_amenity += 1
            fila['con_building_school'] += 1
        else:
            fila['sin_building_school'] += 1

    if sum(filas[c]['total'] for c in CATEGORIAS) != educativos:
        raise ValueError('Los totales por categoria no cuadran')
    if sum(por_tipo_educativos.values()) != educativos:
        raise ValueError('Los totales por tipo no cuadran')
    if con_coordenadas + sin_coordenadas != educativos:
        raise ValueError('Las coordenadas agregadas no cuadran')
    if con_building_school != building_con_amenity:
        raise ValueError('El solapamiento no cuadra')
    if building_total != building_con_amenity + building_sin_amenity:
        raise ValueError('El total de building=school no cuadra')
    if con_building_school + building_sin_amenity != building_total:
        raise ValueError('El solapamiento con building=school no cuadra')

    for categoria in CATEGORIAS:
        fila = filas[categoria]
        if fila['con_building_school'] + fila['sin_building_school'] != fila['total']:
            raise ValueError('El solapamiento por categoria no cuadra')
        fila['porcentaje_con_building_school'] = _porcentaje(
            fila['con_building_school'], fila['total'])

    conteos = {
        'elementos_educativos': educativos,
        'por_categoria': {c: filas[c]['total'] for c in CATEGORIAS},
        'por_tipo': por_tipo_educativos,
        'con_coordenadas': con_coordenadas,
        'sin_coordenadas': sin_coordenadas,
        'porcentaje_con_coordenadas': _porcentaje(con_coordenadas, educativos),
        'con_building_school': con_building_school,
        'sin_building_school': educativos - con_building_school,
        'porcentaje_con_building_school': _porcentaje(con_building_school, educativos),
        'building_school': {
            'total': building_total,
            'por_tipo': por_tipo_building,
            'con_amenity_educativa': building_con_amenity,
            'sin_amenity_educativa': building_sin_amenity,
        },
    }

    return {
        'conteos': conteos,
        'categorias': filas,
    }


def _autoprueba():
    casos = [
        ('school', None),
        ('school', 'school'),
        ('school', 'yes'),
        ('kindergarten', 'school'),
        ('college', None),
        ('university', 'university'),
        ('School', None),
        ('school;kindergarten', None),
        ('educacion', None),
        (None, 'school'),
        (None, 'School'),
        (None, 'yes'),
        ('', 'school'),
    ]
    clasificaciones = []
    elementos = []
    for amenity, building in casos:
        cls = clasificar_valores(amenity, building)
        clasificaciones.append({
            'amenity': amenity,
            'building': building,
            'resultado': cls,
        })
        if cls is None:
            continue
        elementos.append({
            'tipo': 'nodo',
            'categoria': cls['categoria'],
            'building_school': cls['building_school'],
            'con_coordenadas': amenity is not None,
        })
    agregado = agregar(elementos)
    invariantes = (
        sum(agregado['conteos']['por_categoria'].values())
        == agregado['conteos']['elementos_educativos']
        and sum(agregado['conteos']['por_tipo'].values())
        == agregado['conteos']['elementos_educativos']
        and agregado['conteos']['con_coordenadas']
        + agregado['conteos']['sin_coordenadas']
        == agregado['conteos']['elementos_educativos']
        and agregado['conteos']['con_building_school']
        == agregado['conteos']['building_school']['con_amenity_educativa']
        and agregado['conteos']['building_school']['total']
        == agregado['conteos']['building_school']['con_amenity_educativa']
        + agregado['conteos']['building_school']['sin_amenity_educativa']
    )
    return {
        'esquema': ESQUEMA,
        'categorias': list(CATEGORIAS),
        'etiquetas_leidas': list(ETIQUETAS_LEIDAS),
        'normalizacion': {
            'school': normalizar_categoria('school'),
            'kindergarten': normalizar_categoria('kindergarten'),
            'college': normalizar_categoria('college'),
            'university': normalizar_categoria('university'),
            'mayusculas': normalizar_categoria('School'),
            'compuesto': normalizar_categoria('school;kindergarten'),
            'ajeno': normalizar_categoria('library'),
            'vacio': normalizar_categoria(' '),
            'building_school': es_building_school('school'),
            'building_otro': es_building_school('yes'),
        },
        'clasificaciones': clasificaciones,
        'agregado': agregado,
        'invariantes': bool(invariantes),
    }


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'autoprueba':
        print(json.dumps(_autoprueba(), ensure_ascii=False, sort_keys=True))
    else:
        raise SystemExit('Uso: python nucleo.py autoprueba')
