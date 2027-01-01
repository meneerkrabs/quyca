import test from 'node:test';
import assert from 'node:assert/strict';
import { dividir, calles } from '../src/continente/malla.js';
import { mundo, W, H } from '../src/continente/mundo.js';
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
test('Calzada, ruedas y ladera comparten altura en ambos sentidos', () => {
  const r={ ...via(), kind:'primary', line:[[5,10],[15,10]], cotas:[20,20.5] };
  const t={ X0:0, Z0:0, dx:W/20, dz:H/20, height:(x,z)=>50+z, tierra:()=>true };
  const [g]=dividir(t,{roads:[r], buildings:[], trees:[], areas:[]});
  const lote=calles(t,g,0,0);
  assert.ok(Math.abs(lote.position[1]-20.073)<0.02);
  const w=mundo({x:10,z:10});
  w.tiles.set('-819_134',{relieve:t});
  w.blocks.set(0,{x:0,z:0,key:0,datos:g});
  w.actualizar(w.spawn);
  for(const x of [6,10,14,10,6]) for(const z of [8,10,12])
    assert.ok(Math.abs(w.space.ground(x,z)-(20+(x-5)*.05))<1e-5);
});
