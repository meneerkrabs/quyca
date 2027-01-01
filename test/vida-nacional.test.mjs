import test from 'node:test';
import assert from 'node:assert/strict';
import { redLocal, altura, permitido } from '../src/continente/vida/red.js';

const via = (id, line, sentido = 0, extra = {}) => ({ id, line, sentido, width: 6, kind: 'residential', ...extra });
const bloque = (...roads) => ({ datos: { roads } });
const a = via(1, [[0,0],[100,0]]), b = via(2, [[200,0],[100,0]], -1);
test('dos bloques comparten un tramo sin duplicarlo ni perderlo al descargar', () => {
  const bloques = new Map([[1,bloque(a)]]), red = redLocal();
  red.actualizar(bloques, 1);
  assert.equal(red.vias.size, 2);
  const [e] = red.vias;
  bloques.set(2,bloque(structuredClone(a),b));
  red.actualizar(bloques);
  assert.equal(red.vias.size,3);
  assert.equal(e.b.out.find(o => o.b.x === 200).b.out.length,0);
  bloques.delete(1);
  red.actualizar(bloques);
  assert.ok(red.vias.has(e));
  bloques.clear();
  red.actualizar(bloques);
  assert.equal(red.vias.size + e.b.out.length + red.nodos.size,0);
});
test('puente y túnel sobre un mismo punto no dan acceso a la calle', () => {
  const red = redLocal();
  const paso = h => via(h, [[100,-10],[100,0],[100,10]], 1,
    { bridge:h>0, tunnel:h<0, cotas:[h,h+1,h] });
  red.actualizar(new Map([[1,bloque(a,paso(8),paso(-8))]]));
  const [e,,puente] = red.vias;
  assert.equal(e.b.out.length,1);
  assert.equal(altura(puente,5),8.5);
  assert.equal(puente.b.out[0].road.id,8);
});
test('no nace cerca ni entra en terreno pendiente de cargar', () => {
  const p = {x:0,z:0}, listo = x => x < 120;
  assert.ok(!permitido(p,{x:79,z:0},listo,false));
  assert.ok(permitido(p,{x:79,z:0},listo,true));
  assert.ok(!permitido(p,{x:121,z:0},listo,true));
});
