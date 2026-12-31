import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles, step } from '../src/drive/physics.js';
import { valid } from '../src/net/protocol.js';

test('tres manejos distintos y poses de red válidas', () => {
  const speeds = new Set();
  for (const vehicle of ['suv', 'pickup', 'golfkar-lang']) {
    assert.ok(profiles[vehicle]);
    const p = { vehicle, speed: 0, steer: 0, yaw: 0 };
    for (let i = 0; i < 120; i++) step(p, { throttle: 1, steer: .5 }, {});
    assert.ok(p.yaw < 0 && p.speed > 0);
    speeds.add(p.speed);
    assert.ok(valid(['p', [0,0,0,0], p.speed, vehicle, 'voertuig', 'Ana', 1]));
  }
  assert.equal(speeds.size, 3);
});
