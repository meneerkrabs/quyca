#!/usr/bin/env python3
"""Funciones puras del conteo de estadios y canchas de todos los deportes.

Solo biblioteca estándar. Se usan desde informe.py y se prueban con
`python nucleo.py autoprueba` y con `python nucleo.py fixture ARCHIVO`.
Nunca se conservan nombres, clubes, contactos ni otras etiquetas: la lista
blanca de lectura es leisure, sport y capacity.
"""
import json
import math
import re
import statistics
import sys

ESQUEMA = 1
RADIO_TIERRA_M = 6371008.8
ETIQUETAS_LEIDAS = ('leisure', 'sport', 'capacity')
TOKENS_FUTBOL = ('soccer', 'football', 'futbol', 'fútbol')
CLASES_DEPORTE = ('futbol', 'desconocido', 'otros')
RADIO_DUPLICADO_ESTADIO_M = 50.0
RADIO_DUPLICADO_CANCHA_M = 10.0
RADIO_ESTADIO_NODO_M = 150.0
CELDA_GRADO = 0.002


def etiquetas_permitidas(leer):
    """Devuelve solo las etiquetas de la lista blanca, sin recorrer el resto."""
    return {clave: leer(clave) for clave in ETIQUETAS_LEIDAS}


def tokens_deporte(valor):
    if valor is None:
        return []
    partes = re.split(r'[;,]', str(valor).strip().lower())
    return [p.strip() for p in partes if p.strip()]


def clasificar_deporte(valor):
    """Devuelve (clase, mixto).

    futbol: algún token explícito de fútbol (soccer, football, futbol, fútbol).
    desconocido: sin sport o con sport vacío.
    otros: sport presente, sin ningún token explícito de fútbol.
    mixto: fútbol acompañado de otros deportes en la misma etiqueta.
    """
    tokens = tokens_deporte(valor)
    if not tokens:
        return 'desconocido', False
    if any(t in TOKENS_FUTBOL for t in tokens):
        return 'futbol', any(t not in TOKENS_FUTBOL for t in tokens)
    return 'otros', False


def clasificar_capacidad(valor):
    """Devuelve (estado, entero o None). Solo acepta un entero positivo estricto."""
    if valor is None:
        return 'ausente', None
    texto = str(valor).strip()
    if not texto:
        return 'ausente', None
    if re.fullmatch(r'[0-9]+', texto):
        numero = int(texto)
        if numero > 0:
            return 'valida', numero
    return 'invalida', None


def distancia_m(lat1, lon1, lat2, lon2):
    """Distancia ortodrómica en metros entre dos puntos en grados."""
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * RADIO_TIERRA_M * math.asin(min(1.0, math.sqrt(a)))


def centroide_anillos(anillos):
    """Centroide de área ponderado de los anillos exteriores; si no hay área, media.

    Cada anillo se calcula respecto a un origen local (su primer punto) y el
    resultado se vuelve a trasladar. Con lon -74 y lat 4 en bruto, los productos
    x1*y2 del algoritmo del zapato se cancelan y el centroide de un edificio de
    20 m se desplaza metros; con el origen local el error es de redondeo.
    """
    total = 0.0
    sumx = 0.0
    sumy = 0.0
    for anillo in anillos or []:
        if len(anillo) < 3:
            continue
        pts = anillo[:-1] if anillo[0] == anillo[-1] else list(anillo)
        ox, oy = pts[0]
        area = 0.0
        cx = 0.0
        cy = 0.0
        for i in range(len(pts)):
            x1, y1 = pts[i][0] - ox, pts[i][1] - oy
            x2, y2 = pts[(i + 1) % len(pts)][0] - ox, pts[(i + 1) % len(pts)][1] - oy
            cruce = x1 * y2 - x2 * y1
            area += cruce
            cx += (x1 + x2) * cruce
            cy += (y1 + y2) * cruce
        area *= 0.5
        if abs(area) < 1e-18:
            continue
        cx = cx / (6.0 * area) + ox
        cy = cy / (6.0 * area) + oy
        peso = abs(area)
        total += peso
        sumx += cx * peso
        sumy += cy * peso
    if total > 1e-18:
        return (sumx / total, sumy / total)
    puntos = [p for anillo in (anillos or []) for p in anillo]
    if not puntos:
        return None
    return (sum(p[0] for p in puntos) / len(puntos), sum(p[1] for p in puntos) / len(puntos))


def punto_en_anillo(lon, lat, anillo):
    if len(anillo) < 3:
        return False
    pts = list(anillo)
    if pts[0] != pts[-1]:
        pts.append(pts[0])
    dentro = False
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        dx = x2 - x1
        dy = y2 - y1
        # Borde incluido como dentro.
        if abs(dx * (lat - y1) - dy * (lon - x1)) <= 1e-12:
            if min(x1, x2) - 1e-12 <= lon <= max(x1, x2) + 1e-12 and min(y1, y2) - 1e-12 <= lat <= max(y1, y2) + 1e-12:
                return True
        if (y1 > lat) != (y2 > lat):
            cruce = x1 + (lat - y1) * dx / dy
            if lon < cruce:
                dentro = not dentro
    return dentro


def punto_en_poligono(lon, lat, anillos):
    """Los anillos guardados son exteriores; los huecos no se usan a propósito."""
    return any(punto_en_anillo(lon, lat, anillo) for anillo in (anillos or []))


def bbox_anillos(anillos):
    xs = [p[0] for anillo in (anillos or []) for p in anillo]
    ys = [p[1] for anillo in (anillos or []) for p in anillo]
    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


def _celda(lon, lat):
    return (int(math.floor(lon / CELDA_GRADO)), int(math.floor(lat / CELDA_GRADO)))


def _indice(items):
    idx = {}
    for i, item in enumerate(items):
        if item['rep'] is None:
            continue
        idx.setdefault(_celda(item['rep'][0], item['rep'][1]), []).append(i)
    return idx


def _candidatos_bbox(idx, items, bbox):
    if bbox is None:
        return []
    minx, miny, maxx, maxy = bbox
    c0 = _celda(minx, miny)
    c1 = _celda(maxx, maxy)
    vistos = []
    for cx in range(c0[0], c1[0] + 1):
        for cy in range(c0[1], c1[1] + 1):
            for i in idx.get((cx, cy), ()):
                p = items[i]['rep']
                if p is None:
                    continue
                if minx <= p[0] <= maxx and miny <= p[1] <= maxy:
                    vistos.append(i)
    return vistos


def _candidatos_radio(idx, items, rep, radio_m):
    lon, lat = rep
    alcance = int(math.ceil(radio_m / 111320.0 / CELDA_GRADO)) + 1
    cx, cy = _celda(lon, lat)
    salida = []
    for dx in range(-alcance, alcance + 1):
        for dy in range(-alcance, alcance + 1):
            for i in idx.get((cx + dx, cy + dy), ()):
                salida.append(i)
    return salida


def _preparar(features):
    prep = []
    for f in features:
        tipo = f.get('tipo')
        osm = f.get('osm')
        anillos = f.get('anillos') or []
        rep = None
        if anillos:
            rep = centroide_anillos(anillos)
        if rep is None:
            lat = f.get('lat')
            lon = f.get('lon')
            if lat is not None and lon is not None:
                rep = (float(lon), float(lat))
        clase, mixto = clasificar_deporte(f.get('sport'))
        if tipo == 'estadio':
            cap_estado, cap_valor = clasificar_capacidad(f.get('capacity'))
        else:
            cap_estado, cap_valor = None, None
        prep.append({
            'tipo': tipo,
            'osm': osm,
            'clase': clase,
            'mixto': mixto,
            'cap_estado': cap_estado,
            'cap_valor': cap_valor,
            'anillos': anillos,
            'bbox': bbox_anillos(anillos),
            'rep': rep,
        })
    return prep


def _duplicados(items, radio):
    parent = list(range(len(items)))

    def raiz(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def unir(a, b):
        ra, rb = raiz(a), raiz(b)
        if ra != rb:
            parent[rb] = ra

    idx = _indice(items)
    pares = set()
    por_prox = set()
    por_cont = set()
    for i, a in enumerate(items):
        if a['rep'] is None:
            continue
        for j in _candidatos_radio(idx, items, a['rep'], radio):
            if j <= i:
                continue
            b = items[j]
            if b['rep'] is None:
                continue
            d = distancia_m(a['rep'][1], a['rep'][0], b['rep'][1], b['rep'][0])
            if d <= radio:
                par = (i, j)
                pares.add(par)
                por_prox.add(par)
        if a['anillos'] and a['bbox'] is not None:
            for j in _candidatos_bbox(idx, items, a['bbox']):
                if j == i:
                    continue
                b = items[j]
                if b['rep'] is None:
                    continue
                if punto_en_poligono(b['rep'][0], b['rep'][1], a['anillos']):
                    par = (min(i, j), max(i, j))
                    pares.add(par)
                    por_cont.add(par)
    for i, j in pares:
        unir(i, j)
    grupos = {}
    for i in range(len(items)):
        grupos.setdefault(raiz(i), []).append(i)
    grupos_multi = [g for g in grupos.values() if len(g) > 1]
    en_grupo = set(i for g in grupos_multi for i in g)
    return {
        'grupos': len(grupos_multi),
        'elementos': len(en_grupo),
        'exceso': len(en_grupo) - len(grupos_multi),
        'pares': len(pares),
        'pares_por_proximidad': len(por_prox),
        'pares_por_contencion': len(por_cont),
        'radio_m': radio,
        'en_grupo': en_grupo,
    }


def _por_deporte(items):
    conteo = {clase: 0 for clase in CLASES_DEPORTE}
    for item in items:
        conteo[item['clase']] += 1
    return conteo


def agregar(features):
    """Agrega una lista de elementos ya reducidos a tipo, osm, sport, capacity y geometría."""
    prep = _preparar(features)
    estadios = [p for p in prep if p['tipo'] == 'estadio']
    canchas = [p for p in prep if p['tipo'] == 'cancha']

    conteos = {}
    for nombre, items in (('estadios', estadios), ('canchas', canchas)):
        por_elemento = {'node': 0, 'way': 0, 'relation': 0}
        for item in items:
            if item['osm'] in por_elemento:
                por_elemento[item['osm']] += 1
        conteos[nombre] = {
            'total': len(items),
            'por_elemento': por_elemento,
            'por_deporte': _por_deporte(items),
            'futbol_con_otros_deportes': sum(1 for i in items if i['clase'] == 'futbol' and i['mixto']),
            'sin_geometria': sum(1 for i in items if i['rep'] is None),
        }

    cap = {'valida': 0, 'ausente': 0, 'invalida': 0}
    valores = []
    for item in estadios:
        cap[item['cap_estado']] += 1
        if item['cap_valor'] is not None:
            valores.append(item['cap_valor'])
    valores.sort()
    capacidad = {
        'valida': cap['valida'],
        'ausente': cap['ausente'],
        'invalida': cap['invalida'],
        'min': valores[0] if valores else None,
        'max': valores[-1] if valores else None,
        'mediana': statistics.median(valores) if valores else None,
    }

    dup_est = _duplicados(estadios, RADIO_DUPLICADO_ESTADIO_M)
    dup_can = _duplicados(canchas, RADIO_DUPLICADO_CANCHA_M)
    dup_est_pub = {k: v for k, v in dup_est.items() if k != 'en_grupo'}
    dup_can_pub = {k: v for k, v in dup_can.items() if k != 'en_grupo'}

    idx_canchas = _indice(canchas)
    dentro = set()
    estadios_con_canchas = set()
    estadios_poligono = 0
    for s_idx, est in enumerate(estadios):
        if not est['anillos'] or est['bbox'] is None:
            continue
        estadios_poligono += 1
        for p_idx in _candidatos_bbox(idx_canchas, canchas, est['bbox']):
            cancha = canchas[p_idx]
            if cancha['rep'] is None:
                continue
            if punto_en_poligono(cancha['rep'][0], cancha['rep'][1], est['anillos']):
                dentro.add(p_idx)
                estadios_con_canchas.add(s_idx)

    cerca_nodo = set()
    estadios_nodo = 0
    for est in estadios:
        if est['osm'] != 'node' or est['rep'] is None:
            continue
        estadios_nodo += 1
        for p_idx in _candidatos_radio(idx_canchas, canchas, est['rep'], RADIO_ESTADIO_NODO_M):
            if p_idx in dentro:
                continue
            cancha = canchas[p_idx]
            if cancha['rep'] is None:
                continue
            d = distancia_m(est['rep'][1], est['rep'][0], cancha['rep'][1], cancha['rep'][0])
            if d <= RADIO_ESTADIO_NODO_M:
                cerca_nodo.add(p_idx)

    espacial = {
        'canchas_dentro_de_estadio': {
            'total': len(dentro),
            'por_deporte': _por_deporte([canchas[i] for i in sorted(dentro)]),
            'estadios_con_canchas': len(estadios_con_canchas),
            'estadios_con_poligono': estadios_poligono,
            'que_tambien_son_duplicado_de_cancha': len(dentro & dup_can['en_grupo']),
        },
        'canchas_cerca_de_estadio_nodo': {
            'radio_m': RADIO_ESTADIO_NODO_M,
            'total': len(cerca_nodo),
            'por_deporte': _por_deporte([canchas[i] for i in sorted(cerca_nodo)]),
            'estadios_nodo': estadios_nodo,
        },
        'posibles_duplicados': {
            'estadios': dup_est_pub,
            'canchas': dup_can_pub,
        },
        'sin_geometria': {
            'estadios': conteos['estadios']['sin_geometria'],
            'canchas': conteos['canchas']['sin_geometria'],
        },
    }

    return {
        'conteos': conteos,
        'capacidad': capacidad,
        'espacial': espacial,
    }


def _autoprueba():
    cuadrado = [[-74.10, 4.60], [-74.09, 4.60], [-74.09, 4.61], [-74.10, 4.61], [-74.10, 4.60]]
    dentro = [[-74.0955, 4.6045], [-74.0945, 4.6045], [-74.0945, 4.6055], [-74.0955, 4.6055], [-74.0955, 4.6045]]
    features = [
        {'tipo': 'estadio', 'osm': 'way', 'sport': 'soccer', 'capacity': '45000', 'anillos': [cuadrado]},
        {'tipo': 'estadio', 'osm': 'node', 'sport': None, 'capacity': 'abc',
         'lat': 4.605, 'lon': -74.095},
        {'tipo': 'cancha', 'osm': 'node', 'sport': 'soccer', 'lat': 4.605, 'lon': -74.095},
        {'tipo': 'cancha', 'osm': 'way', 'sport': 'futbol', 'anillos': [dentro]},
    ]
    resultado = agregar(features)
    # Edificios pequeños (1 unidad = 0.0001 grados, unos 11 m) y la misma figura
    # trasladada, para comprobar la estabilidad del centroide de área.
    u = 0.0001
    lon0, lat0 = -74.1, 4.6
    rectangulo_pequeno = [[lon0 - u, lat0 - 0.5 * u], [lon0 + u, lat0 - 0.5 * u], [lon0 + u, lat0 + 0.5 * u],
                          [lon0 - u, lat0 + 0.5 * u], [lon0 - u, lat0 - 0.5 * u]]

    def ele(lon, lat, escala):
        return [[lon, lat], [lon + 2 * escala * u, lat], [lon + 2 * escala * u, lat + escala * u],
                [lon + escala * u, lat + escala * u], [lon + escala * u, lat + 2 * escala * u],
                [lon, lat + 2 * escala * u], [lon, lat]]

    ele_pequeno = ele(lon0, lat0, 1.0)
    traslado = (-20.0, 10.0)
    ele_trasladada = [[p[0] + traslado[0], p[1] + traslado[1]] for p in ele_pequeno]
    ele_grande = ele(lon0 + 6 * u, lat0, 2.0)
    return {
        'centroide': {
            'rectangulo_pequeno': centroide_anillos([rectangulo_pequeno]),
            'ele_pequeno': centroide_anillos([ele_pequeno]),
            'ele_trasladada': centroide_anillos([ele_trasladada]),
            'ele_dos_anillos': centroide_anillos([ele_pequeno, ele_grande]),
            'sin_area': centroide_anillos([[[lon0, lat0], [lon0 + u, lat0], [lon0 + 2 * u, lat0]]]),
            'vacio': centroide_anillos([]),
        },
        'clases': {
            'soccer': clasificar_deporte('soccer'),
            'football': clasificar_deporte('football'),
            'futbol': clasificar_deporte('futbol'),
            'fútbol': clasificar_deporte('fútbol'),
            'mixto': clasificar_deporte('soccer;athletics'),
            'futsal': clasificar_deporte('futsal'),
            'vacio': clasificar_deporte('  '),
            'none': clasificar_deporte(None),
        },
        'capacidad': {
            'valida': clasificar_capacidad('45000'),
            'ausente': clasificar_capacidad(None),
            'vacia': clasificar_capacidad(' '),
            'invalida': clasificar_capacidad('40.000'),
            'cero': clasificar_capacidad('0'),
        },
        'poligono': {
            'centro_dentro': punto_en_poligono(-74.095, 4.605, [cuadrado]),
            'fuera': punto_en_poligono(-74.11, 4.605, [cuadrado]),
            'borde': punto_en_poligono(-74.10, 4.605, [cuadrado]),
        },
        'lista_blanca': etiquetas_permitidas({'leisure': 'pitch', 'sport': 'soccer', 'name': 'x', 'capacity': '100'}.get),
        'resultado': resultado,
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
