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

    def test_limpieza(self):
        from lector import imagen
        with self.assertRaises(ValueError):
            with imagen(b'abc') as flujo:
                raise ValueError()
        self.assertTrue(flujo.closed)

    def test_cola(self):
        from medir import respuesta
        campos = dict(pisos=1,color='gris',vanos='vp',balcon=False,techo='plano')
        fila = dict(id=24,lector='humano',version='1',campos=campos)
        self.assertTrue(respuesta(fila))
        self.assertFalse(respuesta(dict(fila,version='')))
        self.assertFalse(respuesta(dict(fila,campos=dict(campos,pisos=2))))

    def test_abstencion(self):
        from medir import respuesta
        fila = dict(id=24,lector='revision',version='2',campos=dict(pisos=2,color=None,vanos=None,balcon=False,techo=None))
        self.assertTrue(respuesta(fila))
        self.assertFalse(respuesta(dict(fila,campos=dict(fila['campos'],pisos=True))))

    def test_por_piso(self):
        from segundo import aperturas
        self.assertEqual(list(aperturas('pv/-/v','p/v')),[(2,1),(0,1),(1,None)])
        self.assertEqual(list(aperturas('v',None)),[(1,None)])

    def test_medianeras(self):
        from tercero import proyectar, Image, np
        img = Image.new('RGB',(360,180))
        r = np.array([[1,0,0],[0,0,-1],[0,1,0]])
        for extremos in [((5,-8),(-3,-8)),((-3,-8),(5,-8))]:
            v = proyectar(img,extremos,(0,0),r)
            self.assertEqual([i for i in range(v.width) if v.getpixel((i,v.height-1))[1]], [44,45,596,597])

    def test_denominador(self):
        from segundo import valores
        self.assertEqual(valores(dict(vanos='pv/v-',balcon=False)),[None,None,3,'pv/v-',False,None])
        self.assertEqual(valores(dict(vanos=None)),[None]*6)

if __name__ == '__main__': unittest.main()
