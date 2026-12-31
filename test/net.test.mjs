import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, accept, interval } from '../src/net/pose.js';
import { valid, leader, allow, invite } from '../src/net/protocol.js';

test('buffer, hoekovergang en begrensde voorspelling', () => {
  const a = { x: 0, y: 1, z: 0, yaw: 3, t: 0 };
  const q = [a, { ...a, yaw: -3, x: 1, t: 100 }];
  assert.equal(sample(q, 200).x, .5);
  assert.ok(sample(q, 200).yaw > 3);
  assert.equal(sample(q, 900).x, 2);
  assert.equal(accept(q, { ...a, x: 99, t: 210 }), false);
  assert.ok(interval(a, a, a) > interval(a, null, a));
  assert.ok(interval(a, null, {x: 800, z: 0}) > interval(a, null, a));
});
test('tijdelijke host bij stilte, vaste volgorde bij gelijke start', () => {
  const peers = new Map([['a', {start: 1, seen: 0}], ['b', {start: 2, seen: 5000}]]);
  assert.equal(leader('c', 2, peers, 100), 'a');
  assert.equal(leader('c', 2, peers, 5100), 'b');
});
test('alleen begrensde verkeersrijen in centimeters', () => {
  const world = rows => valid(['w',[9,1,24],[0,0,0,0,0,true,0,false],rows]);
  const car = [1,3,502,0,700,30,314];
  assert.ok(world([car]));
  assert.ok(world([[1,1,0,0,0,0,0,821]]));
  for (const bits of [-1,832,2.5,6]) assert.ok(!world([[1,1,0,0,0,0,0,bits]]));
  for (const rows of [{}, [car, car], [[1]], [[0,0,0,0,4000,0,0]]]) assert.ok(!world(rows));
});
test('controleer inhoud en begrens per afzender', () => {
  assert.ok(valid(['m', 'race:start', {id: 1}]));
  for (const x of [null, {}, ['p'], ['m','!',5], ['m','a','z'.repeat(2000)], ['m','a', JSON.parse('{"__proto__":1}')], ['w',[9,1,24],[0,0,0,0,0,true,0,false],{x:Infinity}]]) assert.ok(!valid(x));
  const meter = {};
  for (let i=0;i<40;i++) assert.ok(allow(meter, 1));
  assert.ok(!allow(meter, 1));
  assert.ok(allow(meter, 1002));
  assert.ok(allow(meter, 1003, 12000));
  assert.ok(!allow(meter, 1004, 48000));
  const hash = invite('');
  assert.equal(invite(hash), hash);
  assert.notEqual(invite(''), hash);
});