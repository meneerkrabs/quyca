import test from 'node:test';
import assert from 'node:assert/strict';
import { packPose, readPose } from '../src/net/pose.js';

test('positie overleeft inpakken en uitlezen', () => {
  assert.deepEqual(readPose(packPose({ x: 1.234, y: 2, z: -3.456, yaw: 1.5 })), { x: 1.23, y: 2, z: -3.46, yaw: 1.5 });
});
test('ongeldige posities worden geweigerd', () => {
  for (const p of [null, 'x', [], [1, 2, 3], [NaN, 0, 0, 0], [1e9, 0, 0, 0], [0, 0, 0, '1'], [0, 0, 0, Infinity]]) assert.equal(readPose(p), null);
});
