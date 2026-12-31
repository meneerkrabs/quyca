import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { open } from './browser.mjs';

const html = await readFile('dist/index.html','utf8');
const bundle = Buffer.concat(await Promise.all([...html.matchAll(/rel="modulepreload" href="\.\/([^"]+)"/g)].map(m=>readFile('dist/'+m[1]))));
assert.ok(bundle.length);
async function report(line) {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, line + '\n');
}
await report(`main.js: ${bundle.length} bytes (${gzipSync(bundle).length} gzip)\n`);
await report('|profiel|plek|laden ms|step ms|calls|driehoeken|JS MB|\n|---|---|---:|---:|---:|---:|---:|');
await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const profile = mobile ? 'mobiel' : 'desktop';
  if (process.argv[2] && process.argv[2] !== profile) continue;
  const { page, errors, close, loadMs } = await open({ mobile });
  const cdp = await page.context().newCDPSession(page);
  try {
    const result = await page.evaluate(() => {
      const { ctx, step, errors } = window.quyca;
      ctx.renderer.setAnimationLoop(null);
      const { x, z } = ctx.player;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
      for (let i = 0; i < 180; i++) step(1 / 60);
      dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' }));
      const d = Math.hypot(ctx.player.x - x, ctx.player.z - z);
      ctx.renderer.render(ctx.scene, ctx.camera);
      return { d, y: ctx.player.y, errors, quality: ctx.quality, buildings: ctx.world.buildings.length };
    });
    await page.screenshot({ path: `dist/schermen/${profile}.png`, timeout: 60000 });
    assert.equal(result.quality, mobile ? 'laag' : 'hoog');
    assert.deepEqual(result.errors, []);
    assert.ok(result.d > 5 && Number.isFinite(result.y) && result.buildings > 15000, JSON.stringify(result));
    for (const [x, z] of [[2021.1, -4943.1], [1670.5, -5081.8], [1623.3, -4112.8]]) {
      const m = await page.evaluate(({ x, z }) => {
        const q = window.quyca, { ctx, step } = q;
        const pose = { x, z, yaw: 0 };
        Object.assign(ctx.player, pose, { speed: 0 });
        ctx.bus.emit('teleport', pose);
        step(1 / 60);
        const start = performance.now();
        for (let i = 0; i < 240; i++) step(1 / 60);
        const ms = (performance.now() - start) / 240;
        ctx.renderer.render(ctx.scene, ctx.camera);
        return { ...q.info, ms, errors: q.errors,           offset: Math.hypot(x - ctx.player.x, z - ctx.player.z) };
      }, { x, z });
      // Tel alleen wat echt in gebruik is, niet wat nog opgeruimd wordt.
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      m.bytes = heap.usedSize + heap.backingStorageSize;
      await report(`|${profile} (${result.quality})|${x}, ${z}|${loadMs}|${m.ms.toFixed(4)}|${m.calls}|${m.triangles}|${(m.bytes / 1e6).toFixed(1)}|`);
      assert.deepEqual([...errors, ...m.errors], []);
      assert.ok(m.offset < 5 && m.calls > 0 && m.triangles > 0 && Number.isFinite(m.ms));
      if (mobile) {
        assert.ok(m.calls <= 120 && m.bytes <= 250e6, 'mobiel budget');
        if (m.triangles > 600000) {
          console.warn(`::warning::Mobiel boven 600000 driehoeken: ${m.triangles}`);
          // Bestaande ongechunkte wereld: blokkeer ook de kleinste verdere stijging.
          assert.ok(m.triangles <= 710385 && !process.env.STRICT_BUDGET, 'driehoekenbudget');
        }
      }
    }
  } finally { await close(); }
}