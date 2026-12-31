// Lokale Pages-simulatie, gzip en tien minuten HTTP-cache.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
// Con dos carpetas se alterna la referencia y la candidata en el mismo navegador.
const roots = process.argv.slice(2);
if (!roots.length) roots.push('dist');
let root;
// Tel ook verzoeken uit de worker: CDP op de paginatarget mist die.
let bytes = 0;
const server = http
  .createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      const data = await readFile(root + (path === '/' ? '/index.html' : path));
      const type = path.endsWith('.js')
        ? 'text/javascript'
        : path.endsWith('.css')
          ? 'text/css'
          : path.endsWith('.png')
            ? 'image/png'
            : path.endsWith('.webp')
              ? 'image/webp'
              : 'text/html';
      res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip', 'Cache-Control': 'max-age=600' });
      const zipped = gzipSync(data);
      bytes += zipped.length;
      res.end(zipped);
    } catch {
      res.writeHead(404);
      res.end();
    }
  })
  .listen(0, '127.0.0.1');
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-mock-keychain'],
});
const rows = new Map(roots.map((path) => [path, []]));
try {
  for (let n = 0; n < 5; n++) for (root of roots) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', { urls: ['https://*'] });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 200000,
      uploadThroughput: 93750,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    // CONDUCIR=1 mantiene el acelerador desde la marca del primer frame jugable.
    if (process.env.CONDUCIR) await page.addInitScript(() => {
      window.pausas = [];
      new PerformanceObserver((list, observer) => {
        const start = list.getEntriesByName('rijden')[0];
        if (!start) return;
        observer.disconnect();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
        let last = start.startTime;
        function frame() {
          const end = performance.getEntriesByName('volledig')[0];
          const now = end?.startTime ?? performance.now();
          pausas.push(Math.round(now - last));
          last = now;
          if (!end) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }).observe({ type: 'mark' });
    });
    const row = [];
    for (let i = 0; i < 2; i++) {
      bytes = 0;
      await page.goto('http://127.0.0.1:' + server.address().port + '/');
      await page.waitForFunction(() => window.quyca?.frames > 0, null, { timeout: 90000 });
      const drive = await page.evaluate(
        () => performance.getEntriesByName('rijden')[0]?.startTime ?? performance.now(),
      );
      await page.waitForFunction(() => !!quyca.ctx.scene.getObjectByName('people'));
      if (process.env.CONDUCIR) {
        const stats = await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => {
          resolve({ maxMs: Math.max(...pausas), frames: pausas.length,
            velocidad: document.querySelector('.game-speed')?.textContent, errores: quyca.errors });
        })));
        console.log(root, i, JSON.stringify(stats));
      }
      row.push(
        ...(await page.evaluate((drive) => {
          const ms = performance.now();
          return ['first-contentful-paint', 'rijden', 'volledig'].map((k) =>
            Math.round(performance.getEntriesByName(k)[0]?.startTime ?? (k === 'rijden' ? drive : ms)),
          );
        }, drive)),
        bytes,
      );
    }
    console.log(root, JSON.stringify(row));
    rows.get(root).push(row);
    await page.context().close();
  }
  for (const [path, visits] of rows) {
    const sorted = visits[0].map((_, i) => visits.map((row) => row[i]).sort((a, b) => a - b));
    for (const [label, i] of [['mínimo', 0], ['mediana', 2], ['máximo', 4]])
      console.log(path, label, JSON.stringify(sorted.map((column) => column[i])));
  }
} finally {
  await browser.close();
  server.close();
}