import test from 'node:test';
import assert from 'node:assert/strict';
import { network } from '../src/game/map.js';
import { fresh, restore, pay, instalment } from '../src/game/state.js';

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
