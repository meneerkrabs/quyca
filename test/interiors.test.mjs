import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, restore } from '../src/game/state.js';
import { checkout, consume, openAt, clear, shops } from '../src/interiors/rules.js';

test('Una sola factura, incluso después de volver a cargar', () => {
  const s = fresh(), basket = ['agua','agua'];
  assert.equal(checkout(s,'a',basket), 3000);
  const saved = restore(JSON.parse(JSON.stringify(s)));
  assert.equal(checkout(saved,'a',basket), 0);
  assert.equal(saved.cash,82000);
  assert.equal(saved.found.length,2);
  assert.ok(consume(saved));
  assert.equal(saved.found.length,1);
  assert.ok(saved.energy > 90);
  saved.cash = 0;
  assert.equal(checkout(saved,'b',basket),0);
  assert.equal(checkout(saved,'c',[]),0);
  assert.equal(saved.found.length,1);
});

test('Horarios de juego y paso libre ante las tres puertas', () => {
  assert.equal(shops.length,3);
  for (const shop of shops) {
    assert.ok(openAt(shop,{day:2,hours:9}));
    assert.ok(!openAt(shop,{day:2,hours:23}));
    assert.ok(!openAt(shop,{day:1,hours:7}));
    assert.ok(clear(shop,0,-1));
    assert.ok(!clear(shop,0,1));
    assert.ok(!clear(shop,...shop.caja));
    for (const [x,z] of shop.estantes) assert.ok(!clear(shop,x,z));
  }
});
