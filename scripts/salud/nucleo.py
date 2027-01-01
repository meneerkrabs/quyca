#!/usr/bin/env python3
"""Funciones puras del conteo agregado de equipamientos de salud.

Solo biblioteca estándar. Se usan desde informe.py y se prueban con
`python nucleo.py autoprueba`.

Reglas de privacidad y honestidad:
- Solo se leen las claves amenity y healthcare. No se leen nombres, contactos,
  direcciones, horarios, operadores ni otros campos.
- No se publican identificadores, coordenadas ni posiciones individuales. Las
  coordenadas solo se usan en memoria para contar si un elemento tiene geometría
  con ubicación disponible.
- La salida es solo de agregados nacionales. No se afirma que un centro exista,
  esté abierto, preste servicio o acepte pacientes, y no se emite ningún tipo de
  consejo sanitario.
- Cada elemento de OpenStreetMap se cuenta una sola vez aunque tenga amenity y
  healthcare. El solapamiento se informa aparte y no se suma dos veces.
"""
import json
import sys

ESQUEMA = 1
CATEGORIAS = ('hospital', 'clinic', 'doctors', 'pharmacy', 'health_post')
# La clave healthcare usa el valor singular doctor; se reconoce como alias
# explícito de la categoría doctors. No se adivinan otras variantes.
ALIAS_HEALTHCARE = {'doctor': 'doctors'}
ETIQUETAS_LEIDAS = ('amenity', 'healthcare')
TIPOS = ('nodo', 'via', 'relacion')


def normalizar_categoria(clave, valor):
    """Devuelve la categoría normalizada o None.

    Solo coincidencia literal con las categorías listadas. En healthcare se
    acepta el alias explícito doctor -> doctors. No se deduce por parecido ni
    se separan valores compuestos.
    """
    if valor is None:
        return None
    texto = str(valor).strip()
    if not texto:
        return None
    if clave == 'healthcare' and texto in ALIAS_HEALTHCARE:
        return ALIAS_HEALTHCARE[texto]
    if texto in CATEGORIAS:
        return texto
    return None


def clasificar_valores(amenity, healthcare):
    """Clasifica un elemento a partir de sus dos etiquetas de salud.

    Devuelve None si ninguna clave corresponde a una categoría seleccionada.
    Si ambas claves apuntan a categorías distintas devuelve un conflicto y la
    categoría queda en None. Si ambas coinciden, marca solapamiento de la misma
    categoría. El elemento siempre representa un solo objeto.
    """
    cat_amenity = normalizar_categoria('amenity', amenity)
    cat_healthcare = normalizar_categoria('healthcare', healthcare)
    if cat_amenity is None and cat_healthcare is None:
        return None
    if cat_amenity is not None and cat_healthcare is not None and cat_amenity != cat_healthcare:
        return {
            'categoria': None,
            'conflicto': True,
            'cat_amenity': cat_amenity,
            'cat_healthcare': cat_healthcare,
            'par': cat_amenity + '|' + cat_healthcare,
        }
    categoria = cat_amenity or cat_healthcare
    return {
        'categoria': categoria,
        'conflicto': False,
        'cat_amenity': cat_amenity,
        'cat_healthcare': cat_healthcare,
        'par': None,
    }


def _porcentaje(parte, total):
    if not total:
        return 0.0
    return round(100.0 * parte / total, 1)


def agregar(elementos):
    """Calcula los agregados a partir de una lista de elementos ya clasificados.

    Cada entrada de elementos debe incluir tipo, categoria, conflicto, par,
    cat_amenity, cat_healthcare y con_coordenadas. La lista representa objetos
    de OpenStreetMap distintos; cada entrada se cuenta una sola vez.
    """
    por_categoria = {c: 0 for c in CATEGORIAS}
    categorias = {}
    for categoria in CATEGORIAS:
        categorias[categoria] = {
            'total': 0,
            'por_tipo': {t: 0 for t in TIPOS},
            'con_coordenadas': 0,
            'sin_coordenadas': 0,
            'con_amenity': 0,
            'con_healthcare': 0,
            'solapamiento_misma_categoria': 0,
        }

    por_tipo = {t: 0 for t in TIPOS}
    con_coordenadas = 0
    sin_coordenadas = 0
    con_amenity = 0
    con_healthcare = 0
    ambas_claves = 0
    solapamiento_misma = 0
    conflictos = 0
    conflicto_por_par = {}
    por_clave_amenity = {c: 0 for c in CATEGORIAS}
    por_clave_healthcare = {c: 0 for c in CATEGORIAS}

    for el in elementos:
        tipo = el['tipo']
        if tipo not in por_tipo:
            raise ValueError('Tipo de elemento desconocido: %r' % (tipo,))
        por_tipo[tipo] += 1
        if el.get('con_coordenadas'):
            con_coordenadas += 1
        else:
            sin_coordenadas += 1

        cat_a = el.get('cat_amenity')
        cat_h = el.get('cat_healthcare')
        if cat_a is not None:
            con_amenity += 1
            por_clave_amenity[cat_a] += 1
        if cat_h is not None:
            con_healthcare += 1
            por_clave_healthcare[cat_h] += 1
        if cat_a is not None and cat_h is not None:
            ambas_claves += 1

        if el.get('conflicto'):
            conflictos += 1
            par = el.get('par') or (str(cat_a) + '|' + str(cat_h))
            conflicto_por_par[par] = conflicto_por_par.get(par, 0) + 1
            continue

        categoria = el.get('categoria')
        if categoria not in categorias:
            raise ValueError('Categoría desconocida: %r' % (categoria,))
        fila = categorias[categoria]
        por_categoria[categoria] += 1
        fila['total'] += 1
        fila['por_tipo'][tipo] += 1
        if el.get('con_coordenadas'):
            fila['con_coordenadas'] += 1
        else:
            fila['sin_coordenadas'] += 1
        if cat_a == categoria:
            fila['con_amenity'] += 1
        if cat_h == categoria:
            fila['con_healthcare'] += 1
        if cat_a == categoria and cat_h == categoria:
            fila['solapamiento_misma_categoria'] += 1
            solapamiento_misma += 1

    total = len(elementos)
    clasificados = sum(por_categoria.values())
    if clasificados + conflictos != total:
        raise ValueError('Los clasificados y los conflictos no cuadran con el total')
    if con_coordenadas + sin_coordenadas != total:
        raise ValueError('Las coordenadas agregadas no cuadran con el total')
    if con_amenity + con_healthcare != total + ambas_claves:
        raise ValueError('El solapamiento de claves no cuadra')
    if ambas_claves != solapamiento_misma + conflictos:
        raise ValueError('El solapamiento de claves no cuadra con mismos y conflictos')

    pares = []
    for par in sorted(conflicto_por_par, key=lambda p: (-conflicto_por_par[p], p)):
        amenity, healthcare = par.split('|', 1)
        pares.append({
            'amenity': amenity,
            'healthcare': healthcare,
            'elementos': conflicto_por_par[par],
        })

    conteos = {
        'elementos': total,
        'clasificados': clasificados,
        'conflictos_entre_claves': conflictos,
        'por_categoria': por_categoria,
        'por_tipo': por_tipo,
        'con_coordenadas': con_coordenadas,
        'sin_coordenadas': sin_coordenadas,
        'porcentaje_con_coordenadas': _porcentaje(con_coordenadas, total),
        'cobertura_claves': {
            'con_amenity': con_amenity,
            'con_healthcare': con_healthcare,
            'solo_amenity': con_amenity - ambas_claves,
            'solo_healthcare': con_healthcare - ambas_claves,
            'ambas_claves': ambas_claves,
            'solapamiento_misma_categoria': solapamiento_misma,
            'conflicto_categorias': conflictos,
        },
        'por_clave': {
            'nota': ('Cuenta cada valor reconocido de cada clave por separado. '
                     'No son elementos únicos: un elemento con amenity y healthcare '
                     'suma una vez en cada clave.'),
            'amenity': {'total': con_amenity, 'por_categoria': por_clave_amenity},
            'healthcare': {'total': con_healthcare, 'por_categoria': por_clave_healthcare},
        },
    }

    return {
        'conteos': conteos,
        'categorias': categorias,
        'conflictos': {
            'total': conflictos,
            'por_par': pares,
            'nota': ('Cada conflicto es un elemento con amenity y healthcare que '
                     'apuntan a categorías distintas. Se cuenta una vez en el total '
                     'de elementos y no se suma a ninguna categoría.'),
        },
    }


def _autoprueba():
    casos = [
        ('hospital', None),
        ('hospital', 'hospital'),
        ('pharmacy', 'pharmacy'),
        ('doctors', 'doctor'),
        ('doctors', None),
        ('clinic', 'hospital'),
        ('clinic', 'health_post'),
        ('pharmacy', 'hospital'),
        ('health_post', None),
        (None, 'health_post'),
        ('hospital', 'yes'),
        ('dentist', None),
        ('pharmacy;hospital', None),
        (None, 'farmacia'),
    ]
    clasificaciones = []
    elementos = []
    for amenity, healthcare in casos:
        cls = clasificar_valores(amenity, healthcare)
        clasificaciones.append({
            'amenity': amenity,
            'healthcare': healthcare,
            'resultado': cls,
        })
        if cls is None:
            continue
        elementos.append({
            'tipo': 'nodo',
            'categoria': cls['categoria'],
            'conflicto': cls['conflicto'],
            'par': cls['par'],
            'cat_amenity': cls['cat_amenity'],
            'cat_healthcare': cls['cat_healthcare'],
            'con_coordenadas': amenity != 'health_post',
        })
    return {
        'esquema': ESQUEMA,
        'categorias': list(CATEGORIAS),
        'alias_healthcare': dict(ALIAS_HEALTHCARE),
        'normalizacion': {
            'doctor': normalizar_categoria('healthcare', 'doctor'),
            'doctors': normalizar_categoria('healthcare', 'doctors'),
            'hospital': normalizar_categoria('amenity', 'hospital'),
            'farmacia': normalizar_categoria('healthcare', 'farmacia'),
            'compuesto': normalizar_categoria('amenity', 'pharmacy;hospital'),
            'vacio': normalizar_categoria('amenity', ' '),
        },
        'clasificaciones': clasificaciones,
        'agregado': agregar(elementos),
    }


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'autoprueba':
        print(json.dumps(_autoprueba(), ensure_ascii=False, sort_keys=True))
    else:
        raise SystemExit('Uso: python nucleo.py autoprueba')
