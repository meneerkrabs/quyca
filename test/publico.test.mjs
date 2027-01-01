import test from 'node:test';
import assert from 'node:assert/strict';
import { zona, destino, recibir, clima, nombre } from '../src/net/publico.js';

test('200 viajeros: encuentro, división, margen y regreso',()=>{
  const gente=Array.from({length:200},(_,i)=>({x:i%5*1000,z:0}));
  const salas=(n,llenas)=>Map.groupBy(gente,p=>destino(zona(p),n,llenas));
  assert.equal(salas(2,0).size,1);
  assert.equal(salas(10,0).size,5);
  assert.equal(zona({x:410,z:0},'0:0'),'0:0');
  assert.notEqual(zona({x:510,z:0},'0:0'),'0:0');
  assert.match(destino('0:0',10,2),/\/3$/);
  gente.splice(4); assert.deepEqual([...salas(3,2).keys()],['todos']);
});
test('el público solo acepta movimientos propios y acotados',()=>{
  const p=['p',[0,0,0,0],1,'voet','voet','Sol'];
  const enlace={q:[]}; assert.ok(recibir(enlace,JSON.stringify(p),1));
  for(const dato of ['{','x'.repeat(257),'[NaN]', ...[['m','night',{}],['w',1],[...p,'id'],['p',[999,0,0,0],...p.slice(2)],['p',p[1],99,...p.slice(3)]].map(x=>JSON.stringify(x))]) assert.ok(!recibir(enlace,dato,100));
  assert.equal(enlace.q.length,1);
  for(const n of ['k.u.t','fuck','puta','<x>']) assert.equal(nombre(n),'Viajera');
  assert.deepEqual(clima(123456,'isla'),clima(123456,'isla'));
  assert.notDeepEqual(clima(123456,'isla'),clima(123456,'continente'));
});
