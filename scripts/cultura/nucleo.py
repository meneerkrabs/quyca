#!/usr/bin/env python3
"""Funciones puras del análisis cultural. Solo biblioteca estándar.

Se usan desde informe.py y se autoprueban con `python nucleo.py autoprueba`.
Las coordenadas de MinCultura y OpenStreetMap se comparan solo en memoria;
nunca se guarda una base fusionada.
"""
import hashlib
import json
import math
import random
import re
import sys
import unicodedata

RADIO_TIERRA_M = 6371000.0
SEMILLA_MUESTRA = 1862027
N_MUESTRA = 100
RADIO_DUPLICADO_M = 50.0
RADIO_CERCA_SEDE_M = 250.0
RADIO_COINCIDENCIA_M = 150.0
RADIO_SEDE_M = 50000.0
ESQUEMA_CACHE = 1
FORMA_CANONICA = (
    'SHA256 del texto canónico de las filas consultadas: solo los campos '
    'seleccionados, nulos como cadena vacía, claves en orden alfabético, JSON '
    'compacto por fila, filas ordenadas por puntos de código Unicode y unidas '
    'con un salto de línea. Dos consultas con el mismo hash usaron las mismas filas.'
)

RE_CASA_CULTURA = re.compile(r'casa\s+de\s+(?:la\s+)?cultura\b', re.IGNORECASE)
STOPWORDS = {
    'de', 'la', 'el', 'las', 'los', 'del', 'y', 'e', 'd', 'c', 'dc',
    'distrito', 'capital', 'municipio', 'anm', 'santafe',
}

# Fixture compartida con test/cultura.test.mjs: el hash se comprueba desde los
# dos lenguajes. Contiene una columna excluida para probar que no entra.
CAMPOS_FIXTURE = ['divipola', 'latitud', 'nombre_del_lugar']
FILAS_FIXTURE = [
    {
        'tipo_lugar': 'Biblioteca', 'divipola': '05001', 'departamento': 'Antioquia',
        'municipio': 'Medellín', 'nombre_del_lugar': 'Biblioteca Ñ',
        'latitud': 6.25, 'longitud': -75.56, 'fuente': 'SIISE', 'descripci_n': 'excluida',
    },
    {
        'tipo_lugar': 'Casa de Cultura', 'divipola': '11001', 'departamento': 'Bogotá, D. C.',
        'municipio': 'Bogotá', 'nombre_del_lugar': 'Casa de la Cultura',
        'latitud': None, 'longitud': None, 'fuente': '',
    },
    {
        'tipo_lugar': 'Espacio para las Artes Escénicas', 'divipola': '11001',
        'departamento': 'Bogotá, D. C.', 'municipio': 'Bogotá',
        'nombre_del_lugar': 'Teatro Colón', 'latitud': 4.61, 'longitud': -74.07,
        'fuente': 'ARCHIVO CENTRALIZADO TEATRO',
    },
]


def distancia_m(lat1, lon1, lat2, lon2):
    """Distancia ortodrómica en metros."""
    la1, lo1 = math.radians(lat1), math.radians(lon1)
    la2, lo2 = math.radians(lat2), math.radians(lon2)
    dla = la2 - la1
    dlo = lo2 - lo1
    h = math.sin(dla / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlo / 2) ** 2
    return 2 * RADIO_TIERRA_M * math.asin(math.sqrt(min(1.0, h)))


def normalizar(texto):
    """Minúsculas, sin acentos ni signos, con espacios simples."""
    texto = unicodedata.normalize('NFKD', texto or '').encode('ascii', 'ignore').decode()
    texto = re.sub(r'[^a-zA-Z0-9]+', ' ', texto).lower()
    return ' '.join(texto.split())


def tokens_nombre(texto):
    """Palabras significativas para comparar nombres de lugares."""
    return {t for t in normalizar(texto).split() if t not in STOPWORDS}


def es_casa_cultura(nombre):
    """Reconoce el nombre genérico Casa de la Cultura en sus variantes."""
    return bool(RE_CASA_CULTURA.search(nombre or ''))


def linea_canonica(fila, campos):
    """Una fila reducida a los campos pedidos: claves ordenadas y JSON compacto."""
    obj = {}
    for c in campos:
        v = fila.get(c)
        if v is None:
            v = ''
        elif isinstance(v, float) and v.is_integer():
            v = int(v)
        obj[c] = v
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'), sort_keys=True)


def texto_canonico(filas, campos):
    """Filas canónicas ordenadas: independiente del orden y la paginación de la API."""
    return '\n'.join(sorted(linea_canonica(f, campos) for f in filas))


def sha256_texto(texto):
    return hashlib.sha256(texto.encode('utf-8')).hexdigest()


def sha256_columnas(filas, campos):
    """SHA256 de las columnas seleccionadas de todas las filas consultadas."""
    return sha256_texto(texto_canonico(filas, campos))


def sha256_archivo(ruta, bloque=1 << 20):
    """SHA256 de un archivo grande leído por bloques, sin cargarlo en RAM."""
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        while True:
            b = f.read(bloque)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def comparar_nombre(a, b):
    """'exacto' con las mismas palabras significativas, 'aproximado' por
    contención y None sin relación. Es una comparación de nombres, no una
    prueba de que dos lugares sean el mismo."""
    ta, tb = tokens_nombre(a), tokens_nombre(b)
    if not ta or not tb:
        return None
    if ta == tb:
        return 'exacto'
    if ta <= tb or tb <= ta:
        return 'aproximado'
    return None


def indexar_lugares(lugares):
    """Prepara los nodos place con sus tokens para emparejar sedes una sola vez."""
    indice = []
    for p in lugares:
        toks = tokens_nombre(p['nombre'])
        if toks:
            indice.append((toks, p))
    return indice


def emparejar_sede(toks_municipio, lat, lon, indice_lugares, radio_m=RADIO_SEDE_M, prioridad_exacta=True):
    """Busca el nodo place que sirve de sede municipal para un municipio.

    Prioridad de nombre exacto: entre los nodos a radio_m o menos del centro
    se elige el más cercante entre los de nombre exacto; solo si no hay ninguno
    se usa la contención de palabras (emparejamiento aproximado). Con
    prioridad_exacta=False se elige simplemente el más cercano de cualquier
    grado, para medir cuántas sedes cambia la regla. El nodo elegido se marca
    como ambiguo cuando había más de un candidato del mismo grado. Devuelve
    None si no hay candidatos. Es una deducción: OpenStreetMap no indica que
    el nodo sea la cabecera municipal, y un nombre exacto puede ser un homónimo.
    """
    exactas, aproximadas = [], []
    if not toks_municipio:
        return None
    radio_grados = radio_m / 111320.0 * 1.01
    cos_lat = max(0.2, math.cos(math.radians(lat)))
    for toks, p in indice_lugares:
        if abs(p['lat'] - lat) > radio_grados:
            continue
        if abs(p['lon'] - lon) > radio_grados / cos_lat:
            continue
        if toks == toks_municipio:
            grado = 'exacto'
        elif toks <= toks_municipio or toks_municipio <= toks:
            grado = 'aproximado'
        else:
            continue
        d = distancia_m(lat, lon, p['lat'], p['lon'])
        if d > radio_m:
            continue
        (exactas if grado == 'exacto' else aproximadas).append((d, p))
    if prioridad_exacta:
        elegidas = exactas or aproximadas
    else:
        elegidas = exactas + aproximadas
    if not elegidas:
        return None
    d, p = min(elegidas, key=lambda x: (x[0], x[1]['nombre']))
    exacta = any(q is p for _, q in exactas)
    return {
        'lugar': p,
        'distancia_centro_m': d,
        'emparejamiento': 'exacto' if exacta else 'aproximado',
        'candidatas_exactas': len(exactas),
        'candidatas_aproximadas': len(aproximadas),
        'ambigua': len(exactas if exacta else aproximadas) > 1,
    }


def estado_prioritario(hay_mincultura_tipo, hay_osm_tipo):
    """Estado de un lugar prioritario según el mismo tipo en ambas fuentes."""
    if hay_mincultura_tipo and hay_osm_tipo:
        return 'en_mincultura_y_openstreetmap'
    if hay_osm_tipo:
        return 'solo_en_openstreetmap'
    if hay_mincultura_tipo:
        return 'solo_en_mincultura'
    return 'sin_registro_en_las_dos_fuentes'


def distancia_minima(puntos_a, puntos_b):
    """Menor distancia entre dos listas de puntos con lat y lon; None si una está vacía."""
    if not puntos_a or not puntos_b:
        return None
    return min(
        distancia_m(a['lat'], a['lon'], b['lat'], b['lon'])
        for a in puntos_a for b in puntos_b
    )


def agrupar_por_radio(puntos, radio_m):
    """Agrupa puntos (grupo, lat, lon, carga) por proximidad dentro del grupo."""
    por_grupo = {}
    for grupo, lat, lon, carga in puntos:
        por_grupo.setdefault(grupo, []).append((lat, lon, carga))
    clusters = []
    for items in por_grupo.values():
        n = len(items)
        parent = list(range(n))

        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        for i in range(n):
            lat_i, lon_i, _ = items[i]
            for j in range(i + 1, n):
                lat_j, lon_j, _ = items[j]
                if abs(lat_i - lat_j) * 111320.0 > radio_m:
                    continue
                if distancia_m(lat_i, lon_i, lat_j, lon_j) <= radio_m:
                    ri, rj = find(i), find(j)
                    if ri != rj:
                        parent[rj] = ri
        grupos = {}
        for i, item in enumerate(items):
            grupos.setdefault(find(i), []).append(item[2])
        clusters.extend(grupos.values())
    return clusters


def resumen_clusters(clusters):
    filas = sum(len(c) for c in clusters)
    return {
        'grupos': len(clusters),
        'filas_en_grupos': filas,
        'exceso': filas - len(clusters),
        'tamano_maximo': max((len(c) for c in clusters), default=0),
    }


def intervalo_wilson(k, n, z=1.96):
    """Intervalo de confianza de Wilson para una proporción."""
    if n <= 0:
        return {'p': 0.0, 'bajo': 0.0, 'alto': 0.0, 'margen_pp': 0.0}
    p = k / n
    den = 1 + (z * z) / n
    centro = (p + (z * z) / (2 * n)) / den
    mitad = (z * math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den
    bajo = max(0.0, centro - mitad)
    alto = min(1.0, centro + mitad)
    return {
        'k': k,
        'n': n,
        'p': p,
        'bajo': bajo,
        'alto': alto,
        'margen_pp': (alto - bajo) / 2 * 100,
    }


def margen_fpc_pp(k, n, poblacion, z=1.96):
    """Semiancho de Wilson con corrección por población finita."""
    w = intervalo_wilson(k, n, z)
    if n <= 1 or poblacion <= 1 or n >= poblacion:
        factor = 0.0
    else:
        factor = math.sqrt((poblacion - n) / (poblacion - 1))
    return w['margen_pp'] * factor


def cuantil(valores, q):
    """Cuantil por rango más cercano (ceil(q*n)-1)."""
    vals = sorted(valores)
    if not vals:
        return None
    idx = max(0, min(len(vals) - 1, math.ceil(q * len(vals)) - 1))
    return vals[idx]


def mediana(valores):
    return cuantil(valores, 0.5)


def muestra_aleatoria(registros, n, semilla, clave):
    """Muestra sin reemplazo, reproducible por orden de clave y semilla."""
    ordenados = sorted(registros, key=clave)
    if n >= len(ordenados):
        return list(ordenados)
    rng = random.Random(semilla)
    indices = sorted(rng.sample(range(len(ordenados)), n))
    return [ordenados[i] for i in indices]


def coincide_nombre(a, b):
    """Compara nombres por Jaccard o contención de palabras significativas."""
    ta, tb = tokens_nombre(a), tokens_nombre(b)
    if not ta or not tb:
        return False
    if ta <= tb or tb <= ta:
        return True
    return len(ta & tb) / len(ta | tb) >= 0.5


def autoprueba():
    wilson50 = intervalo_wilson(50, 100)
    wilson0 = intervalo_wilson(0, 100)
    wilson100 = intervalo_wilson(100, 100)
    margen50 = wilson50['margen_pp']
    margen_fpc = margen_fpc_pp(50, 100, 2846)

    # Tres puntos juntos (jitter de coordenadas) y uno a más de un kilómetro.
    puntos = [
        ('A', 4.65000, -74.08000, 1),
        ('A', 4.65005, -74.08005, 2),
        ('A', 4.65010, -74.08008, 3),
        ('A', 4.66000, -74.08000, 4),
    ]
    clusters = agrupar_por_radio(puntos, 50.0)
    resumen = resumen_clusters(clusters)

    base = [{'id': i} for i in range(300)]
    m1 = muestra_aleatoria(base, 100, SEMILLA_MUESTRA, lambda x: x['id'])
    m2 = muestra_aleatoria(base, 100, SEMILLA_MUESTRA, lambda x: x['id'])
    m3 = muestra_aleatoria(base, 100, SEMILLA_MUESTRA + 1, lambda x: x['id'])
    ids1 = [x['id'] for x in m1]
    ids3 = [x['id'] for x in m3]

    positivos = [
        'Casa de la Cultura',
        'CASA DE LA CULTURA',
        'Casa de cultura municipal',
        'Teatro Casa de la Cultura Chinácota',
        'Casa de la cultura',
    ]
    negativos = ['Casa cultural', 'Casa de la cultural', 'Piscicultura', 'Centro Cultural']

    # SHA256 de las columnas seleccionadas: mismo texto y hash con el orden invertido.
    texto = texto_canonico(FILAS_FIXTURE, CAMPOS_FIXTURE)
    sha = sha256_texto(texto)
    sha_invertido = sha256_columnas(list(reversed(FILAS_FIXTURE)), CAMPOS_FIXTURE)

    # Sedes: un nodo de nombre exacto a 30 km debe ganar a uno aproximado a 1 km.
    lugares = [
        {'nombre': 'San José del Guaviare', 'lat': 2.57, 'lon': -72.65},
        {'nombre': 'San José', 'lat': 2.57 + 0.27, 'lon': -72.65},
        {'nombre': 'San Jose', 'lat': 2.60, 'lon': -72.70},
        {'nombre': 'Medellín', 'lat': 6.25, 'lon': -75.56},
    ]
    indice = indexar_lugares(lugares)
    toks = tokens_nombre('San José')
    exacto = emparejar_sede(toks, 2.57, -72.65, indice)
    aproximado = emparejar_sede(toks, 2.57, -72.65, indice, radio_m=2000.0)
    sin_prioridad = emparejar_sede(toks, 2.57, -72.65, indice, prioridad_exacta=False)
    sin = emparejar_sede(tokens_nombre('Bogotá'), 2.57, -72.65, indice)
    vacio = emparejar_sede(set(), 2.57, -72.65, indice)

    puntos_a = [{'lat': 4.0, 'lon': -74.0}]
    puntos_b = [{'lat': 4.01, 'lon': -74.0}]

    return {
        'distancia_grado_lat_m': distancia_m(0.0, 0.0, 1.0, 0.0),
        'distancia_bogota_cali_m': distancia_m(4.6533, -74.0836, 3.4516, -76.5320),
        'wilson_50_100': {'bajo': wilson50['bajo'], 'alto': wilson50['alto']},
        'wilson_0_100': {'bajo': wilson0['bajo'], 'alto': wilson0['alto']},
        'wilson_100_100': {'bajo': wilson100['bajo'], 'alto': wilson100['alto']},
        'fpc_reduce_margen': margen_fpc < margen50,
        'clusters': resumen,
        'casa_cultura': {
            'positivos_ok': all(es_casa_cultura(x) for x in positivos),
            'negativos_ok': all(not es_casa_cultura(x) for x in negativos),
        },
        'muestra': {
            'igual_semilla': ids1 == [x['id'] for x in m2],
            'distinta_semilla': ids1 != ids3,
            'todas_en_rango': len(ids1) == 100 and len(set(ids1)) == 100 and max(ids1) < 300,
            'tamano': len(ids1),
        },
        'cuantiles': {
            'p50': cuantil([3, 9], 0.5),
            'p90': cuantil([3, 9], 0.9),
        },
        'sha256': {
            'texto_canonico': texto,
            'columnas': sha,
            'independiente_del_orden': sha == sha_invertido,
            'solo_campos_pedidos': 'excluida' not in texto and 'departamento' not in texto,
        },
        'sedes': {
            'exacto_gana_sobre_aproximado': (
                exacto is not None and exacto['emparejamiento'] == 'exacto'
                and exacto['lugar']['nombre'] in ('San José', 'San Jose')
                and exacto['distancia_centro_m'] > 5000
            ),
            'exacto_elegido_ambiguo': exacto is not None and exacto['ambigua'],
            'exacto_candidatas': exacto['candidatas_exactas'] if exacto else 0,
            'aproximadas_cercanas': exacto['candidatas_aproximadas'] if exacto else 0,
            'sin_exactos_aproximado': (
                aproximado is not None and aproximado['emparejamiento'] == 'aproximado'
                and aproximado['lugar']['nombre'] == 'San José del Guaviare'
            ),
            'nombre_exacto_lejos_del_centro': exacto is not None and exacto['distancia_centro_m'] > 5000,
            'sin_candidatos': sin is None,
            'nombre_vacio': vacio is None,
            'sin_prioridad_elige_cercano': (
                sin_prioridad is not None and sin_prioridad['emparejamiento'] == 'aproximado'
                and sin_prioridad['distancia_centro_m'] < 1000
                and sin_prioridad['ambigua'] is False
            ),
            'con_prioridad_ambigua': exacto is not None and exacto['ambigua'] is True,
        },
        'prioritarios': {
            'ambos': estado_prioritario(True, True),
            'solo_min_otro_tipo_osm': estado_prioritario(True, False),
            'solo_osm': estado_prioritario(False, True),
            'ninguno': estado_prioritario(False, False),
            'distancia_nula_sin_mismo_tipo': distancia_minima(puntos_a, []) is None,
            'distancia_m': round(distancia_minima(puntos_a, puntos_b)),
        },
    }


if __name__ == '__main__':
    if len(sys.argv) != 2 or sys.argv[1] != 'autoprueba':
        print('Uso: nucleo.py autoprueba', file=sys.stderr)
        sys.exit(2)
    print(json.dumps(autoprueba(), ensure_ascii=False))
