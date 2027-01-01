import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext } from '../src/context.js';
import { controller } from '../src/drive/control.js';
import { DT } from '../src/drive/physics.js';

for (const hz of [60, 90, 120, 144]) test(`Paso fijo y dibujo a ${hz} Hz`, () => {
  const ctx = makeContext({ buildings: [], areas: [], roads: [], height: () => 1, onLand: () => true,
    spawn: { x: 0, z: 0, yaw: 0, vehicle: 'voet', mode: 'voet' } });
  const drive = controller(ctx);
  ctx.input.throttle = 1;
  ctx.player.speed = 1.85;
  drive.update(DT);
  let anterior = drive.pose?.z ?? ctx.player.z;
  for (let i = 0; i < hz * 4; i++) {
    const dt = (i % 2 ? 1.21 : .79) / hz;
    drive.update(dt);
    const z = drive.pose?.z ?? ctx.player.z;
    assert.ok(Math.abs(anterior - z - dt * 1.85) < 1e-8);
    anterior = z;
  }
  assert.ok(Math.abs(ctx.player.z + (4 + DT) * 1.85) < 1e-8);
  ctx.bus.emit('teleport', { x: 20, z: 30 });
  assert.equal(drive.pose.z, ctx.player.z);
});
