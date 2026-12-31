import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

// Zelfde scope en HTTP-cache. De tweede publicatie vervangt één stylesheet.
const html = await readFile('dist/index.html', 'utf8');
const sw = await readFile('dist/sw.js', 'utf8');
const old = html.match(/style-[a-f0-9]+\.css/)[0];
const css = (await readFile('dist/' + old, 'utf8')) + '\n:root{--update:2}';
const id = createHash('sha256').update(css).digest('hex').slice(0, 16);
const fresh = `style-${id}.css`;
let v2 = false;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1);
  try {
    const mime = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp' };
    const data = !path
      ? v2
        ? html.replace(old, fresh)
        : html
      : path === 'sw.js' && v2
        ? sw.replace(old, fresh).replace(/prefix\s*\+\s*'[a-f0-9]{16}'/, `prefix+'${id}'`)
        : path === fresh && v2
          ? css
          : await readFile('dist/' + path);
    res.writeHead(200, {
      'Cache-Control': 'max-age=600',
      'Content-Type': !path ? 'text/html' : mime[path.split('.').pop()] || 'application/octet-stream',
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0, '127.0.0.1');
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-mock-keychain', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const start = `http://127.0.0.1:${server.address().port}/?test&sw=1`;
  const visit = async () => {
    await page.goto(start);
    await page.waitForFunction(() => window.quyca?.frames > 0, null, { timeout: 90000 });
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  };
  await visit();
  await visit();
  const [key] = await page.evaluate(() => caches.keys());
  assert.ok(key);
  assert.equal(await page.evaluate(async (path) => !!(await caches.match(path)), old), true);
  v2 = true;
  await visit();
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--update')), '2');
  await page.waitForFunction(async (oldKey) => !(await caches.keys()).includes(oldKey), key);
  await visit();
  const paths = await page.evaluate(async () => {
    const keys = await caches.keys();
    return (await (await caches.open(keys[0])).keys()).map((r) => new URL(r.url).pathname);
  });
  assert.ok(paths.includes('/' + fresh) && !paths.includes('/' + old));
  assert.ok(paths.every((p) => /-[A-Z0-9]{8}\.|-[a-f0-9]{16}\./.test(p)));
  console.log(old, '=>', fresh, paths.length, 'assets');
} finally {
  await browser.close();
  server.close();
}
