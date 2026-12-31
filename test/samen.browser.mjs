import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
// Controleert de koppelingen tussen modules in het samengevoegde spel.
await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ mobile });
  try {
    const r = await page.evaluate(() => {
      const { ctx, step, modules, errors } = quyca, wait = (n) => { for (let i = 0; i < n; i++) step(1 / 60); };
      const life = ctx.life === modules.life && ctx.trunks === modules.nature.trunks;
      wait(120);
      const cars = () => JSON.stringify(ctx.life.snapshot());
      modules.game.map(); const a = cars(), h = ctx.clock.hours; wait(60);
      const paused = ctx.paused && a === cars() && h === ctx.clock.hours;
      modules.game.map();
      ctx.peers.set('x', { x: 0, y: 0, z: 0 }); wait(60);
      const together = ctx.paused && a !== cars();
      ctx.peers.clear(); dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); wait(1);
      ctx.life.startCrabs(); wait(60);
      return { life, paused, together, open: ctx.paused, dynamic: ctx.dynamic.size, errors };
    });
    console.log(mobile ? 'mobiel' : 'desktop', r);
    assert.ok(r.life && r.paused && r.together && !r.open && r.dynamic > 10);
    assert.deepEqual([...errors, ...r.errors], []);
    for (const [name, x, z, hours] of [['centro', 1894, -4758, 10], ['sanluis', 691, 1050, 17.6], ['avond', 1894, -4758, 20]]) {
      await page.evaluate(({ x, z, hours }) => { const { ctx, step, modules } = quyca; modules.nature.setTime('fixed', hours); ctx.bus.emit('teleport', { x, z, yaw: 0 }); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); step(1 / 60); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' })); for (let i = 0; i < 240; i++) step(1 / 60); }, { x, z, hours });
      await page.waitForTimeout(700);
      await page.screenshot({ path: `dist/schermen/samen-${mobile ? 'mobiel' : 'desktop'}-${name}.png`, timeout: 60000 });
    }
  } finally { await close(); }
}
