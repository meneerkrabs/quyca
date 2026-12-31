import test from 'node:test';
import assert from 'node:assert/strict';
import { packPose, readPose, cellOf } from '../src/pose.js';

test('positie overleeft inpakken en uitlezen', () => {
  assert.deepEqual(readPose(packPose({ x: 1.234, y: 2, z: -3.456, yaw: 1.5 })), { x: 1.23, y: 2, z: -3.46, yaw: 1.5 });
});
test('ongeldige posities worden geweigerd', () => {
  for (const p of [null, 'x', [], [1, 2, 3], [NaN, 0, 0, 0], [1e9, 0, 0, 0], [0, 0, 0, '1'], [0, 0, 0, Infinity]]) assert.equal(readPose(p), null);
});
test('cellen kloppen ook bij negatieve waarden', () => {
  assert.equal(cellOf(1999, -1), '0_-1');
  assert.equal(cellOf(2000, 0), '1_0');
});
