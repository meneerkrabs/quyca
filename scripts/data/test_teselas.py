"""Contratos de frontera del constructor QTS1. Ejecutar con python scripts/data/test_teselas.py."""
import struct
import unittest
import zlib
import shapely as s
import numpy as np
import teselas as q


def seccion(datos, i):
    tabla = list(struct.iter_unpack('<II', datos[40:104]))
    inicio = 104 + sum(n for _, n in tabla[:i])
    return zlib.decompress(datos[inicio:inicio + tabla[i][1]])


class Frontera(unittest.TestCase):
    def setUp(self):
        r = q.Recolector()
        r.vias = [(9876543210, 'primary', 8, 'Calle', 1, 0, 0,
                   s.LineString([(-74.301, 4.65), (-74.299, 4.651)]))]
        exterior = s.box(-74.301, 4.649, -74.299, 4.651)
        patio = s.box(-74.3005, 4.6495, -74.2995, 4.6505)
        r.edificios = [(3, exterior.difference(patio))]
        self.lados = []
        for ix in (-744, -743):
            t = q.tesela(ix, 46, .1)
            capas = q.preparar(t, r, q.indices(r))
            datos = q.codificar_binario(t, capas, (0, np.zeros((361, 361), dtype='<u2')))[0]
            self.lados.append((t, capas, datos))

    def test_via(self):
        extremos = []
        for (t, capas, datos), pos in zip(self.lados, [-1, 0]):
            via = seccion(datos, 2)
            self.assertEqual(struct.unpack_from('<IQ', via), (1, 9876543210))
            # Una cabecera de vía de 17 bytes tras el contador; dos puntos en zigzag.
            valores = []
            valor = bits = 0
            for b in via[21:]:
                valor |= (b & 127) << bits
                bits += 7
                if b < 128:
                    valores.append((valor >> 1) ^ -(valor & 1))
                    valor = bits = 0
            x, z, dx, dz = valores
            if pos == -1:
                x += dx
                z += dz
            extremos.append(((round(t['X0'] * 100) + 5) // 10 + x, (round(t['Z0'] * 100) + 5) // 10 + z))
        self.assertEqual(*extremos)

    def test_edificio_con_patio(self):
        oeste, este = [seccion(d, 3) for _, _, d in self.lados]
        self.assertEqual(struct.unpack_from('<I', oeste), (0,))
        self.assertEqual(struct.unpack_from('<IBBHH', este), (1, 3, 2, 4, 4))
        self.assertLess(self.lados[1][1]['edificios'][0][1].bounds[0], 0)


if __name__ == '__main__':
    unittest.main()
