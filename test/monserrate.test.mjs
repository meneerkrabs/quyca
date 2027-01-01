import test from 'node:test';
import assert from 'node:assert/strict';
import { recorrido, avanzar, guardarPostal } from '../src/bogota/monserrate.js';

test('Los tres perfiles llegan a ambas estaciones por cotas distintas',()=>{
  const rutas=['cable','riel','pie'];
  for (const ruta of rutas) {
    assert.equal(recorrido(ruta,0),0);
    assert.equal(recorrido(ruta,1),1);
    for (const sentido of [-1,1]) {
      const viaje={ruta,sentido,x:sentido===1?0:1};
      for (let i=0;i<400;i++) avanzar(viaje,.1,1);
      assert.equal(viaje.x,sentido===1?1:0);
    }
  }
  assert.equal(new Set(rutas.map(r=>recorrido(r,.5))).size,3);
});
test('A pie se puede parar, retroceder y descansar en dos rellanos',()=>{
  const viaje={ruta:'pie',sentido:1,x:.5};
  avanzar(viaje,.1,0);
  assert.equal(viaje.x,.5);
  avanzar(viaje,.1,-1);
  assert.ok(viaje.x<.5);
  for (const x of [1/3,2/3]) assert.equal(recorrido('pie',x-.025),recorrido('pie',x+.025));
});
test('La postal se añade una sola vez al inventario',()=>{
  const found=[];
  const inv={items:found,change:fn=>fn({found})};
  assert.ok(guardarPostal(inv));
  assert.ok(guardarPostal(inv));
  assert.equal(found.length,1);
});
