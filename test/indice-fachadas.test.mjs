import test from 'node:test';
import assert from 'node:assert/strict';
import { centro } from '../scripts/fachadas/huellas.mjs';
test('centro de la caja, independiente del primer vértice',()=>{
  assert.deepEqual(centro([[1,2],[5,2],[5,8]]),[3,5]);
});import { valida } from '../src/bogota/ficha.js';
const ficha = {version:1, nivel:'B', huella:42, arista:1, lado:-1, pisos:1, altura:3.5,
  pared:0xffffff, madera:0, zocalo:0, vanos:'vp', remate:'teja', balcon:false, material:'desconocido', local:false,
  origen:{}, foto:'123', autor:'ejemplo', fecha:123, lector:'prueba', fuente:'Mapillary', licencia:'CC BY-SA 4.0'};
for (const campo of ['pisos','altura','pared','madera','zocalo','vanos','remate','balcon','material','local'])
  ficha.origen[campo]='estimado';
test('exige procedencia por campo y coherencia vertical',()=>{
  assert.ok(valida(ficha));
  assert.ok(!valida({...ficha,origen:{}}));
  assert.ok(!valida({...ficha,vanos:'p/v'}));
  assert.ok(!valida({...ficha,vanos:'texto'}));
});
import { estilo } from '../src/bogota/ficha.js';
test('el estilo conserva la distribución y no atribuye una foto a otra casa',()=>{
  const a=estilo([ficha,{...ficha,pared:0}],'-732_71',33,0,1);
  assert.deepEqual(a,estilo([ficha,{...ficha,pared:0}],'-732_71',33,0,1));
  assert.ok(valida(a));
  assert.equal(a.nivel,'C');
  assert.equal(a.foto,undefined);
  assert.equal(a.huella,33);
});
import { seleccionar } from '../src/bogota/ficha.js';
test('tras el retiro solo dibuja la arista si conserva ambos extremos',()=>{
  const f={...ficha,extremos:[[0,0],[4,0]]};
  const anillo=[[4,3],[0,0],[4,0]];
  assert.equal(seleccionar(anillo,f).length,2);
  assert.equal(seleccionar([[4,3],[0,0],[2,0]],f),undefined);
});
