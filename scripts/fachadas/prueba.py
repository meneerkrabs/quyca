import unittest
from cobertura import celda, pendiente

class Prueba(unittest.TestCase):
    def test_reanudar(self):
        self.assertTrue(pendiente(None, 'a'))
        self.assertFalse(pendiente({'revision':'a'}, 'a'))
        self.assertTrue(pendiente({'revision':'a'}, 'b'))
        self.assertEqual(celda(0,0), (8192,8192))

    def test_occlusion(self):
        from vincular import frentes
        from shapely import STRtree, box
        edificios = [box(-4,5,4,9),box(-4,12,4,14)]
        arbol = STRtree(edificios)
        self.assertEqual([v['indice'] for v in frentes(0,0,180,False,arbol)], [0])
        self.assertFalse(frentes(0,0,0,False,arbol))

if __name__ == '__main__': unittest.main()
