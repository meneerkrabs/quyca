import test from 'node:test';
import assert from 'node:assert/strict';
import datos from '../data/bogota/hoteles.json' with { type:'json' };

test('Bogotá: coordenadas geográficas, sin duplicados y con exclusiones puntuales por nombre y RNT', () => {
  const filas = datos.hoteles;
  assert.equal(datos.licencia,'CC BY-SA 4.0');
  assert.ok(filas.length > 700 && filas.length < 839);
  for (const i of [0,1]) assert.equal(new Set(filas.map(f => f[i])).size,filas.length);
  for (const [rnt,nombre,lat,lon] of filas) {
    assert.ok(![9570,185325,250532].includes(rnt));
    assert.doesNotMatch(nombre,/APTO |MARIELA DURAN/);
    assert.ok(lat > 4 && lat < 5 && lon > -75 && lon < -73);
  }
});
