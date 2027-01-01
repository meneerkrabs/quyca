#!/usr/bin/env python3
"""Agregado de tourism=zoo y tourism=aquarium desde un PBF local de OpenStreetMap.

Lee el archivo indicado en hasta tres pasadas en streaming, sin red y sin cargar
el país en memoria. Solo se leen tourism, zoo, aquarium y, en relaciones, type y
la estructura de miembros. No se leen nombres, contactos, especies, horarios,
direcciones ni identificadores para la salida. La salida contiene solo agregados.

Uso:
  python scripts/recintos/informe.py --pbf RUTA/co.osm.pbf --salida scripts/recintos/informe.json
  python scripts/recintos/informe.py --metodo
Dependencia para leer el PBF: Python 3.9 o superior y pyosmium (pip install osmium).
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
    'Los conteos corresponden al extracto local de Colombia y a su fecha de replicación. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas; el issue cita conteos de Overpass del 1 de enero de 2027 y aquí no se ajusta ninguna cifra a esa referencia.',
    'La separación entre parque y recinto es una clasificación de candidatos por etiquetas explícitas y geometría, no una revisión de campo. Un polígono grande puede ser un recinto grande y un polígono pequeño puede ser un sitio completo; las etiquetas zoo= o aquarium= también pueden estar ausentes o equivocadas.',
    'Los grupos son componentes conexas por relación explícita, contención o proximidad de puntos representativos. Una cadena de elementos cercanos puede unir dos sitios distintos, y un mismo sitio con recintos muy separados puede quedar dividido. Los radios de 100, 250 y 500 m y los umbrales de área publicados son márgenes de sensibilidad, no límites reales.',
    'La contención usa el punto representativo y los anillos exteriores. Un centroide de área puede caer fuera de un polígono cóncavo, los huecos interiores no se descuentan y un solapamiento parcial sin contención del punto representativo no se detecta.',
    'Solo se cuentan elementos con tourism=zoo o tourism=aquarium. Recintos, senderos, edificios o acuarios sin esa etiqueta no entran en el total, y un objeto con ambas etiquetas se cuenta una vez con el valor de tourism.',
    'Las relaciones explícitas solo agrupan cuando una relación enumera varios candidatos como miembros. Los multipolígono y site candidatos cuentan como un solo elemento y su geometría se reconstruye con sus vías miembro; en este extracto ninguna relación agrupa varios candidatos.',
    'No se leen ni publican nombres, operadores, direcciones, teléfonos, correos, sitios web, horarios, species ni identificadores. Tampoco se publican coordenadas individuales ni pares concretos de candidatos, solo agregados nacionales.',
    'No se inventan especies, horarios de apertura, nombres de parques ni animales. El análisis no confirma qué especies hay, si un lugar abre o si un grupo corresponde a un parque real; eso exige revisión y fuentes propias de cada sitio.',
    'No se mezclan licencias. Los datos de © OpenStreetMap contributors se usan bajo ODbL 1.0 y se publican únicamente agregados; no se redistribuye una base de elementos ni se fusiona con otras fuentes.',
    'No hay desglose por departamento ni municipio: el extracto no trae esa división utilizable en esta selección y el encargo pide solo agregados nacionales.',
]


def metodo():
    return {
        'seleccion': {
            'candidatos': 'tourism=zoo o tourism=aquarium en node, way o relation',
        },
        'etiquetas_leidas': list(nucleo.ETIQUETAS),
        'etiquetas_estructura_relacion': list(nucleo.ETIQUETAS_ESTRUCTURA_RELACION),
        'reglas_papel': {
            'roles': list(nucleo.ROLES),
            'recinto_explicito': 'subtipo explícito zoo= o aquarium= en: ' + ', '.join(nucleo.RECINTOS),
            'parque_explicito': 'subtipo explícito zoo= o aquarium= en: ' + ', '.join(nucleo.PARQUES),
            'parque_por_contencion': 'polígono que contiene el punto representativo de otro candidato y no está dentro de otro polígono',
            'parque_por_tamano': 'polígono de %g m2 o más sin evidencia previa' % nucleo.AREA_GRANDE_M2,
            'poligono_solapado': 'se contiene y está contenido a la vez; queda como indeterminado',
            'recinto_por_contencion': 'punto representativo dentro del polígono de otro candidato sin evidencia previa',
            'recinto_por_grupo': 'en un grupo de dos o más candidatos en el radio de análisis y sin polígono o con polígono menor de %g m2, sin evidencia previa' % nucleo.AREA_MEDIANO_M2,
            'poligono_mediano': 'polígono entre %g y %g m2 sin otra evidencia' % (nucleo.AREA_MEDIANO_M2, nucleo.AREA_GRANDE_M2),
            'poligono_pequeno': 'polígono menor de %g m2 sin otra evidencia' % nucleo.AREA_MEDIANO_M2,
            'punto_suelto': 'sin polígono, con punto, sin grupo ni contención ni subtipo explícito',
            'sin_geometria': 'sin punto ni polígono utilizables',
            'clases': {
                'parque_candidato': 'parque_explicito, parque_por_contencion o parque_por_tamano',
                'recinto_candidato': 'recinto_explicito, recinto_por_contencion o recinto_por_grupo',
                'indeterminado': 'poligono_solapado, poligono_mediano, poligono_pequeno o punto_suelto',
                'sin_geometria': 'sin geometría utilizable',
            },
            'precedencia': 'sin_geometria, recinto_explicito, parque_explicito, parque_por_contencion o poligono_solapado, parque_por_tamano, recinto_por_contencion, recinto_por_grupo, poligono_mediano, poligono_pequeno, punto_suelto',
        },
        'grupos': {
            'radios_m': list(nucleo.RADIOS_GRUPO_M),
            'radio_base_m': nucleo.RADIO_BASE_M,
            'regla': 'componentes conexas de candidatos unidos por relación explícita, contención del punto representativo en el polígono de otro candidato o distancia entre puntos representativos dentro del radio indicado; la contención y la relación explícita no dependen del radio',
        },
        'contencion': 'punto representativo de un candidato dentro de algún anillo exterior de otro candidato; los huecos interiores no se descuentan y el borde cuenta como dentro',
        'area': 'área plana local de los anillos exteriores; los huecos no se restan; bandas %s; umbrales de sensibilidad en metros cuadrados: %s' % (
            ', '.join(nucleo.BANDAS_AREA), ', '.join(str(t) for t in nucleo.UMBRALES_AREA_M2)),
        'punto_representativo': 'centroide de área de los anillos exteriores, calculado en coordenadas locales relativas al primer punto de cada anillo para no perder precisión con grados absolutos, para way y relation con polígono; coordenada para node; media de los puntos disponibles para una relación sin anillo cerrado',
        'privacidad': 'solo se leen tourism, zoo, aquarium y type en relaciones; no se leen ni escriben nombres, operador, direcciones, teléfonos, correos, sitios web, opening_hours, species, wikidata, identificadores de elementos, coordenadas individuales ni datos personales',
        'no_inferencia': 'no se deducen ni inventan especies, horarios de apertura, nombres de parques ni animales a partir de nombres o etiquetas; los subtipos y papeles son candidatos, no afirmaciones sobre el sitio',
        'reproducibilidad': 'la salida no incluye fecha de ejecución; con el mismo PBF y la misma versión de pyosmium el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF',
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


def _leer_candidato(o, tipo):
    tags = nucleo.etiquetas_permitidas(o.tags.get)
    c = nucleo.clasificar_candidato(tags)
    if c is None:
        return None
    base = {
        'tipo': tipo,
        'tourism': c['tourism'],
        'subtipo': c['subtipo'],
    }
    if tipo == 'relation':
        base['type'] = nucleo.valor(o.tags.get('type'))
    return base


def leer_osm(pbf):
    import osmium

    reader = osmium.io.Reader(pbf)
    header = reader.header()
    fecha = header.get('osmosis_replication_timestamp') or header.get('timestamp') or ''
    generador = header.get('generator') or ''
    reader.close()

    candidatos = []
    indice = {}
    needed_nodes = set()
    relation_ways_needed = set()
    relation_groups = []

    class Primera(osmium.SimpleHandler):
        def _ver(self, o):
            if o.is_node():
                base = _leer_candidato(o, 'node')
                if base is None:
                    return
                if o.location.valid():
                    base['lat'] = o.location.lat
                    base['lon'] = o.location.lon
                indice[('n', o.id)] = len(candidatos)
                candidatos.append(base)
            elif o.is_way():
                base = _leer_candidato(o, 'way')
                if base is None:
                    return
                refs = [n.ref for n in o.nodes]
                base['refs'] = refs
                needed_nodes.update(refs)
                indice[('w', o.id)] = len(candidatos)
                candidatos.append(base)
            else:
                base = _leer_candidato(o, 'relation')
                if base is None:
                    return
                miembros = [(m.type, m.ref, m.role or '') for m in o.members]
                base['members'] = miembros
                for mt, ref, _ in miembros:
                    if mt == 'w':
                        relation_ways_needed.add(ref)
                    elif mt == 'n':
                        needed_nodes.add(ref)
                indice[('r', o.id)] = len(candidatos)
                candidatos.append(base)

        def node(self, o):
            self._ver(o)

        def way(self, o):
            self._ver(o)

        def relation(self, o):
            self._ver(o)

    Primera().apply_file(pbf, locations=False)

    coords = {}
    relation_way_refs = {}
    needed_nodes_3 = set()

    class Segunda(osmium.SimpleHandler):
        def node(self, o):
            if o.id in needed_nodes and o.location.valid():
                coords[o.id] = (o.location.lon, o.location.lat)

        def way(self, o):
            if o.id in relation_ways_needed:
                refs = [n.ref for n in o.nodes]
                relation_way_refs[o.id] = refs
                for ref in refs:
                    if ref not in coords:
                        needed_nodes_3.add(ref)

        def relation(self, o):
            encontrados = []
            for m in o.members:
                clave = None
                if m.type == 'n':
                    clave = ('n', m.ref)
                elif m.type == 'w':
                    clave = ('w', m.ref)
                elif m.type == 'r':
                    clave = ('r', m.ref)
                if clave in indice:
                    encontrados.append(indice[clave])
            if encontrados:
                relation_groups.append(sorted(set(encontrados)))

    Segunda().apply_file(pbf, locations=False)

    if needed_nodes_3:
        class Tercera(osmium.SimpleHandler):
            def node(self, o):
                if o.id in needed_nodes_3 and o.location.valid():
                    coords[o.id] = (o.location.lon, o.location.lat)

        Tercera().apply_file(pbf, locations=False)

    def anillo_de_refs(refs):
        if len(refs) < 4 or refs[0] != refs[-1]:
            return None
        puntos = []
        for ref in refs:
            p = coords.get(ref)
            if p is None:
                return None
            puntos.append([p[0], p[1]])
        return puntos

    features = []
    for c in candidatos:
        f = {'tipo': c['tipo'], 'tourism': c['tourism'], 'subtipo': c.get('subtipo')}
        if c['tipo'] == 'node':
            if 'lat' in c and 'lon' in c:
                f['lat'] = c['lat']
                f['lon'] = c['lon']
        elif c['tipo'] == 'way':
            refs = c.get('refs', [])
            anillo = anillo_de_refs(refs)
            if anillo is not None:
                f['anillos'] = [anillo]
            else:
                puntos = [coords[r] for r in refs if r in coords]
                if puntos:
                    f['lat'] = sum(p[1] for p in puntos) / len(puntos)
                    f['lon'] = sum(p[0] for p in puntos) / len(puntos)
        else:
            f['type'] = c.get('type')
            puntos = []
            segmentos = []
            for mt, ref, role in c.get('members', []):
                if mt == 'w':
                    refs = relation_way_refs.get(ref)
                    if not refs:
                        continue
                    puntos.extend([coords[r] for r in refs if r in coords])
                    if role in ('outer', ''):
                        segmentos.append(refs)
                elif mt == 'n':
                    p = coords.get(ref)
                    if p is not None:
                        puntos.append(p)
            anillos = []
            for refs in nucleo.coser_anillos(segmentos):
                anillo = anillo_de_refs(refs)
                if anillo is not None:
                    anillos.append(anillo)
            if anillos:
                f['anillos'] = anillos
            elif puntos:
                f['lat'] = sum(p[1] for p in puntos) / len(puntos)
                f['lon'] = sum(p[0] for p in puntos) / len(puntos)
        features.append(f)

    return features, relation_groups, {
        'fecha_replicacion': fecha,
        'generador': generador,
    }


def construir_informe(features, relation_groups, pbf, entrada, fecha=None):
    agregado = nucleo.agregar(features, relation_groups)
    fecha_replicacion = fecha if fecha is not None else entrada['fecha_replicacion']
    return {
        'esquema': nucleo.ESQUEMA,
        'titulo': 'Recintos y parques con tourism=zoo o tourism=aquarium en Colombia: agregado de OpenStreetMap',
        'fuente': dict(FUENTE),
        'entrada': {
            'archivo': os.path.basename(pbf),
            'bytes': os.path.getsize(pbf),
            'sha256': sha256_archivo(pbf),
            'fecha_replicacion': fecha_replicacion,
            'generador': entrada['generador'],
            'lectura': 'local, solo lectura',
        },
        'metodo': metodo(),
        'conteos': agregado['conteos'],
        'geometria': agregado['geometria'],
        'contencion': agregado['contencion'],
        'relaciones': agregado['relaciones'],
        'grupos': agregado['grupos'],
        'papel': agregado['papel'],
        'limitaciones': list(LIMITACIONES),
    }


def main():
    parser = argparse.ArgumentParser(description='Agregado de recintos y parques tourism=zoo/aquarium desde OSM')
    parser.add_argument('--pbf', default=PBF_POR_DEFECTO, help='Ruta local del PBF de Colombia, solo lectura')
    parser.add_argument('--salida', default=SALIDA_POR_DEFECTO, help='Ruta del informe JSON agregado')
    parser.add_argument('--metodo', action='store_true', help='Imprimir solo método, fuente y reglas, sin leer el PBF')
    parser.add_argument('--fecha', default=None, help='Fecha ISO para la entrada; por defecto la cabecera del PBF')
    cfg = parser.parse_args()

    if cfg.metodo:
        print(json.dumps({'esquema': nucleo.ESQUEMA, 'fuente': FUENTE, 'metodo': metodo()},
                         ensure_ascii=False, indent=2))
        return

    if not os.path.isfile(cfg.pbf):
        raise SystemExit('No existe el archivo o no se puede leer: %s' % cfg.pbf)
    try:
        features, relation_groups, entrada = leer_osm(cfg.pbf)
    except Exception as exc:
        raise SystemExit('No se puede leer el archivo %s: %s' % (cfg.pbf, exc))
    informe = construir_informe(features, relation_groups, cfg.pbf, entrada, cfg.fecha)
    carpeta = os.path.dirname(os.path.abspath(cfg.salida))
    if carpeta:
        os.makedirs(carpeta, exist_ok=True)
    with open(cfg.salida, 'w', encoding='utf-8') as f:
        json.dump(informe, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(json.dumps({
        'informe': os.path.basename(cfg.salida),
        'bytes': os.path.getsize(cfg.salida),
        'candidatos': informe['conteos']['total'],
        'zoo': informe['conteos']['por_turismo']['zoo'],
        'aquarium': informe['conteos']['por_turismo']['aquarium'],
        'sha256_pbf': informe['entrada']['sha256'],
        'fecha_replicacion': informe['entrada']['fecha_replicacion'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
