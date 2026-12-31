import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chart } from '../src/water/model.js';
test('speldiepte: westwand en lagune', () => {
  const sea = chart(readFileSync('data/san-andres/diepte.bin'));
  assert.ok(sea.depth(-3700, 3000) > sea.depth(2800, -1400));
  assert.ok(sea.depth(-5000, 2200) > 30);
});
import { dive, breathe, closed, bay, cast, line, settle } from '../src/water/model.js';
test('duikcomputer, automatische stop en noodhulp', () => {
  for (const emergency of [false, true]) {
    const d = dive();
    for (let i = 0; i < 600; i++) breathe(d, 1 / 60, 1, 30);
    assert.ok(d.depth > 12);
    if (emergency) d.air = 0.001;
    for (let i = 0; i < 36000; i++) {
      breathe(d, 1 / 60, emergency ? 0 : -1, 30);
      assert.ok(Object.values(d).every((v) => typeof v !== 'number' || Number.isFinite(v)));
    }
    assert.equal(d.depth, 0);
    assert.equal(d.stop, 0);
    assert.equal(d.rescue, emergency);
  }
});
test('CORALINA en verkoop per vangst', () => {
  for (let m = 1; m <= 12; m++) {
    for (const k of ['parrot', 'shark', 'turtle']) assert.ok(closed(k, m));
    for (const k of ['crab', 'lobster']) assert.equal(closed(k, m), m >= 4 && m <= 7);
    assert.equal(closed('conch', m), m >= 6 && m <= 10);
  }
  assert.ok(bay(2607, -4466));
  assert.ok(!bay(-1900, 3400));
  const f = cast('water:1', true, 15, 6, -2000, 5, () => 0);
  for (let i = 0; i < 900; i++) line(f, 1 / 60, f.phase === 'bite' || (f.phase === 'fight' && f.tension < 0.62));
  assert.equal(f.phase, 'caught');
  const sales = [];
  for (let i = 0; i < 2; i++) settle(f, true, (e) => sales.push(e));
  assert.equal(sales.length, 1);
  assert.equal(sales[0].id, 'water:1');
});
import { navigable } from '../src/water/model.js';
import { pairs } from '../src/world.js';
test('vrije vaargeul van beide steigers naar Johnny Cay en Acuario', () => {
  const sea = chart(readFileSync('data/san-andres/diepte.bin'));
  const osm = JSON.parse(readFileSync('data/san-andres/osm.json'));
  const rings = osm.land.map(pairs),
    queue = [],
    visited = new Set(),
    land = new Set();
  // Scanlijnen op 8 m; geen diagonale sprongen door rif of kust.
  const key = (x, z) => x + z * 10000;
  for (let z = -7000; z < 0; z += 8)
    for (const ring of rings) {
      const crosses = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x1, z1] = ring[j],
          [x2, z2] = ring[i];
        if (z1 > z !== z2 > z) crosses.push(x1 + ((x2 - x1) * (z - z1)) / (z2 - z1));
      }
      crosses.sort((a, b) => a - b);
      for (let i = 0; i < crosses.length; i += 2)
        for (let x = Math.ceil(crosses[i] / 8) * 8; x < crosses[i + 1]; x += 8) land.add(key(x, z));
    }
  const goals = ['Muelle Toninos', "Nene's Marina", 'Johnny Cay', 'El Acuario'].map((n) =>
    osm.plekken.find((p) => p.n === n),
  );
  function add(x, z) {
    const k = key(x, z);
    if (x < 1400 || x > 4900 || z < -7000 || z > -900 || visited.has(k) || land.has(k) || !navigable(sea, x, z))
      return;
    visited.add(k);
    queue.push([x, z]);
  }
  add(3200, -3504);
  for (let i = 0; i < queue.length && goals.length; i++) {
    const [x, z] = queue[i];
    for (let j = goals.length - 1; j >= 0; j--)
      if (Math.hypot(x - goals[j].x, z - goals[j].z) < 76) goals.splice(j, 1);
    add(x + 8, z);
    add(x - 8, z);
    add(x, z + 8);
    add(x, z - 8);
  }
  assert.deepEqual(goals, []);
});
test('beschermde bijvangst alleen vrijlaten', () => {
  const f = cast('bycatch', false, 2, 18, 0, 7, () => 0.65);
  f.phase = 'caught';
  assert.ok(f.protected);
  assert.equal(settle(f, true, assert.fail), false);
  assert.equal(settle(f, false, assert.fail), true);
});
