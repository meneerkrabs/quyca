// Compara los modos de profundidad en un motor: node test/medir.mjs chromium|webkit
import { appendFile, mkdir } from 'node:fs/promises';
import * as playwright from 'playwright-core';
import { serve } from '../scripts/serve.mjs';

const engine = process.argv[2] || 'chromium';
const s = await serve(0, '/quyca/');
const browser = await playwright[engine].launch(engine === 'chromium'
  ? { channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--use-mock-keychain'] } : {});
await mkdir('dist/medir', { recursive: true });
const rows = [];
try {
  // Dos rondas en orden inverso: así el calentamiento no favorece siempre al mismo modo.
  for (const method of ['log', 'gewoon', 'omgekeerd', 'omgekeerd', 'gewoon', 'log']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${s.url}?test&nivel=alto&diepte=${method}`);
    await page.waitForFunction(() => window.quyca?.frames > 3, null, { timeout: 120000 });
    const r = await page.evaluate(() => {
      const { ctx, step, modules } = quyca, gl = ctx.renderer.getContext();
      ctx.renderer.setAnimationLoop(null);
      modules.nature.setTime('fixed', 10);
      const pixel = new Uint8Array(4), ms = {};
      for (const [name, x, z] of [['centro', 2021.1, -4943.1], ['playa', 1570.8, -5635.2], ['sanluis', 691, 1050]]) {
        ctx.bus.emit('teleport', { x, z, yaw: 0 });
        for (let i = 0; i < 60; i++) step(1 / 60);
        // readPixels obliga a terminar el trabajo de la GPU: mide el costo, no el refresco de la pantalla.
        const draw = n => { for (let i = 0; i < n; i++) ctx.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); };
        draw(10);
        const t = [];
        for (let i = 0; i < 9; i++) { const a = performance.now(); draw(8); t.push((performance.now() - a) / 8); }
        ms[name] = +t.sort((a, b) => a - b)[4].toFixed(2);
      }
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return { usado: ctx.gfx.depth, ...ms, gpu: gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), errores: quyca.errors.length };
    });
    await page.screenshot({ path: `dist/medir/${engine}-${method}.png` });
    rows.push({ motor: engine, pedido: method, ...r, errores: r.errores + errors.length });
    await page.close();
  }
} finally { await browser.close(); s.close(); }
console.table(rows);
const keys = Object.keys(rows[0]);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,
  [keys, keys.map(() => '---'), ...rows.map(r => keys.map(k => r[k]))].map(r => `| ${r.join(' | ')} |`).join('\n') + '\n\n');
if (rows.some(r => r.errores)) process.exitCode = 1;
