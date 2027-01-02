import unittest
from cobertura import celda, pendiente

class Prueba(unittest.TestCase):
    def test_luz_de_pared(self):
        from candelaria import pared
        import numpy as np
        blanco = pared(np.array([155.,162.,176.]),'blanco')
        self.assertGreater(min(blanco),225)
        self.assertLess(np.ptp(blanco),8)
        azul = pared(np.array([70.,130.,198.]),'blanco')
        self.assertGreater(azul[2]-azul[0],110)
        crema = pared(np.array([204.,185.,149.]),'amarillo')
        self.assertGreater(crema[1]-crema[2],36)
        self.assertGreater(crema[0],225)
        self.assertLess(max(pared(np.array([120.,60.,55.]),'amarillo')),160)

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

    def test_lote_reanudable(self):
        import json, tempfile
        from lotes import preparar, Image, Path, nombre, montar
        with tempfile.TemporaryDirectory() as carpeta:
            raiz = Path(carpeta)
            (raiz/'vistas').mkdir()
            vistas = [dict(autor='ejemplo',foto=str(j),fecha=123) for j in range(3)]
            f = dict(id=1,huella=4,arista=0,vistas=vistas)
            for v in vistas:
                Image.new('RGB',(720,300),'red').save(raiz/'vistas'/nombre(f,v))
            (raiz/'cruce.json').write_text(json.dumps(dict(total=1,frentes=[f])))
            (raiz/'revision-barrio.json').write_text(json.dumps({'1':dict(usar='132',tapar=[[5,5,10,10]])}))
            preparar(raiz)
            lote = raiz/'candelaria/lote-01'
            foto = lote/'1.jpg'; fecha = foto.stat().st_mtime_ns
            with Image.open(foto) as img:
                self.assertLessEqual(img.width,1600)
                self.assertLess(img.getpixel((120,20))[0],60)
            fila = json.loads((lote/'lote.jsonl').read_text())
            self.assertEqual(set(fila),{'id','archivo','fotos','licencia'})
            self.assertEqual([v['foto'] for v in fila['fotos']],['0','2','1'])
            preparar(raiz)
            self.assertEqual(fecha,foto.stat().st_mtime_ns)
            for usar in ('0','11','4',''):
                with self.assertRaises(ValueError): montar(raiz,f,dict(usar=usar))

    def test_estilo_barrio(self):
        from fichas import ficha, COLORES
        campos = dict(pisos=None,color=None,vanos=None,balcon=None,techo=None)
        e = dict(lector='prueba',version='4',campos=campos)
        f = dict(huella=3,arista=2,extremos=[[0,0],[4,0]],vistas=[dict(autor='ejemplo',fecha=123,foto='4',lado=-1)])
        muestra = [dict(pisos=1,color='azul',vanos='vp',balcon=True,techo='plano')]
        c = ficha(e,f,muestra)
        self.assertEqual((c['nivel'],c['pared'],c['vanos']),('C',COLORES['azul'],'vp'))
        self.assertEqual(set(c['origen'].values()),{'estimado'})
        campos.update(balcon=False,pisos=2)
        b = ficha(e,f,muestra)
        self.assertEqual((b['nivel'],b['versionLector'],b['lector']),('B','4','prueba'))
        self.assertEqual(b['origen']['balcon'],'visto')
        self.assertFalse(b['balcon'])
        self.assertEqual(len(b['vanos'].split('/')),2)

    def test_claves_repetidas(self):
        from fichas import leer
        from unittest.mock import Mock
        archivo = Mock()
        archivo.read_text.return_value = ('{"id":1,"id":2,"lector":"prueba","version":"1",'
            '"campos":{"pisos":1,"color":null,"vanos":null,"balcon":null,"techo":null}}')
        with self.assertRaises(ValueError): leer(archivo,{1,2})

    def test_control_parcial(self):
        import json, tempfile
        from contextlib import redirect_stdout
        from io import StringIO
        from pathlib import Path
        from segundo import puntuar
        with tempfile.TemporaryDirectory() as carpeta:
            raiz = Path(carpeta)
            c = dict(pisos=1,color='azul',vanos='vp',balcon=False,techo=None)
            (raiz/'entregadas.json').write_text(json.dumps([dict(id=i) for i in range(80)]))
            (raiz/'referencia-candelaria.json').write_text(json.dumps(dict.fromkeys(range(40),c)))
            archivo = raiz/'lecturas.jsonl'
            archivo.write_text('\n'.join(json.dumps(dict(id=i,lector='prueba',version='1',campos=c)) for i in (0,50)))
            with redirect_stdout(StringIO()) as salida: puntuar(raiz,archivo,'candelaria')
            self.assertIn('pisos 1 1 40',salida.getvalue())
            self.assertIn('techo 0 0 0',salida.getvalue())

if __name__ == '__main__': unittest.main()