import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, BufferAttribute } from 'three';
import { casas } from '../src/continente/malla.js';
import { pintar } from '../src/continente/region.js';

for (const detalle of [true, false]) test(`Casas sobre ladera, detalle ${detalle}`, () => {
  const grupo = {
    buildings: [{ id: 1, levels: 2, ring: [[10,10],[20,10],[20,20],[10,20]] }],
    roads: [{ kind: 'primary', width: 7, line: [[0,5],[40,5]] }],
  };
  const lote = casas({ height: (x,z) => 2500 + 0.25*z }, grupo, 0, 0, detalle);
  assert.ok(lote.position.length && lote.position.every(Number.isFinite));
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(lote.position, 3));
  geo.computeBoundingSphere();
  assert.ok(Number.isFinite(geo.boundingSphere.radius) && geo.boundingSphere.radius > 0);
});

test('Las banderas de material no cambian el color regional', () => {
  const color = { array: new Uint8Array(12).fill(255) };
  pintar({ color, normal: { array: new Int8Array(12) }, surface: { array: [0,5,248,253] } }, 'cafe');
  assert.deepEqual(color.array.slice(0,6), color.array.slice(6));
});
