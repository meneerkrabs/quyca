import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ mobile });
  try {
    const r = await page.evaluate(() => { const { ctx, step, errors, info } = window.quyca, a = { ...ctx.player }; dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' })); for (let i = 0; i < 180; i++) step(1 / 60); dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' })); const b = ctx.player; return { d: Math.hypot(b.x - a.x, b.z - a.z), y: b.y, errors, info, buildings: ctx.world.buildings.length }; });
    console.log(mobile ? 'mobiel' : 'desktop', JSON.stringify(r));
    await page.waitForTimeout(500); await page.screenshot({ path: `dist/schermen/${mobile ? 'mobiel' : 'desktop'}.png`, timeout: 60000 });
    assert.deepEqual([...errors, ...r.errors], []); assert.ok(r.d > 5, `reed maar ${r.d} m`); assert.ok(Number.isFinite(r.y)); assert.ok(r.buildings > 15000);
  } finally { await close(); }
}
