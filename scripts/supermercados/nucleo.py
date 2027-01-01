#!/usr/bin/env python3
"""Funciones puras del conteo de supermercados y tiendas de conveniencia.

Solo biblioteca estándar. Se usan desde informe.py y se prueban con
`python nucleo.py autoprueba`.

Reglas de privacidad y honestidad:
- Para clasificar se consultan shop, name y brand; addr:street y addr:housenumber
  solo se leen para saber si están presentes, nunca su texto.
- No se consultan teléfonos, correos, webs, operator, horarios ni otros contactos.
  Las coordenadas se usan en memoria para conteos y candidatos a duplicado, pero no
  se publican individualmente ni se guardan identificadores de OpenStreetMap.
- La salida es solo de agregados: no se publica ninguna ficha por tienda ni nombres
  de tiendas independientes, no se inventan ni confirman sucursales y no se afirma
  que una tienda esté abierta o cerrada.
"""
import json
import math
import re
import sys
import unicodedata

ESQUEMA = 1
RADIO_TIERRA_M = 6371008.8
RADIO_DUPLICADO_M = 50.0
CELDA_GRADO = 0.001
ETIQUETAS_LEIDAS = ('shop', 'name', 'brand', 'addr:street', 'addr:housenumber')
FORMATOS = ('supermarket', 'convenience', 'wholesale', 'department_store', 'general')

# Catálogo explícito. Parte de las marcas nombradas en el issue 174 y añade
# Surtimax como categoría adicional (nombrada en el issue 87, no en el 174) y
# subformatos explícitos de Ara, Carulla y Éxito. Los alias son formas de nombre
# listadas aquí; no se adivina la marca por parecido y ninguna entrada confirma
# que existan sucursales.
CATALOGO = (
    # Cadenas nacionales.
    {'id': 'd1', 'nombre': 'D1', 'grupo': 'nacional', 'historica': False,
     'alias': ('D1', 'Tiendas D1', 'Tienda D1', 'Supermercado D1', 'Supermercados D1')},
    {'id': 'ara', 'nombre': 'Ara', 'grupo': 'nacional', 'historica': False,
     'alias': ('Ara', 'Tiendas Ara', 'Tienda Ara', 'Supermercado Ara', 'Supermercados Ara',
               'Ara Express')},
    {'id': 'oxxo', 'nombre': 'Oxxo', 'grupo': 'nacional', 'historica': False,
     'alias': ('Oxxo',)},
    {'id': 'olimpica', 'nombre': 'Olímpica', 'grupo': 'nacional', 'historica': False,
     'alias': ('Olímpica', 'Olimpica', 'Supermercado Olímpica', 'Supermercado Olimpica',
               'Supermercados Olímpica', 'Supermercados Olimpica')},
    {'id': 'isimo', 'nombre': 'Ísimo', 'grupo': 'nacional', 'historica': False,
     'alias': ('Ísimo', 'Isimo', 'Tiendas Ísimo', 'Tiendas Isimo',
               'Supermercado Ísimo', 'Supermercado Isimo')},
    # Éxito Express y Éxito Vecino son subformatos explícitos de la cadena.
    {'id': 'exito', 'nombre': 'Éxito', 'grupo': 'nacional', 'historica': False,
     'alias': ('Éxito', 'Exito', 'Almacenes Éxito', 'Almacenes Exito',
               'Supermercado Éxito', 'Supermercado Exito',
               'Éxito Express', 'Exito Express', 'Éxito Vecino', 'Exito Vecino')},
    {'id': 'carulla', 'nombre': 'Carulla', 'grupo': 'nacional', 'historica': False,
     'alias': ('Carulla', 'Carulla Express')},
    {'id': 'jumbo', 'nombre': 'Jumbo', 'grupo': 'nacional', 'historica': False,
     'alias': ('Jumbo',)},
    {'id': 'metro', 'nombre': 'Metro', 'grupo': 'nacional', 'historica': False,
     'alias': ('Metro',)},
    {'id': 'surtimax', 'nombre': 'Surtimax', 'grupo': 'nacional', 'historica': False,
     'alias': ('Surtimax', 'Surti Max', 'SurtiMax', 'Supermercado Surtimax')},
    {'id': 'surtimayorista', 'nombre': 'Surtimayorista', 'grupo': 'nacional', 'historica': False,
     'alias': ('Surtimayorista', 'Surti Mayorista')},
    {'id': 'super_inter', 'nombre': 'Super Inter', 'grupo': 'nacional', 'historica': False,
     'alias': ('Super Inter', 'Súper Ínter', 'SuperInter')},
    {'id': 'alkosto', 'nombre': 'Alkosto', 'grupo': 'nacional', 'historica': False,
     'alias': ('Alkosto',)},
    {'id': 'makro', 'nombre': 'Makro', 'grupo': 'nacional', 'historica': False,
     'alias': ('Makro',)},
    {'id': 'pricesmart', 'nombre': 'PriceSmart', 'grupo': 'nacional', 'historica': False,
     'alias': ('PriceSmart',)},
    # Cadenas regionales nombradas en el issue 174.
    {'id': 'canaveral', 'nombre': 'Cañaveral', 'grupo': 'regional', 'historica': False,
     'alias': ('Cañaveral', 'Canaveral', 'Supermercado Cañaveral', 'Supermercado Canaveral')},
    {'id': 'mercamio', 'nombre': 'Mercamío', 'grupo': 'regional', 'historica': False,
     'alias': ('Mercamío', 'Mercamio')},
    {'id': 'la_montana', 'nombre': 'La Montaña', 'grupo': 'regional', 'historica': False,
     'alias': ('La Montaña', 'La Montana', 'Supermercado La Montaña', 'Supermercado La Montana')},
    {'id': 'zapatoca', 'nombre': 'Zapatoca', 'grupo': 'regional', 'historica': False,
     'alias': ('Zapatoca', 'Mercados Zapatoca', 'Supermercado Zapatoca')},
    {'id': 'megatiendas', 'nombre': 'Megatiendas', 'grupo': 'regional', 'historica': False,
     'alias': ('Megatiendas', 'Mega Tiendas', 'MegaTiendas', 'Megatienda')},
    {'id': 'la_vaquita', 'nombre': 'La Vaquita', 'grupo': 'regional', 'historica': False,
     'alias': ('La Vaquita', 'Supermercado La Vaquita')},
    {'id': 'euro', 'nombre': 'Euro', 'grupo': 'regional', 'historica': False,
     'alias': ('Euro', 'Supermercado Euro', 'Supermercados Euro')},
    {'id': 'mercacentro', 'nombre': 'Mercacentro', 'grupo': 'regional', 'historica': False,
     'alias': ('Mercacentro', 'Supermercado Mercacentro', 'Supermercados Mercacentro')},
    {'id': 'mercaldas', 'nombre': 'Mercaldas', 'grupo': 'regional', 'historica': False,
     'alias': ('Mercaldas', 'Supermercado Mercaldas', 'Supermercados Mercaldas')},
    {'id': 'mas_x_menos', 'nombre': 'Más x Menos', 'grupo': 'regional', 'historica': False,
     'alias': ('Más x Menos', 'Mas x Menos', 'Más por Menos', 'Mas por Menos')},
    {'id': 'la_quinta', 'nombre': 'La Quinta', 'grupo': 'regional', 'historica': False,
     'alias': ('La Quinta', 'Supermercado La Quinta')},
    # Cadenas históricas o discontinuadas mencionadas en el issue 174.
    {'id': 'justo_bueno', 'nombre': 'Justo & Bueno', 'grupo': 'historica', 'historica': True,
     'alias': ('Justo & Bueno', 'Justo y Bueno', 'Justo y bueno',
               'Mercadería Justo & Bueno', 'Mercaderia Justo y Bueno',
               'Mercaderia Justo & Bueno', 'Mercadería Justo y Bueno')},
    {'id': 'colsubsidio', 'nombre': 'Colsubsidio', 'grupo': 'historica', 'historica': True,
     'alias': ('Colsubsidio', 'Mercado Colsubsidio', 'Supermercado Colsubsidio',
               'Supermercados Colsubsidio')},
)

CADENAS = {c['id']: c for c in CATALOGO}
ORDEN_CADENAS = tuple(c['id'] for c in CATALOGO)
CADENAS_ACTIVAS = tuple(c['id'] for c in CATALOGO if not c['historica'])
CADENAS_HISTORICAS = tuple(c['id'] for c in CATALOGO if c['historica'])


def normalizar(texto):
    """Minúsculas, sin tildes, con & como y, solo letras, números y espacios simples."""
    if texto is None:
        return ''
    s = unicodedata.normalize('NFKD', str(texto))
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace('&', ' y ')
    s = re.sub(r'[^a-z0-9]+', ' ', s)
    return ' '.join(s.split())


def _construir_alias():
    alias = {}
    for cadena in CATALOGO:
        for texto in cadena['alias']:
            clave = normalizar(texto)
            if not clave:
                continue
            if clave in alias and alias[clave] != cadena['id']:
                raise ValueError('Alias repetido: %r' % texto)
            alias[clave] = cadena['id']
    return alias


_ALIAS = _construir_alias()


def alias_conocidos():
    return dict(_ALIAS)


def formato_valido(shop):
    return shop in FORMATOS


def clasificar_cadena(nombre, marca):
    """Devuelve (id de cadena o None, conflicto).

    Solo compara el texto completo normalizado con alias explícitos. Si nombre y
    marca apuntan a cadenas distintas, se marca conflicto y no se suma a ninguna.
    El operador no se usa, porque no es nombre de marca de la tienda.
    """
    c_nombre = _ALIAS.get(normalizar(nombre)) if nombre else None
    c_marca = _ALIAS.get(normalizar(marca)) if marca else None
    if c_nombre and c_marca and c_nombre != c_marca:
        return None, True
    if c_nombre or c_marca:
        return (c_nombre or c_marca), False
    return None, False


def distancia_m(lat1, lon1, lat2, lon2):
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * RADIO_TIERRA_M * math.asin(min(1.0, math.sqrt(a)))


def _celda(lon, lat):
    return (int(math.floor(lon / CELDA_GRADO)), int(math.floor(lat / CELDA_GRADO)))


def _duplicados_por_cadena(items, radio_m):
    """Cuenta grupos de elementos de la misma cadena a menos de radio_m.

    items: lista de (cadena_id, lat, lon). Solo cuenta; no devuelve posiciones.
    """
    por_cadena = {}
    for cadena_id, lat, lon in items:
        if lat is None or lon is None:
            continue
        por_cadena.setdefault(cadena_id, []).append((lat, lon))

    resultado = {}
    total_grupos = 0
    total_elementos = 0
    total_pares = 0
    for cadena_id in ORDEN_CADENAS:
        puntos = por_cadena.get(cadena_id)
        if not puntos or len(puntos) < 2:
            continue
        n = len(puntos)
        parent = list(range(n))

        def raiz(a):
            while parent[a] != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a

        def unir(a, b):
            ra, rb = raiz(a), raiz(b)
            if ra != rb:
                parent[rb] = ra

        idx = {}
        for i, (lat, lon) in enumerate(puntos):
            idx.setdefault(_celda(lon, lat), []).append(i)
        alcance = int(math.ceil(radio_m / 111320.0 / CELDA_GRADO)) + 1
        pares = 0
        for i, (lat, lon) in enumerate(puntos):
            cx, cy = _celda(lon, lat)
            for dx in range(-alcance, alcance + 1):
                for dy in range(-alcance, alcance + 1):
                    for j in idx.get((cx + dx, cy + dy), ()):
                        if j <= i:
                            continue
                        lat2, lon2 = puntos[j]
                        if distancia_m(lat, lon, lat2, lon2) <= radio_m:
                            pares += 1
                            unir(i, j)
        if not pares:
            continue
        grupos = {}
        for i in range(n):
            grupos.setdefault(raiz(i), []).append(i)
        multi = [g for g in grupos.values() if len(g) > 1]
        elementos = sum(len(g) for g in multi)
        resultado[cadena_id] = {
            'grupos': len(multi),
            'elementos': elementos,
            'exceso': elementos - len(multi),
            'pares': pares,
        }
        total_grupos += len(multi)
        total_elementos += elementos
        total_pares += pares
    return resultado, {
        'radio_m': radio_m,
        'grupos': total_grupos,
        'elementos': total_elementos,
        'exceso': total_elementos - total_grupos,
        'pares': total_pares,
        'por_cadena': resultado,
    }


def _vacio_por_formato():
    return {formato: 0 for formato in FORMATOS}


def _vacio_cadena(cadena):
    return {
        'nombre': cadena['nombre'],
        'grupo': cadena['grupo'],
        'total': 0,
        'por_formato': _vacio_por_formato(),
        'con_coordenadas': 0,
        'sin_coordenadas': 0,
        'con_calle': 0,
        'con_numero': 0,
    }


def agregar(elementos, radio_m=RADIO_DUPLICADO_M):
    """Agrega una lista de elementos reducidos a etiquetas permitidas y geometría.

    Cada elemento: {'shop', 'nombre', 'marca', 'lat', 'lon', 'calle', 'numero'}.
    No se conservan ni devuelven nombres, coordenadas ni identificadores de OSM.
    """
    cadenas = {cid: _vacio_cadena(CADENAS[cid]) for cid in CADENAS_ACTIVAS}
    historicas = {cid: _vacio_cadena(CADENAS[cid]) for cid in CADENAS_HISTORICAS}
    por_formato = _vacio_por_formato()
    total = 0
    reconocidos = 0
    conflictos = 0
    no_reconocidos = 0
    con_coordenadas = 0
    puntos_duplicado = []

    for el in elementos:
        shop = el.get('shop')
        if not formato_valido(shop):
            continue
        total += 1
        por_formato[shop] += 1
        lat = el.get('lat')
        lon = el.get('lon')
        con_punto = lat is not None and lon is not None
        if con_punto:
            con_coordenadas += 1
        cadena_id, conflicto = clasificar_cadena(el.get('nombre'), el.get('marca'))
        if conflicto:
            conflictos += 1
            continue
        if cadena_id is None:
            no_reconocidos += 1
            continue
        reconocidos += 1
        destino = historicas if CADENAS[cadena_id]['historica'] else cadenas
        fila = destino[cadena_id]
        fila['total'] += 1
        fila['por_formato'][shop] += 1
        if con_punto:
            fila['con_coordenadas'] += 1
            puntos_duplicado.append((cadena_id, lat, lon))
        else:
            fila['sin_coordenadas'] += 1
        if el.get('calle'):
            fila['con_calle'] += 1
        if el.get('numero'):
            fila['con_numero'] += 1

    por_cadena_dup, duplicados = _duplicados_por_cadena(puntos_duplicado, radio_m)
    # Añade el desglose por cadena con el mismo orden del catálogo.
    duplicados['por_cadena'] = {
        cid: por_cadena_dup[cid] for cid in ORDEN_CADENAS if cid in por_cadena_dup
    }

    return {
        'conteos': {
            'elementos': total,
            'por_formato': por_formato,
            'reconocidos': reconocidos,
            'conflictos_nombre_marca': conflictos,
            'no_reconocidos': no_reconocidos,
            'por_grupo': {
                'nacional': sum(c['total'] for c in cadenas.values() if c['grupo'] == 'nacional'),
                'regional': sum(c['total'] for c in cadenas.values() if c['grupo'] == 'regional'),
                'historica': sum(c['total'] for c in historicas.values()),
            },
            'con_coordenadas': con_coordenadas,
            'sin_coordenadas': total - con_coordenadas,
            'porcentaje_con_coordenadas': round(100.0 * con_coordenadas / total, 1) if total else None,
        },
        'cadenas': cadenas,
        'cadenas_historicas': historicas,
        'candidatos_duplicados': duplicados,
    }


def _autoprueba():
    elementos = [
        {'shop': 'supermarket', 'nombre': 'Tiendas D1', 'marca': 'D1', 'lat': 4.0, 'lon': -74.0,
         'calle': True, 'numero': True},
        {'shop': 'supermarket', 'nombre': 'D1', 'marca': None, 'lat': 4.0001, 'lon': -74.0,
         'calle': False, 'numero': False},
        {'shop': 'supermarket', 'nombre': 'Ara', 'marca': 'Éxito', 'lat': 4.1, 'lon': -74.1,
         'calle': False, 'numero': False},
        {'shop': 'convenience', 'nombre': 'Justo y Bueno', 'marca': None, 'lat': 5.0, 'lon': -75.0,
         'calle': False, 'numero': False},
    ]
    return {
        'normalizacion': {
            'exito': normalizar('  ÉXITO '),
            'justo': normalizar('Justo & Bueno'),
            'mas': normalizar('Más x Menos'),
        },
        'clasificacion': {
            'd1': clasificar_cadena('Tiendas D1', 'D1'),
            'marca': clasificar_cadena('Supermercado', 'Ara'),
            'conflicto': clasificar_cadena('Ara', 'Éxito'),
            'desconocido': clasificar_cadena('Tienda Rosa', None),
            'operador_no_cuenta': clasificar_cadena('Tienda', None),
            'regional': clasificar_cadena('Mercados Zapatoca', None),
            'historica': clasificar_cadena('Justo y Bueno', None),
        },
        'alias': len(_ALIAS),
        'agregado': agregar(elementos),
    }


def main(argv):
    if len(argv) >= 2 and argv[1] == 'autoprueba':
        print(json.dumps(_autoprueba(), ensure_ascii=False, sort_keys=True))
        return 0
    raise SystemExit('Uso: nucleo.py autoprueba')


if __name__ == '__main__':
    sys.exit(main(sys.argv))
