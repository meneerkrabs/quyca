import assert from 'node:assert/strict';
import { open } from '../test/browser.mjs';

const seed = Number(process.argv[2] ?? 17);
assert.ok(Number.isSafeInteger(seed));
const { page, errors, close } = await open({ mobile: true });
try {
  // Eén simulatieklok, niet afhankelijk van de snelheid van SwiftShader.
  await page.evaluate(() => window.quyca.ctx.renderer.setAnimationLoop(null));
  const cdp = await page.context().newCDPSession(page);
  let baseline;
  for (let minute = 0; minute < 30; minute++) {
    const pos = await page.evaluate(({ seed, minute }) => {
      const { ctx, step, errors } = window.quyca;
      const player = ctx.player;
      let state = seed + minute * 3600;
      const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
      function check(obj) {
        for (const [k, v] of Object.entries(obj)) {
          if (typeof v === 'number' && !Number.isFinite(v)) throw Error(`${k}=${v}`);
        }
      }
      let distance = 0;
      for (let second = 0; second < 60; second++) {
        const keys = [random() < .15 ? 'ArrowDown' : 'ArrowUp'];
        if (random() < .55) keys.push(random() < .5 ? 'ArrowLeft' : 'ArrowRight');
        keys.forEach(k => key(k, true));
        for (let i = 0; i < 60; i++) {
          const { x, z } = player;
          step(1 / 60);
          if (errors.length) throw Error(errors.join('; '));
          check(player);
          distance += Math.hypot(player.x - x, player.z - z);
        }
        keys.forEach(k => key(k, false));
        for (const obj of [ctx.clock, ctx.input, ctx.weather, ctx.camera.position, ...ctx.dynamic.values()]) check(obj);
        if (second % 15 === 14) {
          // Tegen een muur of de zee duwen mag; R moet je dan weer op weg helpen.
          if (!(distance > 1)) {
            key('KeyR', true); step(1 / 60); key('KeyR', false);
            const { x, z } = player;
            key('ArrowUp', true);
            for (let i = 0; i < 180; i++) step(1 / 60);
            key('ArrowUp', false);
            if (Math.hypot(player.x - x, player.z - z) < 1) throw Error(`Vast: ${minute}:${second}`);
          }
          distance = 0;
        }
      }
      ctx.renderer.render(ctx.scene, ctx.camera);
      return [player.x, player.z];
    }, { seed, minute });
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
    const bytes = usedSize + backingStorageSize;
    baseline ??= bytes;
    console.log({ seed, minute: minute + 1, pos, bytes, groei: bytes - baseline });
    assert.deepEqual(errors, []);
    assert.ok(bytes < 250e6 && bytes - baseline < 32e6, 'geheugenbudget of groei overschreden');
  }
} finally { await close(); }
