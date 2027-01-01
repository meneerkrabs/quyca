#!/usr/bin/env python3
"""Funciones puras del conteo de restaurantes, cafés, comida rápida y panaderías.

Solo biblioteca estándar. Se usan desde informe.py y se prueban con
`python nucleo.py autoprueba`.

Reglas de privacidad y honestidad:
- Se leen solo amenity, shop y cuisine.
- No se leen ni publican nombres, marcas, operadores, direcciones, teléfonos,
  correos, webs, horarios, identificadores ni coordenadas individuales.
- La salida es solo de agregados: no se guarda ninguna ficha por lugar, no se
  infieren sucursales, cadenas ni estado de apertura o cierre.
"""
import json
import math
import re
import sys
import unicodedata

ESQUEMA = 1
RADIO_TIERRA_M = 6371008.8
CATEGORIAS = ('restaurant', 'cafe', 'fast_food', 'bakery')
CONDICIONES = {
    'restaurant': ('amenity', 'restaurant'),
    'cafe': ('amenity', 'cafe'),
    'fast_food': ('amenity', 'fast_food'),
    'bakery': ('shop', 'bakery'),
}
ETIQUETAS_LEIDAS = ('amenity', 'shop', 'cuisine')
TOP_VALORES_CUISINE = 20


def normalizar_cuisine(texto):
    """Minúsculas, sin tildes, guion bajo como espacio y espacios simples."""
    if texto is None:
        return ''
    s = unicodedata.normalize('NFKD', str(texto))
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace('_', ' ')
    s = re.sub(r'\s+', ' ', s)
    return s.strip()


def tokenizar_cuisine(texto):
    """Separa por punto y coma, normaliza y quita tokens vacíos o repetidos."""
    if not texto:
        return []
    valores = set()
    for parte in str(texto).split(';'):
        valor = normalizar_cuisine(parte)
        if valor:
            valores.add(valor)
    return sorted(valores)


def categorias_de(elemento):
    """Devuelve las categorías aplicables en el orden fijo de CATEGORIAS."""
    amenity = elemento.get('amenity')
    shop = elemento.get('shop')
    halladas = []
    for categoria in CATEGORIAS:
        clave, valor = CONDICIONES[categoria]
        actual = amenity if clave == 'amenity' else shop
        if actual == valor:
            halladas.append(categoria)
    return tuple(halladas)


def distancia_m(lat1, lon1, lat2, lon2):
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * RADIO_TIERRA_M * math.asin(min(1.0, math.sqrt(a)))


def _porcentaje(parte, total):
    return round(100.0 * parte / total, 1) if total else None


def _orden_combinacion(combinacion):
    return (len(combinacion), tuple(CATEGORIAS.index(c) for c in combinacion))


def _pares_vacios():
    pares = {}
    for i, a in enumerate(CATEGORIAS):
        for b in CATEGORIAS[i + 1:]:
            pares['%s+%s' % (a, b)] = 0
    return pares


def _vacio_cuisine_categoria():
    return {'total': 0, 'con_cuisine': 0}


def agregar(elementos):
    """Agrega una lista de elementos reducidos a amenity, shop, cuisine y tipo.

    Cada elemento: {'amenity', 'shop', 'cuisine', 'tipo', 'lat', 'lon'}.
    Las coordenadas solo se usan en memoria para contar cuántos tienen punto
    representativo. No se conservan ni devuelven nombres, marcas, contactos,
    identificadores ni coordenadas.
    """
    total = 0
    por_categoria = {categoria: 0 for categoria in CATEGORIAS}
    combinaciones = {}
    pares = _pares_vacios()
    cuisine_categoria = {categoria: _vacio_cuisine_categoria() for categoria in CATEGORIAS}
    tokens = {}
    con_cuisine = 0
    varios_valores = 0
    por_tipo = {'node': 0, 'way': 0, 'relation': 0}
    con_coordenadas = 0

    for el in elementos:
        categorias = categorias_de(el)
        if not categorias:
            continue
        total += 1
        combinaciones[categorias] = combinaciones.get(categorias, 0) + 1
        for categoria in categorias:
            por_categoria[categoria] += 1
            cuisine_categoria[categoria]['total'] += 1
        for i, a in enumerate(CATEGORIAS):
            if a not in categorias:
                continue
            for b in CATEGORIAS[i + 1:]:
                if b in categorias:
                    pares['%s+%s' % (a, b)] += 1
        tipo = el.get('tipo')
        if tipo in por_tipo:
            por_tipo[tipo] += 1
        if el.get('lat') is not None and el.get('lon') is not None:
            con_coordenadas += 1
        valores = tokenizar_cuisine(el.get('cuisine'))
        if valores:
            con_cuisine += 1
            for categoria in categorias:
                cuisine_categoria[categoria]['con_cuisine'] += 1
            if len(valores) > 1:
                varios_valores += 1
            for valor in valores:
                tokens[valor] = tokens.get(valor, 0) + 1

    sin_cuisine = total - con_cuisine
    ordenadas = sorted(combinaciones.items(), key=lambda par: _orden_combinacion(par[0]))
    lista_combinaciones = [
        {'categorias': list(combo), 'elementos': cantidad}
        for combo, cantidad in ordenadas
    ]
    solapadas = [
        {'categorias': list(combo), 'elementos': cantidad}
        for combo, cantidad in ordenadas if len(combo) > 1
    ]
    elementos_solapados = sum(item['elementos'] for item in solapadas)
    frecuentes = sorted(tokens.items(), key=lambda par: (-par[1], par[0]))[:TOP_VALORES_CUISINE]
    por_categoria_cuisine = {}
    for categoria in CATEGORIAS:
        datos = cuisine_categoria[categoria]
        por_categoria_cuisine[categoria] = {
            'total': datos['total'],
            'con_cuisine': datos['con_cuisine'],
            'sin_cuisine': datos['total'] - datos['con_cuisine'],
            'porcentaje_con_cuisine': _porcentaje(datos['con_cuisine'], datos['total']),
        }

    return {
        'conteos': {
            'elementos': total,
            'por_categoria': por_categoria,
            'suma_categorias': sum(por_categoria.values()),
            'elementos_en_solapamiento': elementos_solapados,
            'elementos_una_categoria': total - elementos_solapados,
            'por_tipo': por_tipo,
            'con_coordenadas': con_coordenadas,
            'sin_coordenadas': total - con_coordenadas,
            'porcentaje_con_coordenadas': _porcentaje(con_coordenadas, total),
        },
        'combinaciones': lista_combinaciones,
        'solapamiento': {
            'elementos': elementos_solapados,
            'combinaciones': solapadas,
            'pares': pares,
        },
        'cuisine': {
            'elementos_con_cuisine': con_cuisine,
            'elementos_sin_cuisine': sin_cuisine,
            'porcentaje_con_cuisine': _porcentaje(con_cuisine, total),
            'por_categoria': por_categoria_cuisine,
            'valores_distintos': len(tokens),
            'etiquetas_con_varios_valores': varios_valores,
            'valores_frecuentes': [
                {'valor': valor, 'elementos': cantidad} for valor, cantidad in frecuentes
            ],
        },
    }


def _autoprueba():
    elementos = [
        {'amenity': 'restaurant', 'shop': None, 'cuisine': 'Colombian;Regional',
         'tipo': 'node', 'lat': 4.0, 'lon': -74.0},
        {'amenity': 'cafe', 'shop': 'bakery', 'cuisine': 'coffee_shop',
         'tipo': 'node', 'lat': 4.0001, 'lon': -74.0001},
        {'amenity': 'fast_food', 'shop': None, 'cuisine': None, 'tipo': 'way'},
        {'amenity': 'bar', 'shop': None, 'cuisine': 'tapas', 'tipo': 'node',
         'lat': 4.1, 'lon': -74.1},
    ]
    return {
        'normalizacion': {
            'colombiana': normalizar_cuisine('  Colombiana '),
            'cafe': normalizar_cuisine('Coffee_Shop'),
            'espacios': normalizar_cuisine('Fast   Food'),
        },
        'categorias': {
            'restaurante': list(categorias_de({'amenity': 'restaurant'})),
            'cafe_bakery': list(categorias_de({'amenity': 'cafe', 'shop': 'bakery'})),
            'bar': list(categorias_de({'amenity': 'bar'})),
        },
        'agregado': agregar(elementos),
    }


def main(argv):
    if len(argv) >= 2 and argv[1] == 'autoprueba':
        print(json.dumps(_autoprueba(), ensure_ascii=False, sort_keys=True))
        return 0
    raise SystemExit('Uso: nucleo.py autoprueba')


if __name__ == '__main__':
    sys.exit(main(sys.argv))
