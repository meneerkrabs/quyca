// Lokale Pages-simulatie, gzip en tien minuten HTTP-cache.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
const root = process.argv[2] || 'dist';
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
const rows = [];
try {
  for (let n = 0; n < 5; n++) {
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

    const row = [];
    for (let i = 0; i < 2; i++) {
      bytes = 0;
      await page.goto('http://127.0.0.1:' + server.address().port + '/');
      await page.waitForFunction(() => window.quyca?.frames > 0, null, { timeout: 90000 });
      const drive = await page.evaluate(
        () => performance.getEntriesByName('rijden')[0]?.startTime ?? performance.now(),
      );
      await page.waitForFunction(() => !!quyca.ctx.scene.getObjectByName('people'));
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
    console.log(row);
    rows.push(row);
    await page.context().close();
  }
  console.log(
    'mediaan',
    rows[0].map((_, i) => rows.map((row) => row[i]).sort((a, b) => a - b)[2]),
  );
} finally {
  await browser.close();
  server.close();
}
