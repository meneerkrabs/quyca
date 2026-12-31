import assert from 'node:assert/strict';
import { open } from './browser.mjs';

// Vanaf het strand de zee in: rijden, vastlopen, lopen, zwemmen en weer aan land.
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ query: 'test', mobile });
  const name = mobile ? 'mobiel' : 'desktop';
  try {
    const start = await page.evaluate(() => {
      const { ctx } = quyca, { space } = ctx.drive;
      quyca.modules.nature.setTime('fixed', 10);
      // Zoek een vrij stuk strand met de zee recht vooruit.
      for (const area of ctx.world.areas.filter(a => /beach|sand/.test(a.kind))) {
        for (const [x, z] of area.ring) for (let i = 0; i < 16; i++) {
          const yaw = i * Math.PI / 8, u = Math.sin(yaw), v = Math.cos(yaw);
          const pose = { x: x + u * 9, z: z + v * 9, yaw, vehicle: 'golfkar' };
          let good = space.dry(pose);
          for (let d = 0; good && d <= 22; d += 1) good = space.free({ ...pose, x: pose.x - u * d, z: pose.z - v * d }) || space.shore(pose.x - u * d, pose.z - v * d) > 12;
          if (!good || space.shore(pose.x - u * 15, pose.z - v * 15) < 3 || space.shore(pose.x - u * 60, pose.z - v * 60) < Infinity) continue;
          ctx.bus.emit('vehicle', { vehicle: 'golfkar' });
          ctx.bus.emit('teleport', pose);
          return pose;
        }
      }
    });
    assert.ok(start, 'geen vrij strand gevonden');
    const go = (n, until) => page.evaluate(([n, until]) => {
      const p = quyca.ctx.player;
      for (let i = 0; i < n && p.mode !== until; i++) quyca.step(1 / 60);
      return { x: p.x, y: p.y, z: p.z, mode: p.mode, busy: p.busy, shore: quyca.ctx.drive.space.shore(p.x, p.z) };
    }, [n, until]);
    await page.keyboard.down('w');
    let wading;
    for (let i = 0; i < 80; i++) { wading = await go(6, 'voet'); if (wading.y < -.12 || wading.mode === 'voet') break; }
    await page.waitForTimeout(150);
    await page.screenshot({ path: `dist/schermen/strand-rijden-${name}.png` });
    const stalled = await go(900, 'voet');
    assert.equal(stalled.mode, 'voet');
    const car = await page.evaluate(() => { const c = quyca.ctx.drive.parked; return { x: c.x, y: c.y, z: c.z, wet: c.wet }; });
    assert.ok(car.y < -.4 && car.wet, JSON.stringify(car));
    assert.ok(stalled.shore > 2 && Math.hypot(car.x - stalled.x, car.z - stalled.z) > 1, 'speler staat naast het voertuig in zee');
    await go(30);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `dist/schermen/strand-staan-${name}.png` });
    let swim;
    for (let i = 0; i < 30; i++) { swim = await go(60, 'zwem'); if (swim.mode === 'zwem') break; await page.waitForTimeout(100); }
    assert.equal(swim.mode, 'zwem', JSON.stringify(swim));
    await page.keyboard.up('w');
    await page.evaluate(() => { quyca.step(1 / 60); });
    // Draai om en zwem terug.
    await page.keyboard.down('a');
    await page.evaluate(() => { for (let i = 0; i < 122; i++) quyca.step(1 / 60); });
    await page.keyboard.up('a');
    await page.keyboard.down('w');
    let back;
    for (let i = 0; i < 40; i++) { back = await go(60, 'voet'); if (back.mode === 'voet') break; }
    await page.keyboard.up('w');
    assert.equal(back.mode, 'voet', JSON.stringify(back));
    assert.equal(back.busy, false);
    await go(60);
    const parked = await page.evaluate(() => { const c = quyca.ctx.drive.parked; return c && quyca.ctx.drive.space.shore(c.x, c.z); });
    assert.equal(parked, 0);
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
    console.log(name, { start, wading, stalled, swim, back });
  } finally { await close(); }
}
