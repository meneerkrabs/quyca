import unittest
from cobertura import celda, pendiente

class Prueba(unittest.TestCase):
    def test_reanudar(self):
        self.assertTrue(pendiente(None, 'a'))
        self.assertFalse(pendiente({'revision':'a'}, 'a'))
        self.assertTrue(pendiente({'revision':'a'}, 'b'))
        self.assertEqual(celda(0,0), (8192,8192))

if __name__ == '__main__': unittest.main()
