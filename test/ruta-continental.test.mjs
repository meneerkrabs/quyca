import test from 'node:test';
import assert from 'node:assert/strict';
import { redVial } from '../scripts/red-vial.mjs';
test('La ruta respeta sentido, cruces exactos y continuidad al cambiar de tesela', () => {
  const red = redVial();
  const via = (owner, id, line) => red.agregar({ owner, id, line, kind: 'primary', sentido: 1, width: 6 });
  via('a', 1n, [
    [0, 0],
    [5, 0],
  ]);
  via('b', 2n, [
    [5, 0],
    [9, 0],
    [10, 0],
  ]);
  via('b', 3n, [
    [9, 0],
    [9, 3],
  ]);
  const buscar = () => red.ruta([0, 0], [9, 3], 0.01);
  assert.equal(buscar(), null);
  via('b', 1n, [
    [5, 0],
    [9, 0],
  ]);
  assert.equal(buscar().at(-1).d, 12);
  assert.equal(red.ruta([9, 3], [0, 0], 0.01), null);
});
