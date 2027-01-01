import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, restore } from '../src/game/state.js';
import { profiles } from '../src/drive/physics.js';
import { fichas, consumo, GAL, venta } from '../src/combustible/tanque.js';

test('tanques independientes, migración y límites', () => {
  const vieja = fresh();
  delete vieja.tanques;
  const s = restore(vieja);
  for (const v of Object.keys(profiles).filter(v => v !== 'voet')) {
    assert.equal(s.tanques[v], fichas[v].litros);
    const base = consumo(v, 100, 10, 0, 'asphalt', 10);
    assert.ok(base > consumo(v, 0, 0, 0, 'asphalt', 10));
    for (const args of [[20,0,'asphalt'], [10,.08,'asphalt'], [10,0,'sand']])
      assert.ok(consumo(v, 100,...args,10) > base);
  }
  s.tanques.auto = 0;
  assert.equal(restore(s).tanques.auto, 0);
  for (const x of [-1, Infinity, 999, null, '2']) {
    s.tanques.auto = x;
    assert.throws(() => restore(s));
  }
});

test('saldo justo, reintento y fallo de disco', () => {
  const s = fresh();
  s.cash = 18101;
  s.tanques.taxi = 0;
  const cobrar = guardar => venta(s,'taxi',18101,50000,'a',guardar);
  assert.equal(cobrar(() => { throw Error(); }), false);
  assert.equal(s.tanques.taxi,0);
  assert.equal(s.cash,18101);
  assert.equal(cobrar(() => true),18101);
  assert.equal(s.tanques.taxi,GAL);
  assert.equal(s.cash,0);
  s.cash = 90000;
  assert.equal(cobrar(() => true),false);
});
