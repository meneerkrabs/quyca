import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, avisoGfx } from '../scripts/guard.mjs';
import { makeContext } from '../src/context.js';
import { controller } from '../src/drive/control.js';

test('una lectura de gfx fuera del dibujo avisa sin bloquear el guard', () => {
  const path = 'src/modules/game.js', text = 'const vista = ctx.gfx.view;';
  assert.deepEqual(inspect(path, text, ''), []);
  assert.ok(avisoGfx(path, text));
  assert.ok(!avisoGfx('src/drive/camera.js', text));
  assert.ok(!avisoGfx(path, 'const perfil = ctx.quality;'));
});

test('el mismo choque frontal frena el carrito en calidad baja y alta', () => {
  function choque(quality, level) {
    const world = { onLand: () => true, height: () => 1, buildings: [], areas: [],
      roads: [{ kind: 'trunk', line: [[0,200],[0,60],[0,-60],[0,-200]], width: 9 }] };
    const ctx = makeContext(world, { quality, level });
    const drive = controller(ctx), p = ctx.player;
    Object.assign(p, { x: 0, z: 0, yaw: 0, speed: 6, steer: 0, mode: 'voertuig', vehicle: 'golfkar' });
    const moto = { id: 8, kind: 'scooter', x: 0, z: -6, vx: 0, vz: 1, r: .4 };
    ctx.dynamic.set(moto.id, moto);
    Object.assign(ctx.input, { throttle: 1, brake: 0, steer: 0 });
    let hit;
    ctx.bus.on('hit', event => { hit = event; });
    for (let frame = 1; frame <= 180; frame++) {
      moto.z += 1 / 60;
      drive.update(1 / 60);
      if (hit) {
        assert.equal(hit.kind, 'scooter');
        assert.equal(hit.id, moto.id);
        assert.ok(hit.speed > 0 && Math.abs(p.speed) < .1);
        return { frame, hit, x: p.x, z: p.z, speed: p.speed };
      }
    }
    assert.fail(`Sin colisión: ${quality}/${level}`);
  }
  const bajo = choque('laag', 'basico');
  assert.deepEqual(choque('laag', 'alto'), bajo);
  assert.deepEqual(choque('hoog', 'escritorio'), bajo);
});
