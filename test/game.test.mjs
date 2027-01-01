import test from 'node:test';
import assert from 'node:assert/strict';
import { network } from '../src/game/map.js';
import { fresh, restore, pay, instalment, added } from '../src/game/state.js';

test('eenrichting en kortste pad', () => {
  const plan = network([
    {
      line: [
        [0, 0],
        [10, 0],
      ],
      oneway: 1,
    },
    {
      line: [
        [10, 0],
        [5, 5],
        [0, 0],
      ],
    },
  ]);
  const a = { x: 0, z: 0 },
    b = { x: 10, z: 0 };
  assert.equal(plan(a, b).length, 2);
  assert.equal(plan(b, a).length, 3);
});
test('migratie, eenmalige boeking en aflosstop', () => {
  const s = restore({ version: 1, money: 0 });
  assert.equal(s.cash, 0);
  s.home = true;
  s.debt = 95000;
  instalment(s);
  assert.equal(s.debt, 95000);
  pay(s, 'rit1', 50000);
  instalment(s);
  assert.equal(s.debt, 47500);
  assert.equal(pay(restore(JSON.parse(JSON.stringify(s))), 'rit1', 50000), false);
  assert.throws(() => restore({ ...fresh(), cash: -1 }));
});
test('oude save zonder casco, waarschuwingen en boetes behoudt de standaardwaarden', () => {
  const old = fresh();
  old.cash = 71357;
  const defaults = {...old};
  const keys = ['helmet','wear','warnings','fines','rental','stay','returnTo','dorm','vuelo','mesa','delivery','pendingDeliveries'];
  for (const k of keys) assert.ok(added.includes(k), k);
  for (const k of added) delete old[k];
  assert.deepEqual(restore(restore(JSON.parse(JSON.stringify(old)))), defaults);
  const s = restore(JSON.parse(JSON.stringify(old)));
  assert.deepEqual([s.helmet, s.wear, s.warnings, s.fines], [false, true, 0, 0]);
  assert.deepEqual([s.cash, s.ride, s.version], [old.cash, old.ride, 2]);
  // Foute waarden voor de nieuwe sleutels worden geweigerd, net als een ontbrekende oude sleutel.
  for (const bad of [{ helmet: 'ja' }, { helmet: null }, { wear: 1 }, { warnings: -1 }, { warnings: 1.5 }, { fines: NaN }, { fines: '2' }])
    assert.throws(() => restore({ ...fresh(), ...bad }), JSON.stringify(bad));
  const noCash = fresh();
  delete noCash.cash;
  assert.throws(() => restore(noCash));
  const saved = restore({ ...fresh(), helmet: true, wear: false, warnings: 1, fines: 2 });
  assert.deepEqual([saved.helmet, saved.wear, saved.warnings, saved.fines], [true, false, 1, 2]);
});
