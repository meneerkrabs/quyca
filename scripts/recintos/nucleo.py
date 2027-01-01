#!/usr/bin/env python3
"""Funciones puras del análisis de tourism=zoo y tourism=aquarium.

Solo se usa la biblioteca estándar. Las funciones se llaman desde informe.py y
se prueban con `python nucleo.py autoprueba` y con
`python nucleo.py fixture ARCHIVO.json o -`. La lista blanca de lectura es
tourism, zoo y aquarium; en relaciones se lee además type y la estructura de
miembros. Nunca se leen ni publican nombres, contactos, especies, horarios,
coordenadas individuales ni identificadores.

Las reglas de papel (parque o recinto candidato) y las bandas de área son
decisiones explícitas del análisis, no una verdad de campo. Los márgenes se
publican con radios y umbrales alternativos.
"""
import json
import math
import sys

ESQUEMA = 1
RADIO_TIERRA_M = 6371008.8
ETIQUETAS = ('tourism', 'zoo', 'aquarium')
ETIQUETAS_ESTRUCTURA_RELACION = ('type',)
CLASES_SUBTIPO = ('recinto', 'parque', 'otro', 'sin_subtipo')
RECINTOS = ('enclosure', 'aviary', 'reptile', 'butterfly')
PARQUES = ('wildlife_park', 'petting_zoo')
BANDAS_AREA = ('sin_poligono', 'menos_1000', '1000_a_10000', '10000_a_100000', '100000_o_mas')
UMBRALES_AREA_M2 = (500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000)
AREA_MEDIANO_M2 = 10000.0
AREA_GRANDE_M2 = 100000.0
RADIOS_GRUPO_M = (100, 250, 500)
RADIO_BASE_M = 250
ROLES = (
    'recinto_explicito',
    'parque_explicito',
    'parque_por_contencion',
    'parque_por_tamano',
    'poligono_solapado',
    'recinto_por_contencion',
    'recinto_por_grupo',
    'poligono_mediano',
    'poligono_pequeno',
    'punto_suelto',
    'sin_geometria',
)
CLASES_PAPEL = ('parque_candidato', 'recinto_candidato', 'indeterminado', 'sin_geometria')
ROLES_A_CLASE = {
    'recinto_explicito': 'recinto_candidato',
    'parque_explicito': 'parque_candidato',
    'parque_por_contencion': 'parque_candidato',
    'parque_por_tamano': 'parque_candidato',
    'poligono_solapado': 'indeterminado',
    'recinto_por_contencion': 'recinto_candidato',
    'recinto_por_grupo': 'recinto_candidato',
    'poligono_mediano': 'indeterminado',
    'poligono_pequeno': 'indeterminado',
    'punto_suelto': 'indeterminado',
    'sin_geometria': 'sin_geometria',
}


def valor(v):
    """Normaliza una etiqueta: minúsculas, sin espacios sobrantes."""
    if v is None:
        return None
    v = ' '.join(str(v).strip().lower().split())
    return v or None


def etiquetas_permitidas(leer):
    """Lee solo las etiquetas de la lista blanca, sin recorrer el resto."""
    return {clave: leer(clave) for clave in ETIQUETAS}


def clasificar_candidato(tags):
    """Devuelve tourism y su subtipo explícito si el objeto es zoo o aquarium."""
    tourism = valor(tags.get('tourism'))
    if tourism not in ('zoo', 'aquarium'):
        return None
    return {'tourism': tourism, 'subtipo': valor(tags.get(tourism))}


def clasificar_subtipo(subtipo):
    s = valor(subtipo)
    if s is None:
        return 'sin_subtipo'
    if s in RECINTOS:
        return 'recinto'
    if s in PARQUES:
        return 'parque'
    return 'otro'


def banda_area(area):
    if area is None or area <= 0:
        return 'sin_poligono'
    if area < 1000.0:
        return 'menos_1000'
    if area < 10000.0:
        return '1000_a_10000'
    if area < 100000.0:
        return '10000_a_100000'
    return '100000_o_mas'


def distancia_m(lat1, lon1, lat2, lon2):
    """Distancia ortodrómica en metros entre dos puntos en grados."""
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * RADIO_TIERRA_M * math.asin(min(1.0, math.sqrt(a)))


def _puntos_anillo(anillo):
    pts = list(anillo or [])
    if len(pts) >= 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    return pts


def area_anillo_m2(anillo):
    """Área planar de un anillo en metros con proyección local equirectangular."""
    pts = _puntos_anillo(anillo)
    if len(pts) < 3:
        return 0.0
    lat0 = sum(float(p[1]) for p in pts) / len(pts)
    lon0 = sum(float(p[0]) for p in pts) / len(pts)
    metros_lat = math.radians(1.0) * RADIO_TIERRA_M
    metros_lon = metros_lat * math.cos(math.radians(lat0))
    xy = [((float(p[0]) - lon0) * metros_lon, (float(p[1]) - lat0) * metros_lat) for p in pts]
    doble = 0.0
    for i in range(len(xy)):
        x1, y1 = xy[i]
        x2, y2 = xy[(i + 1) % len(xy)]
        doble += x1 * y2 - x2 * y1
    return abs(doble) / 2.0


def area_anillos_m2(anillos):
    """Suma de áreas de anillos exteriores; los huecos no se restan."""
    return sum(area_anillo_m2(anillo) for anillo in (anillos or []))


def centroide_anillos(anillos):
    """Centroide de área ponderado de los anillos exteriores; si no hay área, media.

    Cada anillo se traslada a coordenadas locales restando su primer punto y el
    resultado se vuelve a sumar. Con grados absolutos (lon -74, lat 4) los
    productos cruzados rondan 300 y cancelan en cifras de 1e-9, así que un
    anillo de 5 m salía decenas de metros desviado y un anillo degenerado daba
    un centroide arbitrario.
    """
    total = 0.0
    sumx = 0.0
    sumy = 0.0
    for anillo in anillos or []:
        pts = _puntos_anillo(anillo)
        if len(pts) < 3:
            continue
        ox = float(pts[0][0])
        oy = float(pts[0][1])
        area = 0.0
        cx = 0.0
        cy = 0.0
        for i in range(len(pts)):
            x1 = float(pts[i][0]) - ox
            y1 = float(pts[i][1]) - oy
            x2 = float(pts[(i + 1) % len(pts)][0]) - ox
            y2 = float(pts[(i + 1) % len(pts)][1]) - oy
            cruce = x1 * y2 - x2 * y1
            area += cruce
            cx += (x1 + x2) * cruce
            cy += (y1 + y2) * cruce
        area *= 0.5
        if abs(area) < 1e-18:
            continue
        cx = ox + cx / (6.0 * area)
        cy = oy + cy / (6.0 * area)
        peso = abs(area)
        total += peso
        sumx += cx * peso
        sumy += cy * peso
    if total > 1e-18:
        return (sumx / total, sumy / total)
    # Sin área utilizable: media de los puntos sin contar dos veces el cierre.
    puntos = [p for anillo in (anillos or []) for p in _puntos_anillo(anillo)]
    if not puntos:
        return None
    return (sum(float(p[0]) for p in puntos) / len(puntos), sum(float(p[1]) for p in puntos) / len(puntos))


def bbox_anillos(anillos):
    xs = [float(p[0]) for anillo in (anillos or []) for p in anillo]
    ys = [float(p[1]) for anillo in (anillos or []) for p in anillo]
    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


def punto_en_anillo(lon, lat, anillo):
    """Ray casting con borde incluido como dentro."""
    pts = list(anillo or [])
    if len(pts) < 3:
        return False
    if pts[0] != pts[-1]:
        pts.append(pts[0])
    dentro = False
    for i in range(len(pts) - 1):
        x1, y1 = float(pts[i][0]), float(pts[i][1])
        x2, y2 = float(pts[i + 1][0]), float(pts[i + 1][1])
        dx = x2 - x1
        dy = y2 - y1
        if abs(dx * (lat - y1) - dy * (lon - x1)) <= 1e-12:
            if min(x1, x2) - 1e-12 <= lon <= max(x1, x2) + 1e-12 and min(y1, y2) - 1e-12 <= lat <= max(y1, y2) + 1e-12:
                return True
        if (y1 > lat) != (y2 > lat):
            cruce = x1 + (lat - y1) * dx / dy
            if lon < cruce:
                dentro = not dentro
    return dentro


def punto_en_poligono(lon, lat, anillos):
    """Los anillos guardados son exteriores; los huecos no se descuentan."""
    return any(punto_en_anillo(lon, lat, anillo) for anillo in (anillos or []))


def coser_anillos(segmentos):
    """Une cadenas de referencias o puntos en anillos cerrados."""
    pendientes = [list(s) for s in (segmentos or []) if s]
    anillos = []
    while pendientes:
        actual = pendientes.pop(0)
        avance = True
        while actual[0] != actual[-1] and avance:
            avance = False
            for i, seg in enumerate(pendientes):
                if seg[0] == actual[-1]:
                    actual.extend(seg[1:])
                    pendientes.pop(i)
                    avance = True
                    break
                if seg[-1] == actual[-1]:
                    actual.extend(reversed(seg[:-1]))
                    pendientes.pop(i)
                    avance = True
                    break
                if seg[-1] == actual[0]:
                    actual = seg[:-1] + actual
                    pendientes.pop(i)
                    avance = True
                    break
                if seg[0] == actual[0]:
                    actual = list(reversed(seg[1:])) + actual
                    pendientes.pop(i)
                    avance = True
                    break
        if len(actual) >= 4 and actual[0] == actual[-1]:
            anillos.append(actual)
    return anillos


def _preparar(features):
    prep = []
    for f in features:
        tipo = f.get('tipo') or 'node'
        tourism = valor(f.get('tourism'))
        subtipo = valor(f.get('subtipo'))
        anillos = f.get('anillos') or []
        area = area_anillos_m2(anillos) if anillos else 0.0
        con_poligono = bool(anillos) and area > 0.0
        rep = None
        if con_poligono:
            rep = centroide_anillos(anillos)
        if rep is None and f.get('lat') is not None and f.get('lon') is not None:
            rep = (float(f.get('lon')), float(f.get('lat')))
        bbox = bbox_anillos(anillos) if con_poligono else None
        prep.append({
            'tipo': tipo,
            'tourism': tourism,
            'subtipo': subtipo,
            'clase_subtipo': clasificar_subtipo(subtipo),
            'type': valor(f.get('type')),
            'anillos': anillos,
            'bbox': bbox,
            'con_poligono': con_poligono,
            'area_m2': area if con_poligono else 0.0,
            'rep': rep,
        })
    return prep


def _contencion(prep):
    dentro = set()
    contiene = set()
    pares = []
    por_tipo = {}
    for j in range(len(prep)):
        if not prep[j]['con_poligono'] or prep[j]['bbox'] is None:
            continue
        minx, miny, maxx, maxy = prep[j]['bbox']
        for i in range(len(prep)):
            if i == j or prep[i]['rep'] is None:
                continue
            lon, lat = prep[i]['rep']
            if not (minx <= lon <= maxx and miny <= lat <= maxy):
                continue
            if punto_en_poligono(lon, lat, prep[j]['anillos']):
                dentro.add(i)
                contiene.add(j)
                pares.append((i, j))
                clave = '%s_%s' % (prep[j]['tipo'], prep[i]['tipo'])
                por_tipo[clave] = por_tipo.get(clave, 0) + 1
    return {
        'pares_dirigidos': len(pares),
        'elementos_dentro_de_otro': len(dentro),
        'elementos_que_contienen': len(contiene),
        'elementos_en_ambos': len(dentro & contiene),
        'pares_por_tipo': {k: por_tipo[k] for k in sorted(por_tipo)},
        'dentro': dentro,
        'contiene': contiene,
        'lista': pares,
    }


def _grupos(prep, relaciones_grupo, radio, pares_contencion):
    n = len(prep)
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

    pares = {}

    def marcar(i, j, criterio):
        if i == j:
            return
        clave = (i, j) if i < j else (j, i)
        registro = pares.setdefault(clave, {'proximidad': False, 'contencion': False, 'relacion': False})
        registro[criterio] = True
        unir(i, j)

    for i, j in pares_contencion:
        marcar(i, j, 'contencion')

    for grupo in relaciones_grupo or []:
        miembros = sorted(set(int(x) for x in grupo if isinstance(x, int) and 0 <= x < n))
        for a in range(len(miembros)):
            for b in range(a + 1, len(miembros)):
                marcar(miembros[a], miembros[b], 'relacion')

    for i in range(n):
        if prep[i]['rep'] is None:
            continue
        for j in range(i + 1, n):
            if prep[j]['rep'] is None:
                continue
            if distancia_m(prep[i]['rep'][1], prep[i]['rep'][0], prep[j]['rep'][1], prep[j]['rep'][0]) <= radio:
                marcar(i, j, 'proximidad')

    componentes = {}
    for i in range(n):
        componentes.setdefault(raiz(i), []).append(i)
    multi = [c for c in componentes.values() if len(c) > 1]
    en_grupo = set(i for c in multi for i in c)
    tamanos = {}
    for c in multi:
        clave = str(len(c))
        tamanos[clave] = tamanos.get(clave, 0) + 1
    ordenados = {k: tamanos[k] for k in sorted(tamanos, key=int)}
    proximidad = sum(1 for r in pares.values() if r['proximidad'])
    contencion = sum(1 for r in pares.values() if r['contencion'])
    relacion = sum(1 for r in pares.values() if r['relacion'])
    return {
        'radio_m': radio,
        'pares': len(pares),
        'pares_por_proximidad': proximidad,
        'pares_por_contencion': contencion,
        'pares_por_relacion_explicita': relacion,
        'grupos': len(multi),
        'elementos_en_grupos': len(en_grupo),
        'exceso': len(en_grupo) - len(multi),
        'sitios_candidatos': n - len(en_grupo) + len(multi),
        'tamanos': ordenados,
        'en_grupo': en_grupo,
    }


def _rol_elemento(p, i, dentro, contiene, en_grupo):
    if p['rep'] is None:
        return 'sin_geometria'
    if p['clase_subtipo'] == 'recinto':
        return 'recinto_explicito'
    if p['clase_subtipo'] == 'parque':
        return 'parque_explicito'
    if i in contiene:
        if i in dentro:
            return 'poligono_solapado'
        return 'parque_por_contencion'
    if p['con_poligono'] and p['area_m2'] >= AREA_GRANDE_M2:
        return 'parque_por_tamano'
    if i in dentro:
        return 'recinto_por_contencion'
    if i in en_grupo and (not p['con_poligono'] or p['area_m2'] < AREA_MEDIANO_M2):
        return 'recinto_por_grupo'
    if p['con_poligono'] and p['area_m2'] >= AREA_MEDIANO_M2:
        return 'poligono_mediano'
    if p['con_poligono']:
        return 'poligono_pequeno'
    return 'punto_suelto'


def _roles(prep, contencion, en_grupo):
    roles = []
    cuenta = {rol: 0 for rol in ROLES}
    for i, p in enumerate(prep):
        rol = _rol_elemento(p, i, contencion['dentro'], contencion['contiene'], en_grupo)
        roles.append(rol)
        cuenta[rol] += 1
    return roles, cuenta


def _clases(roles):
    clases = {clase: 0 for clase in CLASES_PAPEL}
    for rol in roles:
        clases[ROLES_A_CLASE[rol]] += 1
    return clases


def agregar(features, relaciones_grupo=None):
    """Agrega una lista de candidatos ya reducidos a etiquetas y geometría."""
    prep = _preparar(features)
    n = len(prep)

    por_tipo = {'node': 0, 'way': 0, 'relation': 0}
    por_turismo = {'zoo': 0, 'aquarium': 0}
    por_tipo_y_turismo = {
        'zoo': {'node': 0, 'way': 0, 'relation': 0},
        'aquarium': {'node': 0, 'way': 0, 'relation': 0},
    }
    por_subtipo_zoo = {}
    por_subtipo_aquarium = {}
    por_clase_subtipo = {clase: 0 for clase in CLASES_SUBTIPO}
    con_poligono = 0
    sin_geometria = 0
    area_bandas = {banda: 0 for banda in BANDAS_AREA}
    area_sensibilidad = {str(t): 0 for t in UMBRALES_AREA_M2}
    candidatas_osm = 0
    relacion_por_type = {}

    for p in prep:
        if p['tipo'] in por_tipo:
            por_tipo[p['tipo']] += 1
        if p['tourism'] in por_turismo:
            por_turismo[p['tourism']] += 1
            if p['tipo'] in por_tipo_y_turismo[p['tourism']]:
                por_tipo_y_turismo[p['tourism']][p['tipo']] += 1
        clave_sub = p['subtipo'] if p['subtipo'] is not None else '(sin subtipo)'
        if p['clase_subtipo'] == 'otro':
            clave_sub = 'otro'
        if p['tourism'] == 'zoo':
            por_subtipo_zoo[clave_sub] = por_subtipo_zoo.get(clave_sub, 0) + 1
        elif p['tourism'] == 'aquarium':
            por_subtipo_aquarium[clave_sub] = por_subtipo_aquarium.get(clave_sub, 0) + 1
        por_clase_subtipo[p['clase_subtipo']] += 1
        if p['con_poligono']:
            con_poligono += 1
            area_bandas[banda_area(p['area_m2'])] += 1
            for t in UMBRALES_AREA_M2:
                if p['area_m2'] < t:
                    area_sensibilidad[str(t)] += 1
        else:
            area_bandas['sin_poligono'] += 1
        if p['rep'] is None:
            sin_geometria += 1
        if p['tipo'] == 'relation':
            candidatas_osm += 1
            clave_type = p['type'] if p['type'] is not None else '(sin type)'
            relacion_por_type[clave_type] = relacion_por_type.get(clave_type, 0) + 1

    contencion = _contencion(prep)
    pares_contencion = [(min(i, j), max(i, j)) for i, j in contencion['lista']]

    relaciones = []
    for grupo in relaciones_grupo or []:
        miembros = sorted(set(int(x) for x in grupo if isinstance(x, int) and 0 <= x < n))
        if miembros:
            relaciones.append(miembros)
    miembros_totales = set(i for g in relaciones for i in g)
    multi_rel = [g for g in relaciones if len(g) >= 2]
    agrupados_rel = set(i for g in multi_rel for i in g)
    relaciones_resumen = {
        'candidatas_osm': candidatas_osm,
        'por_type': {k: relacion_por_type[k] for k in sorted(relacion_por_type)},
        'relaciones_con_miembros_candidatos': len(relaciones),
        'candidatos_miembro_de_relacion': len(miembros_totales),
        'relaciones_que_agrupan_varios_candidatos': len(multi_rel),
        'candidatos_agrupados_por_relacion': len(agrupados_rel),
    }

    grupos_por_radio = {}
    grupos_internos = {}
    for radio in RADIOS_GRUPO_M:
        g = _grupos(prep, relaciones, radio, pares_contencion)
        grupos_internos[radio] = g['en_grupo']
        grupos_por_radio[str(radio)] = {k: v for k, v in g.items() if k != 'en_grupo'}

    roles_por_radio = {}
    clases_por_radio = {}
    base_roles = None
    for radio in RADIOS_GRUPO_M:
        roles, cuenta = _roles(prep, contencion, grupos_internos[radio])
        roles_por_radio[str(radio)] = cuenta
        clases_por_radio[str(radio)] = _clases(roles)
        if radio == RADIO_BASE_M:
            base_roles = roles

    if base_roles is None:
        base_roles, _ = _roles(prep, contencion, grupos_internos[RADIO_BASE_M])
    por_turismo_base = {}
    for tourism in ('zoo', 'aquarium'):
        cuenta = {clase: 0 for clase in CLASES_PAPEL}
        for i, p in enumerate(prep):
            if p['tourism'] != tourism:
                continue
            cuenta[ROLES_A_CLASE[base_roles[i]]] += 1
        por_turismo_base[tourism] = cuenta

    return {
        'conteos': {
            'total': n,
            'por_tipo': por_tipo,
            'por_turismo': por_turismo,
            'por_tipo_y_turismo': por_tipo_y_turismo,
            'por_subtipo_zoo': {k: por_subtipo_zoo[k] for k in sorted(por_subtipo_zoo)},
            'por_subtipo_aquarium': {k: por_subtipo_aquarium[k] for k in sorted(por_subtipo_aquarium)},
            'por_clase_subtipo': por_clase_subtipo,
        },
        'geometria': {
            'con_poligono': con_poligono,
            'sin_poligono_con_punto': n - con_poligono - sin_geometria,
            'sin_geometria': sin_geometria,
            'area_bandas': area_bandas,
            'area_sensibilidad_m2': area_sensibilidad,
        },
        'contencion': {
            'pares_dirigidos': contencion['pares_dirigidos'],
            'elementos_dentro_de_otro': contencion['elementos_dentro_de_otro'],
            'elementos_que_contienen': contencion['elementos_que_contienen'],
            'elementos_en_ambos': contencion['elementos_en_ambos'],
            'pares_por_tipo': contencion['pares_por_tipo'],
        },
        'relaciones': relaciones_resumen,
        'grupos': {
            'radio_base_m': RADIO_BASE_M,
            'radios_m': list(RADIOS_GRUPO_M),
            'por_radio': grupos_por_radio,
            'nota': 'Componentes conexas de candidatos por relación explícita, contención del punto representativo o proximidad de puntos representativos dentro del radio. Los pares son no dirigidos y únicos; un par con contención mutua cuenta una vez. Es una lista de candidatos para revisión, no una confirmación de que sean el mismo sitio.',
        },
        'papel': {
            'roles': list(ROLES),
            'por_radio': roles_por_radio,
            'clases_por_radio': clases_por_radio,
            'clases_por_turismo_base': por_turismo_base,
        },
    }


def _cuadrado_metros(lon0, lat0, lado):
    """Cuadrado cerrado de lado en metros centrado en (lon0, lat0), en grados."""
    medio = (lado / 2.0) / (math.radians(1.0) * RADIO_TIERRA_M)
    dlon = medio / math.cos(math.radians(lat0))
    return [
        [lon0 - dlon, lat0 - medio],
        [lon0 + dlon, lat0 - medio],
        [lon0 + dlon, lat0 + medio],
        [lon0 - dlon, lat0 + medio],
        [lon0 - dlon, lat0 - medio],
    ]


def _autoprueba():
    cuadrado = [
        [-74.10, 4.60],
        [-74.09, 4.60],
        [-74.09, 4.61],
        [-74.10, 4.61],
        [-74.10, 4.60],
    ]
    tags_demo = {'tourism': 'zoo', 'zoo': 'Enclosure', 'aquarium': None, 'name': 'No leer'}
    # Regresión: un cuadrado de 5 m en longitud colombiana y una copia desplazada
    # deben tener el centro en su centro geométrico. Con grados absolutos el
    # centroide del cuadrado pequeño se desviaba decenas de metros y un anillo
    # degenerado daba un centroide arbitrario.
    lon0, lat0 = -74.0, 4.6
    desplazamiento = (74.0, 10.0)
    pequeno = _cuadrado_metros(lon0, lat0, 5.0)
    copia = [[p[0] + desplazamiento[0], p[1] + desplazamiento[1]] for p in pequeno]
    centro_pequeno = centroide_anillos([pequeno])
    centro_copia = centroide_anillos([copia])
    degenerado = [pequeno[0], [lon0, lat0], pequeno[2], pequeno[0]]
    centro_degenerado = centroide_anillos([degenerado])
    return {
        'centroide': {
            'error_5m_m': distancia_m(centro_pequeno[1], centro_pequeno[0], lat0, lon0),
            'error_copia_m': distancia_m(
                centro_copia[1], centro_copia[0],
                lat0 + desplazamiento[1], lon0 + desplazamiento[0]),
            'error_degenerado_m': distancia_m(centro_degenerado[1], centro_degenerado[0], lat0, lon0),
            'desplazamiento': list(desplazamiento),
            'latitud_copia': lat0 + desplazamiento[1],
            'latitud_original': lat0,
            'lado_m': 5.0,
            'area_5m_m2': area_anillos_m2([pequeno]),
            'area_copia_m2': area_anillos_m2([copia]),
            'area_degenerado_m2': area_anillos_m2([degenerado]),
        },
        'subtipo': {
            'enclosure': clasificar_subtipo('enclosure'),
            'aviary': clasificar_subtipo('aviary'),
            'reptile': clasificar_subtipo('reptile'),
            'butterfly': clasificar_subtipo('butterfly'),
            'wildlife_park': clasificar_subtipo('wildlife_park'),
            'petting_zoo': clasificar_subtipo('petting_zoo'),
            'raro': clasificar_subtipo('raro'),
            'none': clasificar_subtipo(None),
        },
        'bandas': {
            'none': banda_area(None),
            'cero': banda_area(0),
            'menos_1000': banda_area(999),
            'borde_1000': banda_area(1000),
            'menos_10000': banda_area(9999),
            'borde_10000': banda_area(10000),
            'menos_100000': banda_area(99999),
            'borde_100000': banda_area(100000),
        },
        'poligono': {
            'centro_dentro': punto_en_poligono(-74.095, 4.605, [cuadrado]),
            'fuera': punto_en_poligono(-74.11, 4.605, [cuadrado]),
            'borde': punto_en_poligono(-74.10, 4.605, [cuadrado]),
        },
        'lista_blanca': etiquetas_permitidas(tags_demo.get),
        'etiquetas_permitidas': sorted(ETIQUETAS),
        'area_cuadrado_m2': area_anillos_m2([cuadrado]),
        'candidato': clasificar_candidato({'tourism': 'zoo', 'zoo': 'Enclosure'}),
        'no_candidato': clasificar_candidato({'tourism': 'attraction'}),
        'coser': coser_anillos([[1, 2], [2, 3], [3, 4], [4, 1]]),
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
        if isinstance(doc, dict):
            features = doc.get('features', [])
            relaciones = doc.get('relaciones', [])
        else:
            features = doc
            relaciones = []
        print(json.dumps(agregar(features, relaciones), ensure_ascii=False, sort_keys=True))
        return 0
    raise SystemExit('Uso: nucleo.py autoprueba | fixture ARCHIVO.json')


if __name__ == '__main__':
    sys.exit(main(sys.argv))
