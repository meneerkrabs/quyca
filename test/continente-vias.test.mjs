import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicar, rasante } from '../src/continente/vias.js';
const via = () => ({ line: [[0,0],[10,0]], width: 6 });
const archivo = Uint8Array.from([81,86,49,0,...Array(32).fill(0),1,0,2,0,0,144,78,232,7]);
test('Perfil milimétrico sin inclinación transversal', () => {
  const r = via();
  aplicar(archivo.buffer,'0'.repeat(64),[r]);
  for (const d of [-3,0,3]) assert.equal(rasante(r,0,0.5,d),0.25);
});
test('Datos truncados, intercambiados o sobrantes no modifican las vías', () => {
  const r=via();
  for (const b of [archivo.slice(0,-1), Uint8Array.from([...archivo,0])])
    assert.throws(()=>aplicar(b.buffer,'0'.repeat(64),[r]));
  assert.throws(()=>aplicar(archivo.buffer,'1'.repeat(64),[r]));
  assert.deepEqual(r,via());
});
