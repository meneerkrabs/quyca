#!/usr/bin/env python3
"""Pruebas sin PBF ni red de la clasificación, los agregados y la cabecera del PBF."""
import io
import json
import os
import sys
import types
import unittest
from contextlib import redirect_stdout
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import osm_paraderos as op  # noqa: E402


def el(tipo, ident, **tags):
    return {'tipo_osm': tipo, 'id': ident, 'tags': tags}


class CabeceraFalsa:
    """Imita osmium.io.Header: devuelve '' cuando el campo no existe."""

    def __init__(self, valores):
        self.valores = valores

    def get(self, clave):
        return self.valores.get(clave, '')


class LectorFalso:
    instancias = []

    def __init__(self, valores=None, error=None):
        self.valores = valores or {}
        self.error = error
        self.cerrado = False
        LectorFalso.instancias.append(self)

    def header(self):
        if self.error is not None:
            raise self.error
        return CabeceraFalsa(self.valores)

    def close(self):
        self.cerrado = True


def osmium_falso(valores=None, error=None):
    return types.SimpleNamespace(io=types.SimpleNamespace(Reader=lambda _ruta: LectorFalso(valores, error)))


class EtiquetasFalsas:
    """Doble de osmium.osm.TagList: solo responde a get() por clave.

    Recorrer o indexar la lista, o pedir una clave fuera de TAG_KEYS, es un error de
    la prueba: así se demuestra que el extractor no copia etiquetas ajenas.
    """

    def __init__(self, valores):
        self.valores = valores
        self.pedidas = []

    def get(self, clave, por_defecto=None):
        if clave not in op.TAG_KEYS:
            raise AssertionError('pide una clave fuera de TAG_KEYS: %r' % (clave,))
        self.pedidas.append(clave)
        return self.valores.get(clave, por_defecto)

    def __iter__(self):
        raise AssertionError('recorre la lista de etiquetas')

    def __getitem__(self, clave):
        raise AssertionError('indexa la lista de etiquetas')


NODO, VIA, RELACION = 1, 2, 4


class ObjetoFalso:
    """Nodo, vía o relación del PBF con etiquetas falsas y, si es relación, miembros."""

    def __init__(self, ident, etiquetas, miembros=()):
        self.id = ident
        self.tags = EtiquetasFalsas(etiquetas)
        self.members = [types.SimpleNamespace(type=t, ref=r, role=rol) for t, r, rol in miembros]


class NodoFalso(ObjetoFalso):
    bits = NODO


class ViaFalso(ObjetoFalso):
    bits = VIA


class RelacionFalso(ObjetoFalso):
    bits = RELACION


class ProcesadorFalso:
    """Imita osmium.FileProcessor: registra las claves del KeyFilter y filtra por entidad."""

    def __init__(self, objetos, claves_registradas):
        self.objetos = list(objetos)
        self.claves_registradas = claves_registradas

    def with_filter(self, filtro):
        filtro.aplicar(self)
        return self

    def __iter__(self):
        return iter(self.objetos)


class FiltroClavesFalso:
    def __init__(self, *claves):
        self.claves = claves

    def aplicar(self, procesador):
        procesador.claves_registradas.append(self.claves)


class FiltroEntidadesFalso:
    def __init__(self, bits):
        self.bits = bits

    def aplicar(self, procesador):
        procesador.objetos = [o for o in procesador.objetos if o.bits & self.bits]


def osmium_falso_escaneo(objetos):
    """Módulos osmium de pega para escanear: FileProcessor entrega los objetos dados.

    Devuelve (osmium, osmium.filter, osmium.osm, claves_registradas) para insertar
    en sys.modules; las claves registradas muestran qué recibió cada KeyFilter.
    """
    claves = []
    modulo = types.ModuleType('osmium')
    modulo.FileProcessor = lambda _ruta: ProcesadorFalso(objetos, claves)
    osm = types.ModuleType('osmium.osm')
    osm.osm_entity_bits = types.SimpleNamespace(NODE=NODO, WAY=VIA, RELATION=RELACION)
    osm.Node = NodoFalso
    modulo.osm = osm
    filtro = types.ModuleType('osmium.filter')
    filtro.KeyFilter = FiltroClavesFalso
    filtro.EntityFilter = FiltroEntidadesFalso
    return modulo, filtro, osm, claves


class TestClasificacion(unittest.TestCase):
    def test_selecciona_solo_elementos_de_transporte(self):
        self.assertTrue(op.es_elemento({'highway': 'bus_stop'}))
        self.assertTrue(op.es_elemento({'highway': 'bus_stop', 'public_transport': 'platform', 'bus': 'yes'}))
        self.assertTrue(op.es_elemento({'public_transport': 'stop_position', 'bus': 'yes'}))
        self.assertTrue(op.es_elemento({'amenity': 'bus_station'}))
        self.assertTrue(op.es_elemento({'railway': 'station', 'station': 'subway'}))
        self.assertTrue(op.es_elemento({'railway': 'tram_stop'}))
        self.assertTrue(op.es_elemento({'railway': 'station', 'station': 'train'}))
        self.assertTrue(op.es_elemento({'aerialway': 'station'}))
        self.assertTrue(op.es_elemento({'public_transport': 'station', 'station': 'light_rail'}))
        self.assertTrue(op.es_elemento({'abandoned:railway': 'station'}))
        self.assertTrue(op.es_elemento({'public_transport': 'platform', 'construction:railway': 'platform'}))
        self.assertTrue(op.es_elemento({'railway': 'construction', 'station': 'subway'}))
        self.assertFalse(op.es_elemento({'highway': 'construction', 'construction': 'residential'}))
        self.assertFalse(op.es_elemento({'railway': 'construction', 'construction:railway': 'light_rail'}))
        self.assertFalse(op.es_elemento({'railway': 'rail'}))
        self.assertFalse(op.es_elemento({'amenity': 'ferry_terminal', 'public_transport': 'station'}))
        self.assertFalse(op.es_elemento({'highway': 'crossing'}))

    def test_tipo_de_elemento_prioriza_estacion_y_plataforma(self):
        self.assertEqual(op.tipo_elemento({'railway': 'station', 'public_transport': 'platform'}), 'estacion')
        self.assertEqual(op.tipo_elemento({'highway': 'bus_stop', 'public_transport': 'platform'}), 'plataforma')
        self.assertEqual(op.tipo_elemento({'highway': 'bus_stop', 'public_transport': 'stop_position'}), 'parada')
        self.assertEqual(op.tipo_elemento({'highway': 'bus_stop'}), 'parada')
        self.assertEqual(op.tipo_elemento({'railway': 'tram_stop'}), 'parada')
        self.assertEqual(op.tipo_elemento({'public_transport': 'platform', 'railway': 'platform'}), 'plataforma')
        self.assertEqual(op.tipo_elemento({'amenity': 'bus_station'}), 'estacion')

    def test_sistema_solo_con_etiquetas_explicitas(self):
        self.assertEqual(op.sistema_elemento({'highway': 'bus_stop', 'bus': 'yes'}), 'bus_paradero')
        self.assertEqual(op.sistema_elemento({'public_transport': 'platform', 'bus': 'yes'}), 'bus_paradero')
        self.assertEqual(op.sistema_elemento({'amenity': 'bus_station'}), 'bus_estacion')
        self.assertEqual(op.sistema_elemento({'public_transport': 'station', 'bus': 'yes'}), 'bus_estacion')
        self.assertEqual(op.sistema_elemento({'railway': 'station', 'station': 'subway'}), 'metro')
        self.assertEqual(op.sistema_elemento({'railway': 'station', 'subway': 'yes'}), 'metro')
        self.assertEqual(op.sistema_elemento({'railway': 'station', 'station': 'light_rail'}), 'tranvia')
        self.assertEqual(op.sistema_elemento({'railway': 'tram_stop', 'tram': 'yes'}), 'tranvia')
        self.assertEqual(op.sistema_elemento({'railway': 'station', 'station': 'train'}), 'tren')
        self.assertEqual(op.sistema_elemento({'railway': 'halt'}), 'tren')
        self.assertEqual(op.sistema_elemento({'aerialway': 'station'}), 'cable')
        self.assertEqual(op.sistema_elemento({'public_transport': 'station', 'station': 'aerialway'}), 'cable')
        self.assertEqual(op.sistema_elemento({'railway': 'station', 'station': 'funicular'}), 'funicular')
        self.assertEqual(op.sistema_elemento({'public_transport': 'platform'}), 'desconocido')
        self.assertEqual(op.sistema_elemento({'railway': 'station', 'station': 'subway', 'bus': 'yes'}), 'mixto')
        self.assertEqual(op.sistema_elemento({'public_transport': 'platform', 'bus': 'yes', 'tram': 'yes'}), 'mixto')
        self.assertEqual(op.sistema_elemento({'construction:highway': 'bus_stop'}), 'bus_paradero')
        self.assertEqual(op.sistema_elemento({'railway': 'construction', 'station': 'light_rail'}), 'tranvia')
        self.assertEqual(op.sistema_elemento({'railway': 'station', 'name': 'Estación Inventada'}), 'tren')

    def test_estado_explicito_sin_deducir_apertura(self):
        self.assertEqual(op.estado_elemento({})[0], 'sin_confirmar')
        self.assertEqual(op.estado_elemento({'construction': 'yes'})[0], 'en_obra')
        self.assertEqual(op.estado_elemento({'construction': 'busway'})[0], 'en_obra')
        self.assertEqual(op.estado_elemento({'public_transport': 'platform', 'construction:railway': 'platform'})[0], 'en_obra')
        self.assertEqual(op.estado_elemento({'railway': 'construction', 'station': 'subway'})[0], 'en_obra')
        self.assertEqual(op.estado_elemento({'disused': 'yes'})[0], 'cerrado')
        self.assertEqual(op.estado_elemento({'abandoned:railway': 'station'})[0], 'cerrado')
        self.assertEqual(op.estado_elemento({'railway': 'disused'})[0], 'cerrado')
        self.assertEqual(op.estado_elemento({'operational_status': 'closed'})[0], 'cerrado')
        self.assertEqual(op.estado_elemento({'operational_status': 'open'})[0], 'en_servicio')
        self.assertEqual(op.estado_elemento({'operational_status': 'needs_maintenance'})[0], 'sin_confirmar')
        self.assertEqual(op.estado_elemento({'railway': 'proposed', 'station': 'subway'})[0], 'propuesto')
        self.assertEqual(op.estado_elemento({'construction': 'no'})[0], 'sin_confirmar')
        self.assertEqual(op.estado_elemento({'opening_date': '2028-03'})[0], 'sin_confirmar')
        self.assertEqual(op.estado_elemento({'start_date': '2027-10-30'})[0], 'sin_confirmar')
        self.assertEqual(op.estado_elemento({'construction': 'yes', 'opening_date': '2027-09'})[0], 'en_obra')
        self.assertEqual(op.estado_elemento({'construction': 'yes', 'abandoned': 'yes'})[0], 'en_conflicto')
        self.assertEqual(op.estado_elemento({'operational_status': 'open', 'construction': 'yes'})[0], 'en_conflicto')
        # Senales devueltas ordenadas y sin duplicados
        estado, senales = op.estado_elemento({'construction': 'yes', 'disused': 'yes', 'operational_status': 'open'})
        self.assertEqual(estado, 'en_conflicto')
        self.assertEqual(senales, ('cerrado', 'en_obra', 'en_servicio'))

    def test_los_cuatro_prefijos_de_ciclo_se_tratan_igual(self):
        """Parada, plataforma o estación con prefijo de ciclo: misma regla en los cuatro."""
        for prefijo, estado in (('construction', 'en_obra'), ('disused', 'cerrado'),
                                ('abandoned', 'cerrado'), ('proposed', 'propuesto')):
            for etiqueta, tipo, sistema in (
                ({prefijo + ':public_transport': 'station'}, 'estacion', 'desconocido'),
                ({prefijo + ':public_transport': 'platform;bus_stop'}, 'plataforma', 'desconocido'),
                ({prefijo + ':railway': 'halt'}, 'estacion', 'tren'),
                ({prefijo + ':railway': 'platform'}, 'plataforma', 'desconocido'),
                ({prefijo + ':highway': 'bus_stop'}, 'parada', 'bus_paradero'),
                ({prefijo + ':highway': 'platform'}, 'plataforma', 'bus_paradero'),
                ({prefijo + ':aerialway': 'station'}, 'estacion', 'cable'),
            ):
                self.assertEqual(op.estado_elemento(etiqueta)[0], estado, etiqueta)
                self.assertTrue(op.es_elemento(etiqueta), etiqueta)
                self.assertEqual(op.tipo_elemento(etiqueta), tipo, etiqueta)
                self.assertEqual(op.sistema_elemento(etiqueta), sistema, etiqueta)
            # Otras claves con el mismo prefijo no son señal
            self.assertFalse(op.marca_de_ciclo({prefijo + ':railway': 'light_rail', prefijo + ':highway': 'residential'}, prefijo))

    def test_ninguna_clave_personal_se_leida(self):
        prohibidas = ('name', 'phone', 'contact', 'email', 'website', 'ref', 'operator', 'addr', 'lat', 'lon', 'opening_hours', 'description')
        for clave in prohibidas:
            self.assertNotIn(clave, op.TAG_KEYS)
        import ast
        with open(os.path.join(AQUI, 'osm_paraderos.py'), encoding='utf-8') as archivo:
            fuente = archivo.read()
        arbol = ast.parse(fuente)
        doc_nodo = arbol.body[0].value if arbol.body and isinstance(arbol.body[0], ast.Expr) else None
        docstring = ast.get_docstring(arbol) or ''
        textos = []
        modulos = []
        for nodo in ast.walk(arbol):
            if isinstance(nodo, ast.Constant) and isinstance(nodo.value, str) and nodo is not doc_nodo:
                textos.append(nodo.value)
            if isinstance(nodo, ast.Import):
                modulos.extend(a.name for a in nodo.names)
            if isinstance(nodo, ast.ImportFrom) and nodo.module:
                modulos.append(nodo.module)
        restantes = [t for t in textos if t != docstring]
        self.assertFalse(any('gtfs' in t.lower() for t in restantes), 'el código no debe usar GTFS')
        self.assertFalse(any(m in ('urllib', 'requests', 'http', 'socket', 'urllib.request') for m in modulos))
        self.assertIn('gtfs', docstring.lower())
        self.assertEqual(op.FUENTE['licencia'], 'ODbL 1.0')
        self.assertEqual(op.FUENTE['atribucion'], '© OpenStreetMap contributors')
        self.assertIn('openstreetmap.org/copyright', op.FUENTE['url'])
        # La clave de fuente es española y nombra al distribuidor del extracto
        self.assertIn('fuente', op.FUENTE)
        self.assertNotIn('bron', op.FUENTE)
        self.assertIn('Geofabrik', op.FUENTE['fuente'])
        self.assertNotIn('--fecha', fuente, 'la fecha de extracción no se fija a mano')
        # La lista de etiquetas del PBF nunca se recorre: solo get dirigido por TAG_KEYS
        self.assertNotRegex(fuente, r'\bfor\s+\w+\s+in\s+\w+\.tags\b', 'no se recorre la lista de etiquetas')
        self.assertEqual(fuente.count('leer_etiquetas('), 3, 'escanear lee las etiquetas en las dos pasadas con leer_etiquetas')
        # Ejemplos de ruta partidos para que la guarda no marque esta prueba como ruta absoluta
        prefijos_locales = ('/Us' + 'ers/', '/ho' + 'me/')
        self.assertFalse(any(t.startswith(prefijos_locales) for t in textos), 'sin rutas absolutas en el código')


class TestCabecera(unittest.TestCase):
    def test_copia_los_campos_de_replicacion_de_la_cabecera(self):
        modulo = osmium_falso({
            'osmosis_replication_timestamp': '2026-12-30T21:21:26Z',
            'osmosis_replication_sequence_number': '5020',
            'osmosis_replication_base_url': 'https://download.geofabrik.de/south-america/colombia/updates',
        })
        r = op.leer_cabecera('co.osm.pbf', modulo)
        self.assertEqual(r, {
            'fecha_replicacion': '2026-12-30T21:21:26Z',
            'replicacion_secuencia': 5020,
            'replicacion_url': 'https://download.geofabrik.de/south-america/colombia/updates',
        })
        self.assertTrue(LectorFalso.instancias[-1].cerrado, 'el lector se cierra')

    def test_campos_ausentes_o_con_formato_inesperado_quedan_nulos(self):
        r = op.leer_cabecera('co.osm.pbf', osmium_falso({}))
        self.assertEqual(r, {'fecha_replicacion': None, 'replicacion_secuencia': None, 'replicacion_url': None})
        r = op.leer_cabecera('co.osm.pbf', osmium_falso({
            'osmosis_replication_timestamp': '2026-12-30 21:21:26 UTC',
            'osmosis_replication_sequence_number': 'abc',
            'osmosis_replication_base_url': 'http://ejemplo.invalid/updates',
        }))
        self.assertEqual(r, {'fecha_replicacion': None, 'replicacion_secuencia': None, 'replicacion_url': None})

    def test_archivo_que_no_es_pbf_es_error_explicito(self):
        with self.assertRaises(op.DatoInvalido):
            op.leer_cabecera('no-es-pbf.bin', osmium_falso(error=RuntimeError('no es un PBF')))

    def test_fecha_utc(self):
        self.assertEqual(op.fecha_utc(0), '1970-01-01T00:00:00Z')
        self.assertEqual(op.fecha_utc(1798740776), '2026-12-31T18:12:56Z')


class TestLecturaDeEtiquetas(unittest.TestCase):
    def test_get_dirigido_por_tag_keys_sin_recorrer_la_lista(self):
        etiquetas = EtiquetasFalsas({
            'highway': 'bus_stop', 'bus': 'yes', 'name': 'Paradero Secreto', 'phone': '+57 300 000 0000',
        })
        self.assertEqual(op.leer_etiquetas(etiquetas), {'highway': 'bus_stop', 'bus': 'yes'})
        # Pide exactamente las claves de la lista, una vez cada una, y ninguna ajena
        self.assertEqual(sorted(etiquetas.pedidas), sorted(op.TAG_KEYS))
        self.assertEqual(len(etiquetas.pedidas), len(set(op.TAG_KEYS)))
        # El doble falla si se recorre o se indexa: llegar aquí demuestra que no ocurrió
        with self.assertRaises(AssertionError):
            for _ in etiquetas:
                pass
        with self.assertRaises(AssertionError):
            etiquetas['highway']
        with self.assertRaises(AssertionError):
            etiquetas.get('name')
        # Sin claves de la lista, o solo con claves ajenas, el resultado queda vacío
        self.assertEqual(op.leer_etiquetas(EtiquetasFalsas({})), {})
        self.assertEqual(op.leer_etiquetas(EtiquetasFalsas({'name': 'Nada', 'ref': 'ABC-1'})), {})

    def test_rechaza_valores_que_no_son_texto(self):
        for valor in (123, b'bus_stop', True, ['bus_stop'], {'k': 'v'}):
            with self.assertRaises(op.DatoInvalido, msg=repr(valor)):
                op.leer_etiquetas(EtiquetasFalsas({'highway': valor}))
        # Una clave ausente devuelve None y se omite sin error
        self.assertEqual(op.leer_etiquetas(EtiquetasFalsas({'highway': None, 'bus': 'yes'})), {'bus': 'yes'})

    def test_escanear_con_doble_no_copia_etiquetas_ajenas(self):
        objetos = [
            RelacionFalso(10, {'type': 'public_transport', 'public_transport': 'stop_area', 'name': 'Área Secreta'},
                          miembros=[('n', 1, 'platform'), ('w', 2, 'stop'), ('x', 3, 'stop')]),
            RelacionFalso(11, {'type': 'route', 'railway': 'station', 'name': 'Estación Secreta'}),
            NodoFalso(1, {'highway': 'bus_stop', 'name': 'Paradero Secreto', 'phone': '+57 300 000 0000', 'bus': 'yes'}),
            ViaFalso(2, {'highway': 'residential', 'name': 'Calle Secreta'}),
            ViaFalso(3, {'public_transport': 'platform', 'ref': 'ABC-1'}),
        ]
        modulo, filtro, osm, claves = osmium_falso_escaneo(objetos)
        with mock.patch.dict(sys.modules, {'osmium': modulo, 'osmium.filter': filtro, 'osmium.osm': osm}):
            elementos, stop_areas = op.escanear('co.osm.pbf')
        # El KeyFilter recibe exactamente TAG_KEYS en las dos pasadas
        self.assertEqual(claves, [op.TAG_KEYS, op.TAG_KEYS])
        # La stop_area guarda sus miembros con tipo reconocido; el tipo x se descarta
        self.assertEqual(stop_areas, [{'id': 10, 'miembros': [
            {'tipo': 'node', 'ref': 1, 'rol': 'platform'}, {'tipo': 'way', 'ref': 2, 'rol': 'stop'},
        ]}])
        # Elementos: la relación sin type, el nodo y la vía de plataforma; la calle no
        self.assertEqual([(e['tipo_osm'], e['id']) for e in elementos], [('relation', 11), ('node', 1), ('way', 3)])
        self.assertEqual(elementos[0]['tags'], {'railway': 'station'})
        for e in elementos:
            self.assertTrue(set(e['tags']) <= set(op.TAG_KEYS), e)
        texto = json.dumps({'elementos': elementos, 'stop_areas': stop_areas}, ensure_ascii=False)
        for prohibido in ('Secreto', 'Secreta', '+57', 'ABC-1'):
            self.assertNotIn(prohibido, texto)
        # Los agregados de lo escaneado tampoco arrastran nada ajeno
        r = op.agregar(elementos, stop_areas)
        self.assertEqual(r['totales']['elementos'], 3)
        self.assertEqual(r['stop_areas']['lugares'], 3)
        self.assertNotIn('Secret', json.dumps(r, ensure_ascii=False))


class TestAgregados(unittest.TestCase):
    def datos(self):
        elementos = [
            el('node', 1, highway='bus_stop', public_transport='platform', bus='yes', name='Paradero Secreto'),
            el('way', 2, public_transport='platform', railway='platform', tram='yes', construction='yes'),
            el('node', 3, public_transport='stop_position', bus='yes', phone='+57 300 000 0000'),
            el('node', 4, highway='bus_stop', name='Suelto'),
            el('node', 5, public_transport='platform', railway='platform', tram='yes', abandoned='yes'),
            el('node', 6, public_transport='station', amenity='bus_station', bus='yes'),
            el('node', 7, railway='station', station='subway', opening_date='2028-03'),
            el('way', 8, highway='construction', construction='residential'),
        ]
        areas = [
            {'id': 20, 'miembros': [
                {'tipo': 'node', 'ref': 1, 'rol': 'platform'},
                {'tipo': 'way', 'ref': 2, 'rol': 'platform'},
                {'tipo': 'node', 'ref': 3, 'rol': 'stop'},
                {'tipo': 'node', 'ref': 5, 'rol': 'platform'},
                {'tipo': 'node', 'ref': 99, 'rol': 'platform'},
            ]},
            {'id': 30, 'miembros': [
                {'tipo': 'node', 'ref': 5, 'rol': 'platform'},
                {'tipo': 'node', 'ref': 6, 'rol': 'station'},
            ]},
        ]
        return elementos, areas

    def test_recuento_agregados_y_stop_area_sin_doble_conteo(self):
        elementos, areas = self.datos()
        r = op.agregar(elementos, areas)
        self.assertEqual(r['totales'], {'elementos': 7, 'ignorados': 1})
        self.assertEqual(sum(r['por_tipo'].values()), 7)
        self.assertEqual(sum(r['por_estado'].values()), 7)
        self.assertEqual(sum(v['total'] for v in r['por_sistema'].values()), 7)
        self.assertEqual(r['por_tipo'], {'estacion': 2, 'plataforma': 3, 'parada': 2, 'otro': 0})
        self.assertEqual(r['por_estado'], {
            'en_servicio': 0, 'en_obra': 1, 'cerrado': 1, 'propuesto': 0, 'en_conflicto': 0, 'sin_confirmar': 5,
        })
        self.assertEqual(r['por_sistema']['bus_paradero']['total'], 3)
        self.assertEqual(r['por_sistema']['bus_estacion']['total'], 1)
        self.assertEqual(r['por_sistema']['tranvia']['total'], 2)
        self.assertEqual(r['por_sistema']['metro']['total'], 1)
        self.assertEqual(r['por_sistema']['desconocido']['total'], 0)
        sa = r['stop_areas']
        self.assertEqual(sa['relaciones_stop_area'], 2)
        self.assertEqual(sa['grupos_con_miembros'], 2)
        self.assertEqual(sa['elementos_en_stop_area'], 5)
        self.assertEqual(sa['elementos_sueltos'], 2)
        self.assertEqual(sa['lugares'], 4)
        self.assertEqual(sa['elementos_en_varios_stop_areas'], 1)
        self.assertEqual(sa['miembros_declarados'], 7)
        self.assertEqual(sa['miembros_reconocidos'], 6)
        self.assertEqual(sa['miembros_no_reconocidos'], 1)
        self.assertEqual(sa['duplicados_agrupados'], 1)
        self.assertEqual(sa['miembros_por_rol'], {'stop': 1, 'platform': 4, 'station': 1, 'otro': 0})
        self.assertEqual(sa['plataformas_totales'], 3)
        self.assertEqual(sa['plataformas_en_stop_area'], 3)
        self.assertEqual(sa['plataformas_sueltas'], 0)
        self.assertEqual(sa['grupos_por_tamano'], {'1': 1, '2_3': 0, '4_7': 1, '8_mas': 0})
        self.assertEqual(sa['grupos_mixtos'], 1)
        self.assertEqual(sa['grupos_por_sistema']['bus_paradero'], 1)
        self.assertEqual(sa['grupos_por_sistema']['tranvia'], 1)
        self.assertEqual(sa['grupos_por_sistema']['bus_estacion'], 1)
        self.assertEqual(r['fechas_declaradas']['elementos_con_opening_date'], 1)
        self.assertEqual(r['por_estado']['sin_confirmar'], 5)
        texto = json.dumps(r, ensure_ascii=False)
        for prohibido in ('Paradero Secreto', 'Secreto', 'Suelto', '+57'):
            self.assertNotIn(prohibido, texto)
        self.assertEqual(set(r.keys()), {'totales', 'por_sistema', 'por_tipo', 'por_estado', 'fechas_declaradas', 'etiquetas', 'conflictos_senales', 'stop_areas'})
        self.assertEqual(r['etiquetas']['highway=bus_stop'], 2)
        self.assertEqual(r['etiquetas']['estado_obra_explicito'], 1)
        self.assertEqual(r['etiquetas']['estado_cerrado_explicito'], 1)
        self.assertEqual(r['etiquetas']['public_transport=platform'], 3)
        self.assertNotIn('"tags"', texto)

    def test_solapamiento_de_stop_areas(self):
        """Un elemento en varias stop_area cuenta una vez y va a la de menor id."""
        elementos = [el('node', 1, highway='bus_stop'), el('node', 2, highway='bus_stop')]
        areas = [
            {'id': 30, 'miembros': [{'tipo': 'node', 'ref': 1, 'rol': 'stop'}]},
            {'id': 20, 'miembros': [{'tipo': 'node', 'ref': 1, 'rol': 'stop'}, {'tipo': 'node', 'ref': 2, 'rol': 'stop'}]},
            {'id': 40, 'miembros': [{'tipo': 'node', 'ref': 1, 'rol': 'stop'}]},
            # stop_area anidada: la relación 20 es miembro de la 50; no se selecciona como elemento
            {'id': 50, 'miembros': [{'tipo': 'relation', 'ref': 20, 'rol': 'stop'}]},
            # el mismo miembro con dos roles en una misma área cuenta una vez como miembro
            {'id': 60, 'miembros': [{'tipo': 'node', 'ref': 2, 'rol': 'platform'}, {'tipo': 'node', 'ref': 2, 'rol': 'stop'}]},
        ]
        r = op.agregar(elementos, areas)
        sa = r['stop_areas']
        self.assertEqual(sa['relaciones_stop_area'], 5)
        # El nodo 1 está en tres áreas y el nodo 2 en dos; cada uno cuenta una vez y va a la de menor id (la 20)
        self.assertEqual(sa['elementos_en_varios_stop_areas'], 2)
        self.assertEqual(sa['duplicados_agrupados'], 2 + 1)
        self.assertEqual(sa['elementos_en_stop_area'], 2)
        self.assertEqual(sa['elementos_sueltos'], 0)
        self.assertEqual(sa['grupos_con_miembros'], 1)  # solo la 20, que recibe los dos nodos
        # La 30, la 40 y la 60 pierden sus miembros por la regla de menor id; la 50 solo contiene otra stop_area
        self.assertEqual(sa['grupos_sin_miembros_reconocidos'], 4)
        self.assertEqual(sa['lugares'], 1)
        self.assertEqual(sa['miembros_declarados'], 6)
        self.assertEqual(sa['miembros_reconocidos'], 5)
        self.assertEqual(sa['miembros_no_reconocidos'], 1)
        # Un miembro con dos roles en la misma área cuenta en ambos roles
        self.assertEqual(sa['miembros_por_rol'], {'stop': 5, 'platform': 1, 'station': 0, 'otro': 0})
        self.assertEqual(sa['grupos_por_tamano'], {'1': 0, '2_3': 1, '4_7': 0, '8_mas': 0})

    def test_duplicados_y_errores_explicitos(self):
        with self.assertRaises(op.DatoInvalido):
            op.agregar([el('node', 1, highway='bus_stop'), el('node', 1, highway='bus_stop')], [])
        with self.assertRaises(op.DatoInvalido):
            op.agregar([], [{'id': 1, 'miembros': []}, {'id': 1, 'miembros': []}])

    def test_sin_stop_areas_cada_elemento_es_un_lugar(self):
        elementos, _ = self.datos()
        r = op.agregar(elementos, [])
        sa = r['stop_areas']
        self.assertEqual(sa['relaciones_stop_area'], 0)
        self.assertEqual(sa['elementos_sueltos'], 7)
        self.assertEqual(sa['lugares'], 7)
        self.assertEqual(sa['plataformas_sueltas'], 3)

    def test_hash_de_contenido_ignora_fecha_duracion_y_orden_de_claves(self):
        elementos, areas = self.datos()
        a = op.agregar(elementos, areas)
        doc = {k: a[k] for k in op.CAMPOS_CONTENIDO if k in a}
        doc['filtro'] = op.FUENTE['filtro']
        doc['fecha_extraccion'] = '2027-01-01T00:00:00Z'
        doc['duracion_segundos'] = 1.0
        doc['fuente'] = op.FUENTE['fuente']
        doc['fecha_replicacion'] = '2026-12-30T21:21:26Z'
        h1 = op.calcular_contenido_sha256(doc)
        doc['fecha_extraccion'] = '2027-01-02T00:00:00Z'
        doc['duracion_segundos'] = 99.0
        doc['archivo_origen'] = 'otro.pbf'
        doc['fuente'] = 'otra fuente'
        doc['fecha_replicacion'] = None
        self.assertEqual(h1, op.calcular_contenido_sha256(doc))
        doc['totales'] = {'elementos': 999, 'ignorados': 0}
        self.assertNotEqual(h1, op.calcular_contenido_sha256(doc))

    def test_falta_pyosmium_es_error_explicito(self):
        with mock.patch.dict(sys.modules, {'osmium': None}):
            with self.assertRaises(op.DatoInvalido):
                op.cargar_osmium()

    def test_la_ayuda_no_ofrece_fijar_la_fecha_a_mano(self):
        salida = io.StringIO()
        with redirect_stdout(salida):
            with self.assertRaises(SystemExit) as contexto:
                op.main(['--help'])
        self.assertEqual(contexto.exception.code, 0)
        self.assertNotIn('--fecha', salida.getvalue())
        self.assertIn('--espera-sha256', salida.getvalue())


class TestArchivoReal(unittest.TestCase):
    def test_agregado_publicado_es_coherente(self):
        ruta = os.path.join(AQUI, 'datos', 'paraderos-osm.json')
        if not os.path.exists(ruta):
            self.skipTest('aún no existe el agregado')
        with open(ruta, encoding='utf-8') as archivo:
            doc = json.load(archivo)
        self.assertEqual(doc['licencia'], 'ODbL 1.0')
        self.assertEqual(doc['atribucion'], '© OpenStreetMap contributors')
        self.assertEqual(doc['archivo_origen_sha256'], '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f')
        self.assertEqual(doc['contenido_sha256'], op.calcular_contenido_sha256(doc))
        self.assertNotIn('bron', doc)
        self.assertEqual(doc['fuente'], op.FUENTE['fuente'])
        self.assertIn('Geofabrik', doc['fuente'])
        # Cabecera del PBF: replicación anterior o igual a la fecha del archivo, anterior a la extracción
        self.assertEqual(doc['fecha_replicacion'], '2026-12-30T21:21:26Z')
        self.assertEqual(doc['replicacion_secuencia'], 5020)
        self.assertEqual(doc['replicacion_url'], 'https://download.geofabrik.de/south-america/colombia/updates')
        self.assertLessEqual(doc['fecha_replicacion'], doc['fecha_archivo'])
        self.assertLess(doc['fecha_archivo'], doc['fecha_extraccion'])
        self.assertEqual(doc['archivo_origen'], 'co.osm.pbf')
        total = doc['totales']['elementos']
        self.assertEqual(sum(doc['por_tipo'].values()), total)
        self.assertEqual(sum(doc['por_estado'].values()), total)
        self.assertEqual(sum(v['total'] for v in doc['por_sistema'].values()), total)
        sa = doc['stop_areas']
        self.assertEqual(sa['elementos_en_stop_area'] + sa['elementos_sueltos'], total)
        self.assertEqual(sa['lugares'], sa['grupos_con_miembros'] + sa['elementos_sueltos'])
        self.assertEqual(sa['plataformas_en_stop_area'] + sa['plataformas_sueltas'], sa['plataformas_totales'])
        self.assertEqual(sa['miembros_reconocidos'] + sa['miembros_no_reconocidos'], sa['miembros_declarados'])
        self.assertEqual(sa['duplicados_agrupados'], sa['miembros_reconocidos'] - sa['elementos_en_stop_area'])
        self.assertGreater(total, 0)
        self.assertGreater(doc['por_estado']['en_obra'], 0)
        self.assertGreater(doc['por_estado']['sin_confirmar'], 0)
        self.assertLess(os.path.getsize(ruta), 5_000_000)


if __name__ == '__main__':
    unittest.main(verbosity=2)
