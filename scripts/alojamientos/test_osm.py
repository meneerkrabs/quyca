"""Pruebas del extractor de alojamientos de OpenStreetMap con un ejemplo sintético.

Uso:
  python scripts/alojamientos/test_osm.py
"""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

AQUI = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('osm_alojamientos', AQUI / 'osm.py')
modulo = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(modulo)

CLAVES_ESPERADAS = {
    'osm', 'tourism', 'nombre', 'calle', 'numero', 'ciudad', 'edificio',
    'habitaciones', 'area', 'lat', 'lon', 'municipio',
}


class ExtraerEjemplo(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.objetos, cls.resumen = modulo.extraer(str(AQUI / 'ejemplo.osm'))
        cls.por_id = {o['osm']: o for o in cls.objetos}

    def test_conjunto(self):
        self.assertEqual(sorted(self.por_id), ['n20', 'n24', 'w200', 'w201'])
        self.assertEqual(self.resumen['objetos'], 4)
        self.assertEqual(self.resumen['excluidos'], {'apartment': 1, 'motel': 1})
        self.assertEqual(self.resumen['sinNombre'], 1)
        self.assertEqual(self.resumen['limitesNivel6'], 1)

    def test_municipio_por_poligono(self):
        self.assertEqual(self.por_id['n20']['municipio'], 'MUNICIPIO PRUEBA')
        self.assertEqual(self.por_id['w200']['municipio'], 'MUNICIPIO PRUEBA')
        self.assertEqual(self.por_id['w201']['municipio'], 'MUNICIPIO PRUEBA')
        self.assertIsNone(self.por_id['n24']['municipio'])

    def test_geometria(self):
        self.assertAlmostEqual(self.por_id['w200']['lat'], 4.0225, places=3)
        self.assertAlmostEqual(self.por_id['w200']['lon'], -74.9775, places=3)
        self.assertTrue(self.por_id['w200']['area'])
        self.assertAlmostEqual(self.por_id['w201']['lat'], 4.02, places=3)
        self.assertAlmostEqual(self.por_id['w201']['lon'], -75.0, places=3)

    def test_solo_claves_y_etiquetas_permitidas(self):
        for objeto in self.objetos:
            self.assertEqual(set(objeto.keys()), CLAVES_ESPERADAS)
        texto = json.dumps(self.objetos, ensure_ascii=False)
        for prohibido in ('phone', 'email', 'website', 'operator', 'owner', 'Persona Falsa', 'falso@'):
            self.assertNotIn(prohibido, texto)
        self.assertEqual(self.por_id['n20']['habitaciones'], 42)
        self.assertEqual(self.por_id['n20']['calle'], 'Calle 26')
        self.assertEqual(self.por_id['n20']['numero'], '13-19')


class Ayudantes(unittest.TestCase):
    def test_entero(self):
        self.assertEqual(modulo.entero('42'), 42)
        self.assertEqual(modulo.entero(' 7 '), 7)
        self.assertIsNone(modulo.entero(''))
        self.assertIsNone(modulo.entero('x'))
        self.assertIsNone(modulo.entero('-3'))

    def test_limpiar(self):
        self.assertEqual(modulo.limpiar('  Hotel   Uno  '), 'Hotel Uno')
        self.assertEqual(modulo.limpiar(None), '')
        self.assertEqual(len(modulo.limpiar('a' * 300)), 180)

    def test_solo_etiquetas_permitidas_y_viviendas_fuera(self):
        # La privacidad depende de la selección de etiquetas, no de un filtro de nombres.
        for etiqueta in modulo.ETIQUETAS_PERMITIDAS:
            self.assertNotRegex(etiqueta.lower(), r'operator|owner|contact|phone|email|website|opening_hours')
        self.assertEqual(set(modulo.ETIQUETAS_PERMITIDAS), {
            'name', 'tourism', 'addr:housenumber', 'addr:street', 'addr:city', 'building', 'rooms',
        })
        # tourism=apartment es una vivienda que se alquila: queda fuera y se cuenta.
        self.assertEqual(modulo.EXCLUIDOS['apartment'], 'vivienda')
        self.assertEqual(modulo.EXCLUIDOS['motel'], 'fuera_de_alcance')
        for tipo in ('apartment', 'motel'):
            self.assertNotIn(tipo, modulo.TIPOS)
        self.assertEqual(len(modulo.TIPOS), len(set(modulo.TIPOS)))
        # El filtro de lectura solo pide los tipos que entran, los excluidos y el límite.
        self.assertEqual(len(modulo.PARES_FILTRO), len(modulo.TIPOS) + len(modulo.EXCLUIDOS) + 1)

    def test_datos_objeto_ignora_etiquetas_personales(self):
        etiquetas = {
            'tourism': 'guest_house', 'name': 'Posada Ficticia', 'rooms': '4', 'addr:street': 'Calle Ficticia',
            'operator': 'Persona Falsa', 'owner': 'Otra Persona Falsa', 'contact:phone': '0000000000',
            'phone': '0000000000', 'email': 'falso@example.invalid', 'contact:name': 'Tercera Persona Falsa',
        }
        objeto = modulo.datos_objeto('n1', etiquetas, 4.0, -75.0, False)
        self.assertEqual(set(objeto), CLAVES_ESPERADAS)
        self.assertEqual(objeto['nombre'], 'Posada Ficticia')
        self.assertEqual(objeto['habitaciones'], 4)
        texto = json.dumps(objeto, ensure_ascii=False)
        for prohibido in ('Persona Falsa', '0000000000', 'falso@', 'operator', 'owner'):
            self.assertNotIn(prohibido, texto)

    def test_main_escribe_metadatos(self):
        with tempfile.TemporaryDirectory() as carpeta:
            salida = Path(carpeta) / 'osm.json'
            codigo = modulo.main([str(AQUI / 'ejemplo.osm'), '--salida', str(salida), '--fecha', '2027-01-01'])
            self.assertEqual(codigo, 0)
            documento = json.loads(salida.read_text(encoding='utf8'))
            self.assertEqual(documento['licencia'], 'ODbL 1.0')
            self.assertEqual(documento['licentie'], 'ODbL 1.0')
            self.assertEqual(documento['fecha'], '2027-01-01')
            self.assertEqual(documento['bron'], 'https://www.openstreetmap.org')
            self.assertEqual(len(documento['objetos']), 4)


if __name__ == '__main__':
    unittest.main()
