"""Cuenta lugares de culto de Colombia a partir de un OSM PBF local, en solo lectura.

Uso:
  python scripts/culto/contar.py ARCHIVO.osm.pbf --salida informe.json [--fecha AAAA-MM-DD]

La entrada es un archivo local de OpenStreetMap (normalmente co.osm.pbf). No se consulta
la red. Se lee en streaming con pyosmium y solo se guardan los objetos con etiquetas
explicitas de culto: amenity=place_of_worship o un building de EDIFICIOS_CULTO. Para no
cargar el pais en RAM, las ubicaciones de nodos necesarias se recogen en pasadas
separadas y solo para los nodos referenciados por esos objetos.

La religion y la denominacion salen unicamente de las etiquetas religion y denomination.
Nunca se deducen de name ni de building. El nombre solo se comprueba como presencia para
contar los que faltan; su texto no se guarda ni se publica.

En la salida, los valores de religion, denomination y building solo aparecen como
categorias fijas (CATEGORIAS): valores documentados de OSM y variantes genericas de una
sola palabra. Cualquier otro valor (texto libre, nombres de organizaciones, valores
compuestos o con erratas) se agrupa en `otros` sin publicar su texto; el bloque
`categorias` dice cuantos objetos y valores distintos hay en cada grupo.

La salida contiene solo agregados nacionales. No incluye nombres, coordenadas,
identificadores de OSM ni pares concretos de posibles duplicados.

Fuente: (c) OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org
"""
import argparse
import hashlib
import json
import math
import os
import sys
from datetime import datetime, timezone

import osmium

FUENTE = 'https://www.openstreetmap.org'
LICENCIA = 'ODbL 1.0'
AUTOR = '© OpenStreetMap contributors'
ATRIBUCION = '© OpenStreetMap contributors, ODbL 1.0'

# Tipos de edificio que declaran de forma explicita un lugar de culto.
EDIFICIOS_CULTO = (
    'basilica', 'cathedral', 'chapel', 'church', 'convent', 'kingdom_hall',
    'monastery', 'mosque', 'place_of_worship', 'prayer_room', 'religious',
    'shrine', 'synagogue', 'temple',
)
EDIFICIOS_CULTO = frozenset(EDIFICIOS_CULTO)
ETIQUETAS = ['amenity', 'religion', 'denomination', 'building', 'name (solo presencia)']

# Categorias fijas que se publican. Son valores documentados de OSM para cada etiqueta y
# variantes genericas en espanol de una sola palabra; no se interpretan ni se fusionan.
# Todo valor que no este aqui se cuenta en OTROS sin publicar su texto.
RELIGION_CATEGORIAS = frozenset('''
    animism animista bahai buddhist budismo budista caodaism chinese_folk christian
    confucian cristiana cristiano cristianismo druid hindu hinduismo jain jewish judaismo
    multifaith muslim islam musulman pagan rastafarian scientologist shinto sikh
    spiritualist taoist tenrikyo traditional_african unitarian_universalist voodoo
    zoroastrian catholic catolica católica catolico católico catolicismo evangelica
    evangélica evangelico evangélico protestante adventista pentecostal mormon
    jehovahs_witness santeria espiritista other none unknown no
'''.split())
DENOMINACION_CATEGORIAS = frozenset('''
    adventist adventista anglican apostolic assembly_of_god baptist bautista calvinist
    catholic catolica católica católico christadian christian christian_community
    church_of_brethren church_of_christ church_of_god coptic congregational conservative
    covenant disciples_of_christ eastern_orthodox episcopal evangelical evangélica
    evangelica free_church greek_orthodox jehovahs_witness lutheran luterana mennonite
    menonita metodista methodist mormon new_apostolic old_catholic pentecostal
    presbyterian presbiteriano presbiteriana protestant protestante quaker
    reconstructionist reform reformed reformada roman_catholic russian_orthodox
    salvation_army seventh_day_adventist unitarian united_methodist united_reformed
    universal_life vineyard wesleyan cristiana cristiano sunni shia ibadi sufi ahmadiyya
    nondenominational theravada mahayana vajrayana zen pure_land nichiren won shaivism
    vaishnavism shaktism smartism hare_krishna other none unknown no
'''.split())
EDIFICIO_CATEGORIAS = EDIFICIOS_CULTO | frozenset('''
    yes house residential apartments garage hut roof school construction ruins terrace
    detached bungalow static_caravan houseboat shed cabin seminary gruta capilla iglesia
    parroquia santuario templo casa colegio convento monasterio other
'''.split())
CATEGORIAS = {
    'religion': RELIGION_CATEGORIAS,
    'denominacion': DENOMINACION_CATEGORIAS,
    'edificio': EDIFICIO_CATEGORIAS,
}
OTROS = 'otros'

RADIO_DUPLICADO_M = 50.0
CELDA_GRADOS = 0.001
RADIO_TIERRA_M = 6371000.0
REGLAS_EXCLUSION = ('religionDistinta', 'denominacionDistinta')


def valor(v):
    """Normaliza una etiqueta para contar: minusculas, sin espacios sobrantes."""
    if v is None:
        return None
    v = ' '.join(str(v).strip().lower().split())
    return v or None


def edificio(tags):
    v = valor(tags.get('building'))
    return None if v in (None, 'no') else v


def categoria(v, campo):
    """Categoria fija de un valor normalizado; lo desconocido va a OTROS."""
    if v is None:
        return None
    return v if v in CATEGORIAS[campo] else OTROS


def clasificar(tags):
    """Devuelve los datos del objeto si sus etiquetas explicitas lo hacen lugar de culto."""
    if not len(tags):
        return None
    amenity = valor(tags.get('amenity'))
    edif = edificio(tags)
    es_amenity = amenity == 'place_of_worship'
    es_edificio = edif in EDIFICIOS_CULTO
    if not (es_amenity or es_edificio):
        return None
    inclusion = 'ambos' if es_amenity and es_edificio else ('solo_amenity' if es_amenity else 'solo_edificio')
    return {
        'amenity': amenity,
        'religion': valor(tags.get('religion')),
        'denominacion': valor(tags.get('denomination')),
        'edificio': edif,
        'inclusion': inclusion,
        'tiene_nombre': bool((tags.get('name') or '').strip()),
    }


class PrimeraPasada(osmium.SimpleHandler):
    """Recoge objetos de culto y los nodos cuya ubicacion hace falta despues."""

    def __init__(self):
        super().__init__()
        self.objetos = {}
        self.nodos_necesarios = set()
        self.vias_de_relacion = set()

    def node(self, o):
        datos = clasificar(o.tags)
        if not datos:
            return
        datos.update({'tipo': 'nodo', 'oid': o.id, 'refs': None, 'members': None})
        self.objetos[('n', o.id)] = datos
        self.nodos_necesarios.add(o.id)

    def way(self, o):
        datos = clasificar(o.tags)
        if not datos:
            return
        refs = [n.ref for n in o.nodes]
        datos.update({'tipo': 'via', 'oid': o.id, 'refs': refs, 'members': None})
        self.objetos[('w', o.id)] = datos
        self.nodos_necesarios.update(refs)

    def relation(self, o):
        datos = clasificar(o.tags)
        if not datos:
            return
        members = [(m.type, m.ref, m.role or '') for m in o.members]
        datos.update({'tipo': 'relacion', 'oid': o.id, 'refs': None, 'members': members})
        self.objetos[('r', o.id)] = datos
        for tipo, ref, _ in members:
            if tipo == 'n':
                self.nodos_necesarios.add(ref)
            elif tipo == 'w':
                self.vias_de_relacion.add(ref)


class SegundaPasada(osmium.SimpleHandler):
    """Ubicaciones de los nodos necesarios y refs de vias que usan relaciones."""

    def __init__(self, nodos_necesarios, vias_de_relacion):
        super().__init__()
        self.nodos_necesarios = nodos_necesarios
        self.vias_de_relacion = vias_de_relacion
        self.locaciones = {}
        self.refs_vias_relacion = {}

    def node(self, o):
        if o.id not in self.nodos_necesarios:
            return
        if o.location.valid():
            self.locaciones[o.id] = (o.location.lon, o.location.lat)

    def way(self, o):
        if o.id not in self.vias_de_relacion:
            return
        self.refs_vias_relacion[o.id] = [n.ref for n in o.nodes]


class TerceraPasada(osmium.SimpleHandler):
    """Ubicaciones que faltan para nodos de vias miembro de relaciones."""

    def __init__(self, nodos_necesarios):
        super().__init__()
        self.nodos_necesarios = nodos_necesarios
        self.locaciones = {}

    def node(self, o):
        if o.id not in self.nodos_necesarios:
            return
        if o.location.valid():
            self.locaciones[o.id] = (o.location.lon, o.location.lat)


def promedio(puntos):
    if not puntos:
        return None
    return (sum(p[0] for p in puntos) / len(puntos), sum(p[1] for p in puntos) / len(puntos))


def centroide_anillo(anillo):
    """Centroide (lon, lat) y area con signo en grados^2 de un anillo cerrado (lon, lat).

    La formula del area (shoelace) se evalua relativa al primer punto del anillo. El area
    es invariante ante esa traslacion pero su precision no: con coordenadas de Colombia
    los productos x*y valen cientos y en un poligono de 5 m se cancelan hasta 1e-8, de
    modo que el centroide salta decenas o cientos de metros. Recentrado, cada termino es
    del tamano del anillo y el error queda por debajo del milimetro. Devuelve None si el
    anillo es degenerado.
    """
    if not anillo:
        return None
    x0, y0 = anillo[0]
    a = cx = cy = 0.0
    for (x1, y1), (x2, y2) in zip(anillo, anillo[1:]):
        ux, uy, vx, vy = x1 - x0, y1 - y0, x2 - x0, y2 - y0
        cruz = ux * vy - vx * uy
        a += cruz
        cx += (ux + vx) * cruz
        cy += (uy + vy) * cruz
    if abs(a) < 1e-15:
        return None
    a *= 0.5
    return (x0 + cx / (6.0 * a), y0 + cy / (6.0 * a), a)


def centroide_geometria(exteriores, interiores, puntos):
    """Centroide (lat, lon) ponderado por area con signo: huecos restan, no suman.

    Si ningun anillo tiene area (o la resta deja un area no positiva) usa el promedio de
    los puntos. Devuelve None si no hay ningun dato.
    """
    partes = []
    for anillos, signo in ((exteriores, 1.0), (interiores, -1.0)):
        for anillo in anillos:
            c = centroide_anillo(anillo)
            if c is not None:
                partes.append((c[0], c[1], signo * abs(c[2])))
    if partes:
        area = sum(p[2] for p in partes)
        if area > 0:
            return (sum(p[1] * p[2] for p in partes) / area, sum(p[0] * p[2] for p in partes) / area)
    p = promedio(puntos)
    return None if p is None else (p[1], p[0])


def bbox_anillos(anillos):
    xs = [p[0] for anillo in anillos for p in anillo]
    ys = [p[1] for anillo in anillos for p in anillo]
    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


def punto_en_anillo(lon, lat, anillo):
    dentro = False
    n = len(anillo)
    j = n - 1
    for i in range(n):
        xi, yi = anillo[i]
        xj, yj = anillo[j]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi):
            dentro = not dentro
        j = i
    return dentro


def punto_en_poligonos(lon, lat, objeto):
    """Cierto si el punto cae en un anillo exterior y en ningun hueco interior."""
    bbox = objeto.get('bbox')
    if not bbox or not (bbox[0] <= lon <= bbox[2] and bbox[1] <= lat <= bbox[3]):
        return False
    if not any(punto_en_anillo(lon, lat, anillo) for anillo in objeto.get('exteriores', ())):
        return False
    return not any(punto_en_anillo(lon, lat, anillo) for anillo in objeto.get('interiores', ()))


def cerrado(puntos):
    return len(puntos) >= 4 and puntos[0] == puntos[-1]


def anillo_de_puntos(puntos):
    return list(puntos) if cerrado(puntos) else None


def distancia_m(lat1, lon1, lat2, lon2):
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * RADIO_TIERRA_M * math.asin(min(1.0, math.sqrt(a)))


def sha256_archivo(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        while True:
            bloque = f.read(1024 * 1024)
            if not bloque:
                break
            h.update(bloque)
    return h.hexdigest()


def fecha_encabezado(ruta):
    try:
        cabecera = osmium.io.Reader(osmium.io.File(ruta), osmium.osm.NOTHING).header()
        valor_fecha = cabecera.get('timestamp', '') or ''
        return valor_fecha or None
    except Exception:
        return None


def construir_objetos(pasada, locaciones, refs_vias_relacion):
    """Geometria representativa de cada objeto y conteo de lo que no se pudo cerrar.

    En relaciones multipoligono cada via miembro cerrada es un anillo: `inner` es un
    hueco y cualquier otro rol (`outer` o vacio) un anillo exterior. Los huecos se
    excluyen del area (restan en el centroide y en la contencion). No se resuelven
    relaciones anidadas ni vias abiertas que habria que coser entre si; `geometria`
    cuenta cuantos objetos afecta cada caso.
    """
    objetos = []
    sin_geometria = 0
    geometria = {
        'relaciones': 0,
        'relacionesConHuecos': 0,
        'anillosInteriores': 0,
        'relacionesConViaAbierta': 0,
        'relacionesConMiembroRelacion': 0,
        'relacionesSinAnilloCerrado': 0,
        'viasAbiertas': 0,
    }
    for datos in pasada.objetos.values():
        objeto = dict(datos)
        objeto.update({'lat': None, 'lon': None, 'exteriores': [], 'interiores': [], 'bbox': None})
        puntos = []
        if datos['tipo'] == 'nodo':
            loc = locaciones.get(datos['oid'])
            if loc is None:
                sin_geometria += 1
            else:
                objeto['lon'], objeto['lat'] = loc
        elif datos['tipo'] == 'via':
            puntos = [locaciones[r] for r in datos['refs'] if r in locaciones]
            anillo = anillo_de_puntos(puntos)
            if anillo is None:
                geometria['viasAbiertas'] += 1
            else:
                objeto['exteriores'] = [anillo]
                objeto['bbox'] = bbox_anillos(objeto['exteriores'])
            c = centroide_geometria(objeto['exteriores'], [], puntos)
            if c is None:
                sin_geometria += 1
            else:
                objeto['lat'], objeto['lon'] = c
        else:
            geometria['relaciones'] += 1
            via_abierta = subrelacion = False
            for tipo, ref, rol in datos['members']:
                if tipo == 'n':
                    loc = locaciones.get(ref)
                    if loc is not None:
                        puntos.append(loc)
                    continue
                if tipo == 'r':
                    subrelacion = True
                    continue
                if tipo != 'w':
                    continue
                refs = refs_vias_relacion.get(ref)
                if not refs:
                    via_abierta = True
                    continue
                puntos_via = [locaciones[r] for r in refs if r in locaciones]
                puntos.extend(puntos_via)
                anillo = anillo_de_puntos(puntos_via)
                if anillo is None:
                    via_abierta = True
                elif rol.startswith('inner'):
                    objeto['interiores'].append(anillo)
                else:
                    objeto['exteriores'].append(anillo)
            if via_abierta:
                geometria['relacionesConViaAbierta'] += 1
            if subrelacion:
                geometria['relacionesConMiembroRelacion'] += 1
            if not objeto['exteriores']:
                geometria['relacionesSinAnilloCerrado'] += 1
            if objeto['interiores']:
                geometria['relacionesConHuecos'] += 1
                geometria['anillosInteriores'] += len(objeto['interiores'])
            objeto['bbox'] = bbox_anillos(objeto['exteriores'] + objeto['interiores'])
            c = centroide_geometria(objeto['exteriores'], objeto['interiores'], puntos)
            if c is None:
                sin_geometria += 1
            else:
                objeto['lat'], objeto['lon'] = c
        objetos.append(objeto)
    return objetos, sin_geometria, geometria


def reglas_exclusion(a, b):
    """Reglas que excluyen un par por etiquetas explicitas distintas en ambos objetos.

    Solo cuenta cuando los dos objetos tienen la etiqueta (religion o denomination) y
    los valores difieren; si uno de los dos no la tiene, el par sigue siendo candidato.
    Se comparan los valores tal como estan, no las categorias publicadas.
    """
    reglas = []
    if a['religion'] and b['religion'] and a['religion'] != b['religion']:
        reglas.append('religionDistinta')
    if a['denominacion'] and b['denominacion'] and a['denominacion'] != b['denominacion']:
        reglas.append('denominacionDistinta')
    return reglas


def analizar_duplicados(objetos):
    validos = [o for o in objetos if o['lat'] is not None and o['lon'] is not None]
    pares = {}
    excluidos = {}

    def marcar(i, j, criterio):
        if i == j:
            return
        a, b = (i, j) if i < j else (j, i)
        registro = pares.setdefault((a, b), {'cerca': False, 'dentro': False})
        registro[criterio] = True

    def excluir(i, j, reglas):
        a, b = (i, j) if i < j else (j, i)
        excluidos.setdefault((a, b), set()).update(reglas)

    # Cercania por centroide con rejilla de 0,001 grados (mas de 100 m por celda).
    rejilla = {}
    for i, o in enumerate(validos):
        clave = (math.floor(o['lat'] / CELDA_GRADOS), math.floor(o['lon'] / CELDA_GRADOS))
        rejilla.setdefault(clave, []).append(i)
    for i, a in enumerate(validos):
        ci, cj = math.floor(a['lat'] / CELDA_GRADOS), math.floor(a['lon'] / CELDA_GRADOS)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for j in rejilla.get((ci + di, cj + dj), ()):
                    if j <= i:
                        continue
                    b = validos[j]
                    if distancia_m(a['lat'], a['lon'], b['lat'], b['lon']) > RADIO_DUPLICADO_M:
                        continue
                    reglas = reglas_exclusion(a, b)
                    if reglas:
                        excluir(i, j, reglas)
                    else:
                        marcar(i, j, 'cerca')

    # Contencion: el punto representativo de un objeto cae dentro del poligono de otro.
    con_poligono = [(j, o) for j, o in enumerate(validos) if o['exteriores']]
    for j, poligono in con_poligono:
        for i, a in enumerate(validos):
            if i == j or not punto_en_poligonos(a['lon'], a['lat'], poligono):
                continue
            reglas = reglas_exclusion(a, poligono)
            if reglas:
                excluir(i, j, reglas)
            else:
                marcar(i, j, 'dentro')

    pares_por_tipo = {}
    cerca = dentro = ambos = 0
    adj = {}
    for (i, j), crit in pares.items():
        clave_tipo = '-'.join(sorted((validos[i]['tipo'], validos[j]['tipo'])))
        pares_por_tipo[clave_tipo] = pares_por_tipo.get(clave_tipo, 0) + 1
        if crit['cerca']:
            cerca += 1
        if crit['dentro']:
            dentro += 1
        if crit['cerca'] and crit['dentro']:
            ambos += 1
        adj.setdefault(i, set()).add(j)
        adj.setdefault(j, set()).add(i)

    vistos = set()
    tamanos = {}
    en_grupos = 0
    por_religion = {}
    for inicio in adj:
        if inicio in vistos:
            continue
        pila = [inicio]
        vistos.add(inicio)
        componentes = []
        while pila:
            actual = pila.pop()
            componentes.append(actual)
            for vecino in adj[actual]:
                if vecino not in vistos:
                    vistos.add(vecino)
                    pila.append(vecino)
        tamano = len(componentes)
        if tamano < 2:
            continue
        tamanos[str(tamano)] = tamanos.get(str(tamano), 0) + 1
        en_grupos += tamano
        for idx in componentes:
            religion = categoria(validos[idx]['religion'], 'religion') or '(sin religion)'
            por_religion[religion] = por_religion.get(religion, 0) + 1

    por_regla = {regla: 0 for regla in REGLAS_EXCLUSION}
    for reglas in excluidos.values():
        for regla in reglas:
            por_regla[regla] += 1

    return {
        'radioMetros': RADIO_DUPLICADO_M,
        'reglasExclusion': {regla: True for regla in REGLAS_EXCLUSION},
        'pares': len(pares),
        'grupos': sum(tamanos.values()),
        'objetosEnGrupos': en_grupos,
        'paresPorTipo': dict(sorted(pares_por_tipo.items())),
        'paresPorCriterio': {'dentro': dentro, 'cerca': cerca, 'ambos': ambos},
        'tamanosGrupos': {k: tamanos[k] for k in sorted(tamanos, key=int)},
        'objetosEnGruposPorReligion': dict(sorted(por_religion.items())),
        'paresExcluidos': {'total': len(excluidos), **por_regla},
        'nota': (
            f'Pares posibles por cercania de {RADIO_DUPLICADO_M:.0f} m entre puntos representativos o '
            'contencion del punto de uno en el poligono de otro (sin contar huecos). Reglas de '
            'exclusion: religion explicita distinta en ambos objetos; denominacion explicita distinta '
            'en ambos objetos. Un par puede cumplir mas de una regla.'
        ),
    }


def resumir(objetos, sin_geometria, geometria):
    por_tipo_objeto = {'nodo': 0, 'via': 0, 'relacion': 0}
    por_inclusion = {'solo_amenity': 0, 'solo_edificio': 0, 'ambos': 0}
    por_religion = {}
    por_denominacion = {}
    por_edificio = {}
    por_pareja = {}
    en_otros = {campo: [0, set()] for campo in CATEGORIAS}
    faltantes = {
        'sinReligion': 0,
        'sinDenominacion': 0,
        'sinEdificio': 0,
        'sinNombre': 0,
        'sinReligionYDenominacion': 0,
        'sinReligionNiEdificio': 0,
        'sinDatos': 0,
        'amenitySinEdificio': 0,
        'amenityConEdificioNoEspecifico': 0,
    }
    con_amenity = solo_edificio_sin_amenity = 0

    def contar_valor(campo, v, tabla):
        if not v:
            return None
        cat = categoria(v, campo)
        tabla[cat] = tabla.get(cat, 0) + 1
        if cat == OTROS:
            en_otros[campo][0] += 1
            en_otros[campo][1].add(v)
        return cat

    for o in objetos:
        por_tipo_objeto[o['tipo']] += 1
        por_inclusion[o['inclusion']] += 1
        es_amenity = o['amenity'] == 'place_of_worship'
        if es_amenity:
            con_amenity += 1
        elif o['edificio'] in EDIFICIOS_CULTO:
            solo_edificio_sin_amenity += 1
        cat_rel = contar_valor('religion', o['religion'], por_religion)
        if cat_rel is None:
            faltantes['sinReligion'] += 1
        cat_den = contar_valor('denominacion', o['denominacion'], por_denominacion)
        if cat_den is None:
            faltantes['sinDenominacion'] += 1
        cat_edif = contar_valor('edificio', o['edificio'], por_edificio)
        if cat_edif is None:
            faltantes['sinEdificio'] += 1
        if not o['tiene_nombre']:
            faltantes['sinNombre'] += 1
        if not o['religion'] and not o['denominacion']:
            faltantes['sinReligionYDenominacion'] += 1
        if not o['religion'] and not o['edificio']:
            faltantes['sinReligionNiEdificio'] += 1
        if not o['religion'] and not o['denominacion'] and not o['edificio']:
            faltantes['sinDatos'] += 1
        if es_amenity and not o['edificio']:
            faltantes['amenitySinEdificio'] += 1
        if es_amenity and o['edificio'] and o['edificio'] not in EDIFICIOS_CULTO:
            faltantes['amenityConEdificioNoEspecifico'] += 1
        clave = f"{cat_rel or '(sin religion)'}/{cat_den or '(sin denominacion)'}"
        por_pareja[clave] = por_pareja.get(clave, 0) + 1

    totales = {
        'objetos': len(objetos),
        'porTipoObjeto': por_tipo_objeto,
        'porInclusion': por_inclusion,
        'conAmenityPlaceOfWorship': con_amenity,
        'soloEdificioSinAmenity': solo_edificio_sin_amenity,
    }
    return {
        'totales': totales,
        'porReligion': dict(sorted(por_religion.items())),
        'porDenominacion': dict(sorted(por_denominacion.items())),
        'porEdificio': dict(sorted(por_edificio.items())),
        'porReligionYDenominacion': dict(sorted(por_pareja.items())),
        'categorias': {
            'fijas': {campo: sorted(lista) for campo, lista in CATEGORIAS.items()},
            'otros': {
                campo: {'objetos': n, 'valoresDistintos': len(valores)}
                for campo, (n, valores) in en_otros.items()
            },
            'nota': (
                'Solo se publican las categorias fijas (valores documentados de OSM y variantes genericas '
                'de una sola palabra, sin interpretarlas ni fusionarlas). Cualquier otro valor de religion, '
                f'denomination o building se agrupa en {OTROS} sin publicar su texto, porque puede ser '
                'texto libre con nombres; otros indica cuantos objetos y valores distintos agrupa.'
            ),
        },
        'faltantes': faltantes,
        'sinGeometria': sin_geometria,
        'geometria': {
            **geometria,
            'nota': (
                'Los huecos (rol inner) restan del area y excluyen la contencion. No se resuelven '
                'relaciones anidadas ni vias abiertas que habria que coser: esos objetos usan el '
                'promedio de sus puntos y geometria cuenta cuantos hay.'
            ),
        },
    }


def contar(ruta, fecha=None):
    primera = PrimeraPasada()
    primera.apply_file(ruta, locations=False)

    segunda = SegundaPasada(primera.nodos_necesarios, primera.vias_de_relacion)
    segunda.apply_file(ruta, locations=False)

    locaciones = segunda.locaciones
    refs_vias_relacion = segunda.refs_vias_relacion
    faltan = set()
    for refs in refs_vias_relacion.values():
        for ref in refs:
            if ref not in locaciones:
                faltan.add(ref)
    if faltan:
        tercera = TerceraPasada(faltan)
        tercera.apply_file(ruta, locations=False)
        locaciones.update(tercera.locaciones)

    objetos, sin_geometria, geometria = construir_objetos(primera, locaciones, refs_vias_relacion)
    resumen = resumir(objetos, sin_geometria, geometria)
    duplicados = analizar_duplicados(objetos)

    cabecera = fecha_encabezado(ruta)
    if fecha is None:
        if cabecera and len(cabecera) >= 10 and cabecera[4] == '-':
            fecha = cabecera[:10]
        else:
            fecha = datetime.now(timezone.utc).date().isoformat()

    documento = {
        'bron': FUENTE,
        'licentie': LICENCIA,
        'fuente': FUENTE,
        'autor': AUTOR,
        'fecha': fecha,
        'fechaEncabezado': cabecera,
        'licencia': LICENCIA,
        'atribucion': ATRIBUCION,
        'archivo': os.path.basename(ruta),
        'hash_pbf': sha256_archivo(ruta),
        'bytes_pbf': os.path.getsize(ruta),
        'alcance': 'Agregados nacionales de lugares de culto del archivo local de OpenStreetMap. Solo agregados; sin nombres, coordenadas ni identificadores.',
        'etiquetas': ETIQUETAS,
        **resumen,
        'posiblesDuplicados': duplicados,
    }
    return documento


def main(argv=None):
    parser = argparse.ArgumentParser(description='Cuenta lugares de culto de un archivo OSM local.')
    parser.add_argument('entrada', help='archivo local .osm.pbf o .osm')
    parser.add_argument('--salida', required=True, help='archivo JSON de agregados')
    parser.add_argument('--fecha', default=None, help='fecha AAAA-MM-DD; por defecto la del encabezado del archivo')
    opciones = parser.parse_args(argv)
    if not os.path.isfile(opciones.entrada):
        sys.stderr.write(f'El archivo no existe o no se puede leer: {opciones.entrada}\n')
        return 1
    documento = contar(opciones.entrada, opciones.fecha)
    carpeta = os.path.dirname(os.path.abspath(opciones.salida))
    if carpeta:
        os.makedirs(carpeta, exist_ok=True)
    with open(opciones.salida, 'w', encoding='utf8') as f:
        json.dump(documento, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print(json.dumps({
        'objetos': documento['totales']['objetos'],
        'paresDuplicados': documento['posiblesDuplicados']['pares'],
        'gruposDuplicados': documento['posiblesDuplicados']['grupos'],
        'hash_pbf': documento['hash_pbf'],
    }, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
