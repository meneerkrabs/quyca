#!/usr/bin/env python3
"""Conteo agregado de estadios y canchas de todos los deportes desde un PBF local de OpenStreetMap.

Lee el PBF indicado en tres pasadas acotadas, sin descargar red y sin cargar el
país en memoria: primero elementos leisure=stadium o leisure=pitch con solo
leisure, sport, capacity y la estructura de miembros de relación; después las
vías miembro de relaciones; por último solo los nodos necesarios para la
geometría. No lee nombres, clubes, operadores, direcciones, teléfonos, correos
ni otros campos de contacto. La salida contiene solo agregados.

Uso:
  python scripts/estadios/informe.py --pbf RUTA/co.osm.pbf --salida scripts/estadios/informe.json
  python scripts/estadios/informe.py --metodo
Dependencia: Python 3.9 o superior y pyosmium (pip install osmium).
"""
import argparse
import hashlib
import json
import os
import sys

DIR = os.path.dirname(os.path.abspath(__file__))
if DIR not in sys.path:
    sys.path.insert(0, DIR)
sys.dont_write_bytecode = True
import nucleo  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(DIR))
PBF_POR_DEFECTO = os.path.expanduser('~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf')
SALIDA_POR_DEFECTO = os.path.join(DIR, 'informe.json')
FUENTE = {
    'bron': 'OpenStreetMap, extracto local co.osm.pbf',
    'url': 'https://download.geofabrik.de/south-america/colombia.html',
    'autor': '© OpenStreetMap contributors',
    'atribucion': '© OpenStreetMap contributors, ODbL 1.0',
    'licencia': 'ODbL 1.0',
    'licencia_url': 'https://www.openstreetmap.org/copyright',
}
LIMITACIONES = [
    'Los conteos corresponden al extracto local de Colombia y a su fecha de replicación. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas.',
    'El extracto no trae departamento ni municipio utilizables en este análisis, así que solo se publican conteos nacionales.',
    'La selección cubre todos los deportes y solo usa leisure=stadium y leisure=pitch. Un edificio etiquetado únicamente como building=stadium, sin etiqueta leisure, queda fuera de la selección y no se cuenta en ningún total.',
    'Sin etiqueta sport, o con sport vacío, el elemento queda en desconocido y no se suma a fútbol. Fútbol agrupa los tokens soccer, football, futbol y fútbol; futsal, microfútbol, five-a-side, multi y variantes con errores quedan en otros, aunque en la práctica puedan usarse para fútbol o para varios deportes.',
    'La capacidad solo se mide en estadios y exige un entero positivo estricto. Un estadio sin capacity puede tener aforo real; el dato simplemente no está en OpenStreetMap.',
    'Los posibles duplicados son una señal conservadora: mismo tipo de elemento con puntos representativos a menos del radio indicado o con un punto representativo dentro de un anillo exterior del otro. No detecta solapamientos parciales con centroides lejanos ni elementos sin geometría, y no confirma que sean duplicados reales.',
    'Una cancha dentro de un estadio no se cuenta como duplicado: es otro tipo de elemento y se informa en una categoría separada. Los anillos interiores de un multipolígono no se descuentan, de modo que la cancha del campo, situada en el hueco entre tribunas, cuenta como dentro del estadio.',
    'Los estadios representados solo como nodo no tienen polígono; la cercanía a 150 m es solo una aproximación y se publica aparte, sin afirmar que la cancha esté dentro.',
    'Las relaciones de estadio que no son multipolígono y los elementos sin geometría suficiente se cuentan en los totales, pero quedan fuera de los cruces espaciales.',
    'No se leen ni publican nombres, clubes, operadores, direcciones, contactos, identificadores de elementos ni datos personales. Solo se leen leisure, sport y capacity, además de type y los miembros en relaciones para reconstruir la geometría.',
    'Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente agregados; no se redistribuye una base de elementos.',
]


def metodo():
    return {
        'seleccion': {
            'estadios': 'leisure=stadium',
            'canchas': 'leisure=pitch',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS_LEIDAS),
        'etiquetas_estructura_relacion': ['type'],
        'clasificacion_deporte': {
            'clases': list(nucleo.CLASES_DEPORTE),
            'futbol': 'algún token de sport en: ' + ', '.join(nucleo.TOKENS_FUTBOL),
            'desconocido': 'sin etiqueta sport o sport vacío',
            'otros': 'sport presente sin ningún token explícito de fútbol; incluye multi, futsal, microfútbol y variantes',
            'futbol_con_otros_deportes': 'fútbol acompañado de otro deporte en la misma etiqueta; se cuenta dentro de fútbol y se informa aparte',
        },
        'capacidad': 'entero positivo estricto con dígitos; vacío o ausente cuenta como ausente; cualquier otro texto como inválida',
        'duplicados': {
            'regla': 'mismo tipo de elemento (estadio con estadio, cancha con cancha) y distancia de puntos representativos dentro del radio, o un punto representativo dentro de un anillo exterior del otro elemento del mismo tipo',
            'radio_estadio_m': nucleo.RADIO_DUPLICADO_ESTADIO_M,
            'radio_cancha_m': nucleo.RADIO_DUPLICADO_CANCHA_M,
        },
        'punto_representativo': 'centroide de área de los anillos exteriores para way y relation; coordenada para node',
        'canchas_dentro_de_estadio': 'punto representativo de la cancha dentro de algún anillo exterior de un estadio con polígono; los huecos interiores no se descuentan',
        'canchas_cerca_de_estadio_nodo': {
            'radio_m': nucleo.RADIO_ESTADIO_NODO_M,
            'regla': 'canchas que no están dentro de un polígono de estadio y quedan a ese radio o menos de un estadio representado solo como nodo',
        },
        'privacidad': 'solo se leen leisure, sport, capacity y type en relaciones; no se leen ni escriben nombres, clubes, operadores, direcciones, teléfonos, correos, sitios web, identificadores de elementos ni datos personales',
        'reproducibilidad': 'la salida no incluye fecha de ejecución; con el mismo PBF el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF',
    }


def sha256_archivo(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        while True:
            bloque = f.read(1 << 20)
            if not bloque:
                break
            h.update(bloque)
    return h.hexdigest()


def leer_osm(pbf):
    import osmium

    reader = osmium.io.Reader(pbf)
    header = reader.header()
    fecha = header.get('osmosis_replication_timestamp') or header.get('timestamp') or ''
    generador = header.get('generator') or ''
    reader.close()

    candidatos = []
    needed_way_refs = set()
    needed_node_refs = set()

    class Primera(osmium.SimpleHandler):
        def _ver(self, o):
            t = nucleo.etiquetas_permitidas(o.tags.get)
            leisure = t.get('leisure')
            if leisure not in ('stadium', 'pitch'):
                return
            tipo = 'estadio' if leisure == 'stadium' else 'cancha'
            tipo_osm = 'node' if o.is_node() else ('way' if o.is_way() else 'relation')
            base = {
                'tipo': tipo,
                'osm': tipo_osm,
                'sport': t.get('sport'),
                'capacity': t.get('capacity') if tipo == 'estadio' else None,
            }
            if o.is_node():
                if o.location.valid():
                    base['lat'] = o.location.lat
                    base['lon'] = o.location.lon
                candidatos.append(base)
            elif o.is_way():
                nodos = [n.ref for n in o.nodes]
                needed_node_refs.update(nodos)
                base['nodos'] = nodos
                candidatos.append(base)
            elif o.is_relation():
                rel_type = o.tags.get('type') or ''
                miembros = [(m.type, m.ref, m.role or '') for m in o.members]
                base['multipoligono'] = rel_type == 'multipolygon'
                base['miembros'] = miembros
                if rel_type == 'multipolygon':
                    for mt, ref, role in miembros:
                        if mt == 'w' and role in ('outer', ''):
                            needed_way_refs.add(ref)
                candidatos.append(base)

        def node(self, n):
            self._ver(n)

        def way(self, w):
            self._ver(w)

        def relation(self, r):
            self._ver(r)

    Primera().apply_file(pbf, locations=False)

    geometria_vias = {}

    class Segunda(osmium.SimpleHandler):
        def way(self, w):
            if w.id in needed_way_refs:
                nodos = [n.ref for n in w.nodes]
                geometria_vias[w.id] = nodos
                needed_node_refs.update(nodos)

    if needed_way_refs:
        Segunda().apply_file(pbf, locations=False)

    coords = {}

    class Tercera(osmium.SimpleHandler):
        def node(self, n):
            if n.id in needed_node_refs and n.location.valid():
                coords[n.id] = (n.location.lon, n.location.lat)

    if needed_node_refs:
        Tercera().apply_file(pbf, locations=False)

    def anillo_coords(refs):
        if len(refs) < 4 or refs[0] != refs[-1]:
            return None
        puntos = []
        for ref in refs:
            p = coords.get(ref)
            if p is None:
                return None
            puntos.append([p[0], p[1]])
        return puntos

    def coser_anillos(segmentos):
        pendientes = [list(s) for s in segmentos if s]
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

    features = []
    for c in candidatos:
        f = {'tipo': c['tipo'], 'osm': c['osm'], 'sport': c.get('sport'), 'capacity': c.get('capacity')}
        if c['osm'] == 'node':
            if 'lat' in c and 'lon' in c:
                f['lat'] = c['lat']
                f['lon'] = c['lon']
        elif c['osm'] == 'way':
            anillo = anillo_coords(c.get('nodos', []))
            if anillo is not None:
                f['anillos'] = [anillo]
        else:
            if c.get('multipoligono'):
                segmentos = []
                for mt, ref, role in c.get('miembros', []):
                    if mt != 'w' or role not in ('outer', ''):
                        continue
                    refs = geometria_vias.get(ref)
                    if refs:
                        segmentos.append(refs)
                anillos = []
                for refs in coser_anillos(segmentos):
                    anillo = anillo_coords(refs)
                    if anillo is not None:
                        anillos.append(anillo)
                if anillos:
                    f['anillos'] = anillos
        features.append(f)

    return features, {
        'fecha_replicacion': fecha,
        'generador': generador,
    }


def construir_informe(features, pbf, entrada):
    agregado = nucleo.agregar(features)
    return {
        'esquema': nucleo.ESQUEMA,
        'titulo': 'Estadios y canchas de todos los deportes en Colombia: conteo agregado de OpenStreetMap',
        'fuente': dict(FUENTE),
        'entrada': {
            'archivo': os.path.basename(pbf),
            'bytes': os.path.getsize(pbf),
            'sha256': sha256_archivo(pbf),
            'fecha_replicacion': entrada['fecha_replicacion'],
            'generador': entrada['generador'],
            'lectura': 'local, solo lectura',
        },
        'metodo': metodo(),
        'conteos': agregado['conteos'],
        'capacidad': agregado['capacidad'],
        'espacial': agregado['espacial'],
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Conteo agregado de estadios y canchas de todos los deportes desde OSM')
    parser.add_argument('--pbf', default=PBF_POR_DEFECTO, help='Ruta local del PBF de Colombia, solo lectura')
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO, help='Ruta del informe JSON agregado')
    parser.add_argument('--metodo', action='store_true', help='Imprimir solo método, fuente y reglas, sin leer el PBF')
    cfg = parser.parse_args()

    if cfg.metodo:
        print(json.dumps({'esquema': nucleo.ESQUEMA, 'fuente': FUENTE, 'metodo': metodo()},
                         ensure_ascii=False, indent=2))
        return

    if not os.path.isfile(cfg.pbf):
        raise SystemExit('No existe el PBF: %s' % cfg.pbf)
    features, entrada = leer_osm(cfg.pbf)
    informe = construir_informe(features, cfg.pbf, entrada)
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        json.dump(informe, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(json.dumps({
        'informe': os.path.basename(cfg.salida),
        'bytes': os.path.getsize(cfg.salida),
        'estadios': informe['conteos']['estadios']['total'],
        'canchas': informe['conteos']['canchas']['total'],
        'sha256_pbf': informe['entrada']['sha256'],
        'fecha_replicacion': informe['entrada']['fecha_replicacion'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
