#!/usr/bin/env python3
"""Pruebas sin PBF ni red de la selección, las unidades y los agregados de cauces."""
import ast
import calendar
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import datetime, timezone
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import osm_cauces as oc  # noqa: E402


def el(tipo, **tags):
    return {'tipo_osm': tipo, 'tags': tags}


class Etiqueta:
    """Imita una etiqueta de pyosmium: solo tiene `k` y `v`."""

    def __init__(self, k, v):
        self.k = k
        self.v = v


class ListaEtiquetas:
    """Doble de la lista de etiquetas de pyosmium: anota iteraciones y consultas `get`.

    Como la `TagList` real es iterable y ofrece `get(clave, por_defecto)`; el
    doble devuelve el primer valor con esa clave o `por_defecto` si no está.
    Cada iteración y cada consulta queda anotada para comprobar qué tocó el
    extractor y qué nunca llegó a memoria.
    """

    def __init__(self, *pares):
        self._pares = list(pares)
        self.iteraciones = 0
        self.consultas = []

    def __iter__(self):
        self.iteraciones += 1
        return iter([Etiqueta(k, v) for k, v in self._pares])

    def get(self, clave, por_defecto=None):
        self.consultas.append(clave)
        for k, v in self._pares:
            if k == clave:
                return v
        return por_defecto


class TestSeleccion(unittest.TestCase):
    def test_solo_categorias_de_cauces_cascadas_y_aguas_termales(self):
        self.assertEqual(oc.clasificar_elemento({'waterway': 'river'}), 'rio')
        self.assertEqual(oc.clasificar_elemento({'waterway': 'stream'}), 'arroyo')
        self.assertEqual(oc.clasificar_elemento({'waterway': 'waterfall'}), 'cascada')
        self.assertEqual(oc.clasificar_elemento({'natural': 'hot_spring'}), 'agua_termal')
        self.assertIsNone(oc.clasificar_elemento({'waterway': 'canal'}))
        self.assertIsNone(oc.clasificar_elemento({'natural': 'spring'}))
        self.assertIsNone(oc.clasificar_elemento({'natural': 'waterfall'}), 'la variante natural=waterfall no es cascada')
        self.assertIsNone(oc.clasificar_elemento({'natural': 'water;hot_spring'}), 'valores combinados no cuentan')
        self.assertEqual(oc.clasificar_elemento({}), None)
        # La prioridad es exclusiva: un objeto con dos señales se cuenta una vez.
        self.assertEqual(oc.senales({'waterway': 'waterfall', 'natural': 'hot_spring'}), ['cascada', 'agua_termal'])
        self.assertEqual(oc.clasificar_elemento({'waterway': 'waterfall', 'natural': 'hot_spring'}), 'cascada')
        self.assertEqual(oc.clasificar_elemento({'waterway': 'river', 'natural': 'hot_spring'}), 'rio')
        self.assertEqual(oc.clasificar_elemento({'waterway': 'stream', 'natural': 'hot_spring'}), 'arroyo')

    def test_claves_leidas_sin_datos_personales_ni_navegacion(self):
        prohibidas = (
            'name', 'nombre', 'phone', 'contact', 'email', 'website', 'ref', 'operator',
            'addr', 'lat', 'lon', 'boat', 'canoe', 'ship', 'navigable', 'motorboat',
        )
        for clave in prohibidas:
            self.assertNotIn(clave, oc.TAG_KEYS)
        self.assertEqual(set(oc.TAG_KEYS), {'waterway', 'natural', 'width', 'height'})
        self.assertEqual(set(oc.VALORES_FIJOS), {'waterway', 'natural'})
        self.assertEqual(oc.VALORES_FIJOS['waterway'], ('river', 'stream', 'waterfall'))
        self.assertEqual(oc.VALORES_FIJOS['natural'], ('hot_spring',))

        with open(os.path.join(AQUI, 'osm_cauces.py'), encoding='utf-8') as archivo:
            fuente = archivo.read()
        arbol = ast.parse(fuente)
        modulos = []
        for nodo in ast.walk(arbol):
            if isinstance(nodo, ast.Import):
                modulos.extend(a.name for a in nodo.names)
            if isinstance(nodo, ast.ImportFrom) and nodo.module:
                modulos.append(nodo.module)
        for prohibido in ('urllib', 'requests', 'http', 'socket', 'ftplib'):
            self.assertNotIn(prohibido, modulos)
        # La selección no puede volver a iterar la lista de etiquetas: cada uso de
        # `tags` dentro de etiquetas_permitidas es la consulta `tags.get(...)`.
        funcion = next(n for n in arbol.body if isinstance(n, ast.FunctionDef) and n.name == 'etiquetas_permitidas')
        usos = [n for n in ast.walk(funcion) if isinstance(n, ast.Name) and n.id == 'tags']
        self.assertTrue(usos, 'etiquetas_permitidas consulta la lista de etiquetas')
        for uso in usos:
            padre = next(p for p in ast.walk(funcion) if uso in ast.iter_child_nodes(p))
            self.assertIsInstance(padre, ast.Attribute, uso)
            self.assertEqual(padre.attr, 'get', uso)
        self.assertEqual([n for n in ast.walk(funcion) if isinstance(n, ast.comprehension)], [])
        self.assertIn('ODbL 1.0', oc.FUENTE['licencia'])
        self.assertIn('openstreetmap.org/copyright', oc.FUENTE['atribucion_url'])
        self.assertIn('geofabrik.de/south-america/colombia', oc.FUENTE['url'])

    def test_solo_se_copian_a_memoria_las_senales_fijas(self):
        lista = ListaEtiquetas(('name', 'Salto Inventado'), ('waterway', 'waterfall'),
                               ('phone', '+57 300 000 0000'), ('height', '25 m'),
                               ('tourism', 'attraction'), ('addr:city', 'Ciudad Ficticia'))
        self.assertEqual(oc.etiquetas_permitidas(lista), {'waterway': 'waterfall', 'height': '25 m'})
        self.assertEqual(lista.iteraciones, 0, 'la lista de etiquetas no se itera')
        # Valores libres en las claves de selección (por ejemplo un nombre) no se copian,
        # y sin señal de categoría tampoco se copian ancho ni alto.
        libre = ListaEtiquetas(('waterway', 'la Inventada'), ('natural', 'spring'),
                               ('name', 'Quebrada Ficticia'), ('width', '12'))
        self.assertEqual(oc.etiquetas_permitidas(libre), {})
        combinado = ListaEtiquetas(('natural', 'water;hot_spring'), ('width', '3'))
        self.assertEqual(oc.etiquetas_permitidas(combinado), {})
        self.assertEqual(oc.senales(oc.etiquetas_permitidas(combinado)), [])
        solo_dimension = ListaEtiquetas(('width', '10'), ('height', '4 m'), ('highway', 'residential'))
        self.assertEqual(oc.etiquetas_permitidas(solo_dimension), {})
        # Con señal de categoría sí se copian ancho y alto para clasificar la unidad.
        con_dimension = ListaEtiquetas(('natural', 'hot_spring'), ('width', '0'), ('height', ''))
        self.assertEqual(oc.etiquetas_permitidas(con_dimension), {'natural': 'hot_spring', 'width': '0', 'height': ''})
        texto = json.dumps(oc.etiquetas_permitidas(lista), ensure_ascii=False)
        for prohibido in ('Salto', '+57', 'Ciudad Ficticia', 'name', 'phone', 'tourism', 'addr'):
            self.assertNotIn(prohibido, texto)

    def test_la_lista_de_etiquetas_nunca_se_itera(self):
        """Cada clave fija se consulta con get; sin señal, ancho y alto ni se consultan."""
        cascada = ListaEtiquetas(('name', 'Salto Inventado'), ('waterway', 'waterfall'),
                                 ('phone', '+57 300 000 0000'), ('height', '25 m'),
                                 ('addr:city', 'Ciudad Ficticia'), ('natural', 'spring'))
        self.assertEqual(oc.etiquetas_permitidas(cascada), {'waterway': 'waterfall', 'height': '25 m'})
        self.assertEqual(cascada.iteraciones, 0, 'la lista de etiquetas no se itera')
        self.assertEqual(cascada.consultas, ['waterway', 'natural', 'width', 'height'])
        self.assertEqual(oc.clasificar_elemento(oc.etiquetas_permitidas(cascada)), 'cascada')

        # Sin señal de categoría, ancho y alto ni siquiera se consultan: su texto libre
        # (por ejemplo un nombre de quebrada en el ancho) nunca llega a memoria.
        sin_senal = ListaEtiquetas(('width', 'Quebrada Ficticia'), ('height', '4 m'),
                                   ('highway', 'residential'))
        self.assertEqual(oc.etiquetas_permitidas(sin_senal), {})
        self.assertEqual(sin_senal.iteraciones, 0)
        self.assertEqual(sin_senal.consultas, ['waterway', 'natural'])

        libre = ListaEtiquetas(('waterway', 'la Inventada'), ('natural', 'spring'),
                               ('width', '12'), ('name', 'Quebrada Ficticia'))
        self.assertEqual(oc.etiquetas_permitidas(libre), {})
        self.assertEqual(libre.iteraciones, 0)
        self.assertEqual(libre.consultas, ['waterway', 'natural'])

        # Con señal y sin ancho ni alto: las dos claves se consultan y no se copian.
        sola = ListaEtiquetas(('natural', 'hot_spring'))
        self.assertEqual(oc.etiquetas_permitidas(sola), {'natural': 'hot_spring'})
        self.assertEqual(sola.iteraciones, 0)
        self.assertEqual(sola.consultas, ['waterway', 'natural', 'width', 'height'])

    def test_clave_repetida_y_valores_de_seleccion_desconocidos(self):
        """Una clave repetida deja un solo valor; el valor de selección debe ser exacto."""
        repetida = ListaEtiquetas(('waterway', 'river'), ('waterway', 'canal'),
                                  ('width', '12'), ('width', 'Quebrada Ficticia'), ('height', ''))
        self.assertEqual(oc.etiquetas_permitidas(repetida), {'waterway': 'river', 'width': '12', 'height': ''})
        self.assertEqual(repetida.iteraciones, 0)
        self.assertEqual(len(oc.etiquetas_permitidas(repetida)), 3)
        for prohibido in ('canal', 'Quebrada Ficticia'):
            self.assertNotIn(prohibido, json.dumps(oc.etiquetas_permitidas(repetida), ensure_ascii=False))

        # Espacios, mayúsculas, variantes y valores combinados no son señales de categoría.
        for variante in ('hot_spring ', ' hot_spring', 'Hot_Spring', 'water;hot_spring', 'hot_spring;water'):
            lista = ListaEtiquetas(('natural', variante), ('width', '3'))
            self.assertEqual(oc.etiquetas_permitidas(lista), {}, variante)
            self.assertEqual(lista.consultas, ['waterway', 'natural'], variante)

        # Un ancho o alto desconocido de un elemento seleccionado solo sirve para clasificar
        # la unidad: el agregado publica el estado y nunca el texto.
        lista = ListaEtiquetas(('waterway', 'stream'), ('width', '3 leguas'), ('height', 'Quebrada Ficticia'))
        self.assertEqual(oc.etiquetas_permitidas(lista),
                         {'waterway': 'stream', 'width': '3 leguas', 'height': 'Quebrada Ficticia'})
        agregado = oc.agregar_elementos([{'tipo_osm': 'way', 'tags': oc.etiquetas_permitidas(lista)}])
        self.assertEqual(agregado['dimensiones']['ancho']['arroyo']['unidad_no_reconocida'], 1)
        self.assertEqual(agregado['dimensiones']['alto']['arroyo']['formato_invalido'], 1)
        for prohibido in ('leguas', 'Quebrada Ficticia', 'stream'):
            self.assertNotIn(prohibido, json.dumps(agregado, ensure_ascii=False))


class TestUnidades(unittest.TestCase):
    def test_estados_de_unidad(self):
        self.assertEqual(oc.clasificar_unidad(None), 'ausente')
        self.assertEqual(oc.clasificar_unidad(''), 'vacio')
        self.assertEqual(oc.clasificar_unidad('   '), 'vacio')

        for valido in ('12', '12.5', '12,5', '.5', '12 m', '12m', '12 M', '3 metros', '4 metro', '38.79 m', '0,2', '1,5'):
            self.assertEqual(oc.clasificar_unidad(valido), 'valido_metros', valido)
        for convertible in ('1 km', '150 cm', '250mm', '30 ft', '5 pies', '12 in', '2 yd', '1 milla', '2 kilómetros'):
            self.assertEqual(oc.clasificar_unidad(convertible), 'valido_unidad_convertible', convertible)

        for no_positivo in ('0', '0 m', '0,0', '0.0'):
            self.assertEqual(oc.clasificar_unidad(no_positivo), 'no_positivo', no_positivo)
        for invalido in ('-2', '-2 m', '-0.0', '20;30;60', '10;5;6', '2 - 5', '20-30', 'Quebrada Ficticia',
                         '12 m (aprox)', '1,2.3', 'NaN', 'inf', '3 m2', 'uno', '12,5 m.', "30'", '1 200'):
            self.assertEqual(oc.clasificar_unidad(invalido), 'formato_invalido', invalido)
        for unidad in ('3 leguas', '5 varas', '2 blocks', '7 kg', '10 s', '0 leguas'):
            self.assertEqual(oc.clasificar_unidad(unidad), 'unidad_no_reconocida', unidad)

    def test_signos_no_ascii_no_se_pierden(self):
        """Quitar un signo cambiaría el valor: `\u22122 m` no es 2 m ni `2\u20135 m` es 25 m."""
        for invalido in ('\u22122 m', '\u22122', '\uff0d2 m', '\u20132 m', '2\u20135 m', '2\u20145 m', '2\u22125',
                         '2\u20105 m', '2\u20115', '2\u20265', '\u22485 m', '\u22645 m', '\u00b15 m', '5\u00b0',
                         '12\u00b2', '3 m\u00b2', '\u00bd', '1\u00bd m', '2\u00d75 m', '1\u066b5', '1\u20195 m',
                         '30\u2032', '12\u200bm', '1\u200b2', '\uff11\uff12 m', '\u0661\u0662 m',
                         '5 \u339e', '5 \u212am', '5 \uff4d', '5 \u043c', '1\u03012', '12 m\u20ac', '\u6c345 m'):
            with self.subTest(valor=ascii(invalido)):
                self.assertEqual(oc.clasificar_unidad(invalido), 'formato_invalido')

    def test_tildes_solo_en_alias_reconocidos(self):
        for convertible in ('2 kilómetros', '2 KILÓMETROS', '2 kilo\u0301metros', '1 kilómetro', '5 centímetros',
                            '1 centímetro', '5 mili\u0301metros', '1 milímetro', '2 kilometros'):
            with self.subTest(valor=ascii(convertible)):
                self.assertEqual(oc.clasificar_unidad(convertible), 'valido_unidad_convertible')
        for otra in ('2 métros', '3 \u1e3f', '3 m\u0301', '5 piés', '2 años'):
            with self.subTest(valor=ascii(otra)):
                self.assertNotIn(oc.clasificar_unidad(otra), ('valido_metros', 'valido_unidad_convertible'))
        # El espacio duro separa igual que el espacio normal y no altera el número.
        self.assertEqual(oc.clasificar_unidad('12\u00a0m'), 'valido_metros')
        self.assertEqual(oc.clasificar_unidad('1\u00a0200'), 'formato_invalido')

    def test_no_devuelve_valores_brutos(self):
        permitidos = set(oc.ESTADOS_UNIDAD)
        for bruto in (None, '', '12', '3 metros', '0', '20;30', '3 leguas', 'Quebrada Ficticia'):
            self.assertIn(oc.clasificar_unidad(bruto), permitidos)


class TestAgregados(unittest.TestCase):
    def datos(self):
        return [
            el('way', waterway='river', width='12', height='ausente'),
            el('way', waterway='river', width='0,5', name='Rio Secreto'),
            el('way', waterway='river', width='2 - 5'),
            el('way', waterway='river', width='30 ft'),
            el('node', waterway='river'),
            el('relation', waterway='river'),
            el('way', waterway='stream', width='3 leguas'),
            el('way', waterway='stream', width='0'),
            el('way', waterway='stream', height='4 m'),
            el('node', waterway='stream'),
            el('node', waterway='waterfall', height='25 m', width='5'),
            el('way', waterway='waterfall', height='10', name='Salto Inventado'),
            el('relation', waterway='waterfall'),
            el('node', natural='hot_spring'),
            el('way', natural='hot_spring', width='4', phone='+57 300 000 0000'),
            el('node', natural='spring'),
            el('way', waterway='canal', width='10'),
        ]

    def test_recuento_por_categoria_tipo_y_dimension(self):
        agregado = oc.agregar_elementos(self.datos())
        self.assertEqual(agregado['totales'], {
            'segmentos_rio': 4,
            'segmentos_arroyo': 3,
            'segmentos': 7,
            'cascadas': 3,
            'aguas_termales': 2,
            'elementos': 12,
            'ignorados': 3,
            'solapes': 0,
        })
        self.assertEqual(agregado['por_tipo']['rio'], {'segmentos': 4, 'cerrados': 0})
        self.assertEqual(agregado['por_tipo']['arroyo'], {'segmentos': 3, 'cerrados': 0})
        self.assertEqual(agregado['por_tipo']['cascada'], {'total': 3, 'nodo': 1, 'via': 1, 'relacion': 1})
        self.assertEqual(agregado['por_tipo']['agua_termal'], {'total': 2, 'nodo': 1, 'via': 1, 'relacion': 0})

        ancho_rio = agregado['dimensiones']['ancho']['rio']
        self.assertEqual(ancho_rio['valido_metros'], 2)
        self.assertEqual(ancho_rio['valido_unidad_convertible'], 1)
        self.assertEqual(ancho_rio['formato_invalido'], 1)
        self.assertEqual(ancho_rio['ausente'], 0)
        self.assertEqual(sum(ancho_rio.values()), 4)
        ancho_arroyo = agregado['dimensiones']['ancho']['arroyo']
        self.assertEqual(ancho_arroyo['unidad_no_reconocida'], 1)
        self.assertEqual(ancho_arroyo['no_positivo'], 1)
        self.assertEqual(ancho_arroyo['ausente'], 1)
        self.assertEqual(sum(ancho_arroyo.values()), 3)
        alto_arroyo = agregado['dimensiones']['alto']['arroyo']
        self.assertEqual(alto_arroyo['valido_metros'], 1)
        self.assertEqual(sum(alto_arroyo.values()), 3)
        alto_cascada = agregado['dimensiones']['alto']['cascada']
        self.assertEqual(alto_cascada['valido_metros'], 2)
        self.assertEqual(alto_cascada['ausente'], 1)
        self.assertEqual(sum(alto_cascada.values()), 3)
        ancho_termal = agregado['dimensiones']['ancho']['agua_termal']
        self.assertEqual(ancho_termal['valido_metros'], 1)
        self.assertEqual(ancho_termal['ausente'], 1)
        self.assertEqual(sum(ancho_termal.values()), 2)
        totales_por_categoria = {'rio': 4, 'arroyo': 3, 'cascada': 3, 'agua_termal': 2}
        for dimension in ('ancho', 'alto'):
            for categoria in oc.CATEGORIAS:
                self.assertEqual(
                    sum(agregado['dimensiones'][dimension][categoria].values()),
                    totales_por_categoria[categoria],
                )
        disp = oc.disponibilidad(agregado)
        self.assertEqual(disp['rio']['ancho_valido_en_metros'], 3)
        self.assertEqual(disp['arroyo']['ancho_valido_en_metros'], 0)
        self.assertEqual(disp['arroyo']['alto_valido_en_metros'], 1)
        self.assertEqual(disp['cascada']['ancho_valido_en_metros'], 1)
        self.assertEqual(disp['cascada']['alto_valido_en_metros'], 2)
        self.assertEqual(disp['agua_termal']['ancho_valido_en_metros'], 1)
        self.assertEqual(disp['agua_termal']['alto_valido_en_metros'], 0)

        texto = json.dumps(agregado, ensure_ascii=False)
        for prohibido in ('Rio Secreto', 'Salto Inventado', '+57', 'phone', 'name', 'waterway',
                          'natural', 'width', 'height', 'leguas', 'ft', '0,5'):
            self.assertNotIn(prohibido, texto)

    def test_solapes_cuentan_una_sola_vez(self):
        agregado = oc.agregar_elementos([
            el('node', waterway='waterfall', natural='hot_spring', height='30 m'),
            el('node', natural='hot_spring'),
            # Nodo de río con segunda señal: se ignora como segmento, pero el solape se cuenta.
            el('node', waterway='river', natural='hot_spring'),
            el('way', waterway='stream', natural='hot_spring', width='2'),
            el('way', waterway='river', natural='waterfall', width='8'),
        ])
        self.assertEqual(agregado['totales']['solapes'], 3)
        self.assertEqual(agregado['totales']['cascadas'], 1)
        self.assertEqual(agregado['totales']['aguas_termales'], 1)
        self.assertEqual(agregado['totales']['segmentos_arroyo'], 1)
        self.assertEqual(agregado['totales']['segmentos_rio'], 1)
        self.assertEqual(agregado['totales']['ignorados'], 1)
        self.assertEqual(agregado['totales']['elementos'], 4)
        self.assertEqual(agregado['dimensiones']['alto']['cascada']['valido_metros'], 1)
        self.assertEqual(agregado['dimensiones']['alto']['agua_termal']['ausente'], 1)
        self.assertEqual(agregado['dimensiones']['ancho']['arroyo']['valido_metros'], 1)
        self.assertLessEqual(agregado['totales']['solapes'], agregado['totales']['elementos'] + agregado['totales']['ignorados'])

    def test_cerrados_y_tipo_desconocido(self):
        agregado = oc.agregar_elementos([
            {'tipo_osm': 'way', 'cerrado': True, 'tags': {'waterway': 'river'}},
            {'tipo_osm': 'way', 'cerrado': False, 'tags': {'waterway': 'stream'}},
        ])
        self.assertEqual(agregado['por_tipo']['rio']['cerrados'], 1)
        self.assertEqual(agregado['por_tipo']['arroyo']['cerrados'], 0)
        with self.assertRaises(oc.DatoInvalido):
            oc.agregar_elementos([{'tipo_osm': 'area', 'tags': {'waterway': 'river'}}])


class TestCabeceraYContenido(unittest.TestCase):
    def test_fecha_sale_de_la_cabecera_del_pbf(self):
        self.assertEqual(oc.fecha_cabecera({'osmosis_replication_timestamp': '2026-12-30T21:21:26Z'}), '2026-12-30T21:21:26Z')
        self.assertEqual(oc.fecha_cabecera({'timestamp': '2026-12-30T21:21:26Z'}), '2026-12-30T21:21:26Z')
        self.assertEqual(oc.fecha_cabecera({'timestamp': '2020-01-02T03:04:05Z', 'osmosis_replication_timestamp': '2026-12-30T21:21:26Z'}), '2026-12-30T21:21:26Z')
        with self.assertRaises(oc.DatoInvalido):
            oc.fecha_cabecera({})
        with self.assertRaises(oc.DatoInvalido):
            oc.fecha_cabecera({'timestamp': 'ayer'})

    def test_fecha_de_extraccion_es_el_reloj_utc_real(self):
        texto = oc.fecha_actual_utc()
        self.assertRegex(texto, r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$')
        momento = datetime.strptime(texto, oc.FORMATO_FECHA).replace(tzinfo=timezone.utc)
        self.assertLess(abs((datetime.now(timezone.utc) - momento).total_seconds()), 60)

    def test_fecha_de_archivo_sale_de_la_hora_de_modificacion(self):
        con_temporal = tempfile.NamedTemporaryFile(suffix='.bin', delete=False)
        con_temporal.close()
        ruta = con_temporal.name
        try:
            momento = calendar.timegm((2026, 12, 31, 18, 12, 56))
            os.utime(ruta, (momento, momento))
            self.assertEqual(oc.fecha_archivo_utc(ruta), '2026-12-31T18:12:56Z')
        finally:
            os.remove(ruta)

    def test_la_cli_no_deja_fijar_la_fecha_de_extraccion(self):
        with open(os.path.join(AQUI, 'osm_cauces.py'), encoding='utf-8') as archivo:
            fuente = archivo.read()
        self.assertNotIn('--fecha', fuente)
        with redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit) as contexto:
                oc.main(['--fecha', '2030-01-01T00:00:00Z', 'no-existe.pbf', 'tampoco-existe.json'])
        self.assertEqual(contexto.exception.code, 2)
        self.assertFalse(os.path.exists('tampoco-existe.json'))

    def test_documento_sin_datos_individuales_y_hash_estable(self):
        agregado = oc.agregar_elementos([el('way', waterway='river', width='12 m')])
        self.assertEqual(agregado['totales']['solapes'], 0)
        fuente = {'archivo': 'co.osm.pbf', 'bytes': 1, 'sha256': 'a' * 64,
                  'fecha': '2026-12-30T21:21:26Z', 'pyosmium_version': '4.4.0'}
        documento = oc.construir_documento(agregado, fuente, {
            'fecha_archivo': '2026-12-31T00:00:00Z',
            'fecha_extraccion': '2027-01-01T00:00:00Z',
            'duracion_segundos': 1.2,
        })
        documento_dos = oc.construir_documento(agregado, fuente, {
            'fecha_archivo': '2026-12-31T00:00:00Z',
            'fecha_extraccion': '2027-01-01T01:02:03Z',
            'duracion_segundos': 99.9,
        })
        self.assertEqual(documento['contenido_sha256'], documento_dos['contenido_sha256'])
        self.assertEqual(documento['fuente']['fecha'], '2026-12-30T21:21:26Z')
        self.assertEqual(documento['fuente']['licencia'], 'ODbL 1.0')
        self.assertEqual(documento['fuente']['conjunto'], 'OpenStreetMap, extracto de Colombia de Geofabrik')
        texto = json.dumps(documento, ensure_ascii=False).lower()
        for prohibido in ('"name"', '"phone"', '"email"', '"lat"', '"lon"', '"boat"', '"canoe"',
                          '"ship"', '"naveg', 'bevaar', 'waterway', 'hot_spring', 'waterfall',
                          '"width"', '"height"', '\u2014'):
            self.assertNotIn(prohibido, texto)
        self.assertEqual(set(documento), set(oc.CAMPOS_CONTENIDO) | {
            'contenido_sha256', 'fecha_archivo', 'fecha_extraccion', 'duracion_segundos'})

    def test_prosa_con_tildes_y_claves_sin_tilde(self):
        prosa = ' '.join((oc.TITULO, oc.METODO, oc.FUENTE['nota'], *oc.LIMITACIONES))
        self.assertTrue(any(c in 'áéíóúÁÉÍÓÓüñ' for c in prosa), 'la prosa española lleva tildes')
        for raya in ('\u2014', '\u2013'):
            self.assertNotIn(raya, prosa)
        for clave in (*oc.ESTADOS_UNIDAD, *oc.CATEGORIAS, *oc.NOMBRES_DIMENSION.values(),
                      'solapes', 'via', 'relacion', 'nodo', 'valido_metros', 'formato_invalido'):
            self.assertTrue(clave.isascii() and clave.islower(), clave)

    def test_metadatos_fijos_independientes_del_codigo(self):
        """Valores escritos aquí a mano: no se derivan de las constantes que se comprueban."""
        self.assertEqual(oc.FUENTE, {
            'conjunto': 'OpenStreetMap, extracto de Colombia de Geofabrik',
            'url': 'https://download.geofabrik.de/south-america/colombia.html',
            'atribucion_url': 'https://www.openstreetmap.org/copyright',
            'autor': '© OpenStreetMap contributors',
            'atribucion': '© OpenStreetMap contributors',
            'licencia': 'ODbL 1.0',
            'licencia_url': 'https://opendatacommons.org/licenses/odbl/1-0/',
            'nota': 'Datos de OpenStreetMap bajo ODbL 1.0; la salida es un resumen agregado sin objetos individuales.',
        })
        self.assertEqual(oc.ESQUEMA, 'quyca.cauces.v1')
        self.assertEqual(oc.TITULO, 'Cauces, cascadas y aguas termales de Colombia en OpenStreetMap')
        # El texto literal del método y las limitaciones está fijado en test/cauces.test.mjs.
        with open(os.path.join(AQUI, 'datos', 'cauces-osm.json'), encoding='utf-8') as archivo:
            publicado = json.load(archivo)
        self.assertEqual(oc.METODO, publicado['metodo'])
        self.assertEqual(oc.LIMITACIONES, publicado['limitaciones'])


class TestProteccionDeLaFuente(unittest.TestCase):
    """Solo archivos sintéticos temporales; la lectura del PBF se sustituye por dobles.

    Con los dobles la corrida llega hasta la escritura: sin protección, el
    contenido de la fuente sintética se perdería de verdad.
    """

    CONTENIDO = b'fuente sintetica, no es un PBF\n'

    def setUp(self):
        temporal = tempfile.TemporaryDirectory(prefix='cauces-fuente-')
        self.addCleanup(temporal.cleanup)
        self.dir = temporal.name
        self.fuente = self.ruta('persona-ficticia.osm.pbf')
        self.restaurar()

    def restaurar(self):
        with open(self.fuente, 'wb') as archivo:
            archivo.write(self.CONTENIDO)

    def ruta(self, *partes):
        return os.path.join(self.dir, *partes)

    def leer(self, ruta):
        with open(ruta, 'rb') as archivo:
            return archivo.read()

    def correr(self, pbf, salida, escanear=None):
        def escaneo_normal(*_):
            return [el('way', waterway='river', width='12 m')]

        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(oc, 'cargar_osmium', return_value=object()), \
                mock.patch.object(oc, 'leer_cabecera', return_value='2026-12-30T21:21:26Z'), \
                mock.patch.object(oc, 'version_pyosmium', return_value='4.4.0'), \
                mock.patch.object(oc, 'escanear', side_effect=escanear or escaneo_normal), \
                redirect_stdout(out), redirect_stderr(err):
            codigo = oc.main([pbf, salida])
        return codigo, out.getvalue() + err.getvalue()

    def comprobar_rechazo(self, pbf, salida):
        self.restaurar()
        antes = sorted(os.listdir(self.dir))
        codigo, mensajes = self.correr(pbf, salida)
        self.assertEqual(self.leer(self.fuente), self.CONTENIDO, 'la fuente queda intacta')
        self.assertEqual(codigo, 1)
        self.assertIn('mismo archivo', mensajes)
        self.assertEqual(sorted(os.listdir(self.dir)), antes, 'sin archivos nuevos ni borrados')

    def test_rutas_iguales(self):
        os.mkdir(self.ruta('sub'))
        nombre = os.path.basename(self.fuente)
        formas = {
            'igual': self.fuente,
            'con punto': self.ruta('.', nombre),
            'con dos puntos': self.ruta('sub', '..', nombre),
            'relativa': os.path.relpath(self.fuente, os.path.realpath(os.curdir)),
        }
        for forma, salida in formas.items():
            with self.subTest(forma=forma):
                self.comprobar_rechazo(self.fuente, salida)

    def test_enlaces_simbolicos(self):
        enlace, cadena, carpeta = self.ruta('enlace.json'), self.ruta('cadena.json'), self.ruta('carpeta')
        os.symlink(self.fuente, enlace)
        os.symlink(enlace, cadena)
        os.symlink(self.dir, carpeta)
        por_carpeta = os.path.join(carpeta, os.path.basename(self.fuente))
        casos = {
            'salida enlazada': (self.fuente, enlace),
            'cadena de enlaces': (self.fuente, cadena),
            'fuente enlazada': (enlace, self.fuente),
            'mismo enlace': (enlace, enlace),
            'carpeta enlazada': (self.fuente, por_carpeta),
        }
        for caso, (pbf, salida) in casos.items():
            with self.subTest(caso=caso):
                self.comprobar_rechazo(pbf, salida)
        self.assertTrue(os.path.islink(enlace) and os.path.islink(cadena))

    def test_enlaces_duros(self):
        duro, hacia_duro = self.ruta('duro.json'), self.ruta('hacia-duro.json')
        os.link(self.fuente, duro)
        os.symlink(duro, hacia_duro)
        casos = {
            'salida': (self.fuente, duro),
            'fuente': (duro, self.fuente),
            'simbólico hacia duro': (self.fuente, hacia_duro),
        }
        for caso, (pbf, salida) in casos.items():
            with self.subTest(caso=caso):
                self.comprobar_rechazo(pbf, salida)
        self.assertTrue(os.path.samefile(self.fuente, duro))

    def test_enlace_creado_durante_la_lectura(self):
        """La salida pasa a ser la fuente después de la primera comprobación."""
        for tipo, crear in (('simbolico', os.symlink), ('duro', os.link)):
            with self.subTest(tipo=tipo):
                self.restaurar()
                salida = self.ruta('durante-' + tipo + '.json')

                def escanear(*_):
                    crear(self.fuente, salida)
                    return [el('way', waterway='river')]

                codigo, mensajes = self.correr(self.fuente, salida, escanear)
                self.assertEqual(self.leer(self.fuente), self.CONTENIDO)
                self.assertEqual(codigo, 1)
                self.assertIn('mismo archivo', mensajes)
                self.assertEqual([n for n in os.listdir(self.dir) if n.endswith('.tmp')], [])

    def test_salida_distinta_se_escribe_con_etiqueta_fija(self):
        salida, enlace = self.ruta('salida.json'), self.ruta('enlace-salida.json')
        os.symlink(salida, enlace)
        for destino in (salida, enlace):
            with open(salida, 'w', encoding='utf-8') as archivo:
                archivo.write('anterior')
            codigo, mensajes = self.correr(self.fuente, destino)
            self.assertEqual(codigo, 0, mensajes)
            texto = self.leer(salida).decode('utf-8')
            # El nombre real es libre y puede llevar datos personales: ni se publica ni se imprime.
            self.assertEqual(json.loads(texto)['fuente']['archivo'], 'co.osm.pbf')
            self.assertNotIn('persona-ficticia', texto + mensajes)
            self.assertNotIn(self.dir, texto + mensajes)
            self.assertEqual(self.leer(self.fuente), self.CONTENIDO)
        self.assertTrue(os.path.islink(enlace))
        self.assertEqual(sorted(os.listdir(self.dir)),
                         sorted([os.path.basename(self.fuente), 'salida.json', 'enlace-salida.json']))

    def test_errores_sin_nombre_de_archivo(self):
        def falla(*_):
            raise RuntimeError('no se abre ' + self.fuente)

        casos = {
            'lectura': (self.fuente, self.ruta('a.json'), falla),
            'sin PBF': (self.ruta('persona-ficticia-2.pbf'), self.ruta('a.json'), None),
            'sin carpeta': (self.fuente, self.ruta('persona-ficticia', 'a.json'), None),
            'salida es carpeta': (self.fuente, self.dir, None),
        }
        for caso, (pbf, salida, escanear) in casos.items():
            with self.subTest(caso=caso):
                codigo, mensajes = self.correr(pbf, salida, escanear)
                self.assertEqual(codigo, 1)
                self.assertIn('error:', mensajes)
                self.assertNotIn('persona-ficticia', mensajes)
                self.assertNotIn(self.dir, mensajes)


if __name__ == '__main__':
    unittest.main(verbosity=2)
