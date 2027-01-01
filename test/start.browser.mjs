import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { serve } from '../scripts/serve.mjs';

// Zonder testmodus: vertraag alleen de worker. De auto moet al rijden vóór het laatste blok.
const server = await serve(0, '/quyca/');
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-mock-keychain'],
});
try {
  const page = await browser.newPage({
    serviceWorkers: 'block',
    locale: 'en-US',
    viewport: { width: 1280, height: 720 },
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://**', (r) => r.abort());
  let release;
  const hold = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/bouw-*.js', async (r) => {
    await hold;
    await r.continue();
  });
  await mkdir('dist/schermen', { recursive: true });
  let releaseWorld;
  const terrain = new Promise((resolve) => {
    releaseWorld = resolve;
  });
  await page.route('**/hoogte-*.bin', async (r) => {
    await terrain;
    await r.continue();
  });
  await page.goto(server.url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button',{name:'Historia',exact:true}).click();
  await page.waitForSelector('#laden img');
  assert.equal(await page.locator('html').getAttribute('lang'), 'es');
  assert.equal(await page.locator('#laden span').innerText(), 'Cargando la isla…');
  await page.screenshot({ path: 'dist/schermen/hud-laden.png' });
  releaseWorld();
  await page.waitForSelector('.game-speed');
  await page.screenshot({ path: 'dist/schermen/hud-rijden.png' });
  assert.ok(await page.evaluate(() => !window.quyca && performance.getEntriesByName('rijden').length === 1));
  await page.keyboard.down('w');
  await page.waitForFunction(() => Number(document.querySelector('.game-speed').textContent) > 2);
  await page.keyboard.up('w');
  release();
  await page.waitForFunction(() => window.quyca?.frames > 1);
  assert.ok(await page.evaluate(() => !quyca.modules.net && !quyca.modules.water && !!quyca.modules.buildings));
  await page.keyboard.press('b');
  await page.locator('#water-close').click();
  await page.locator('.game-net').click();
  await page.getByLabel('Nombre').waitFor();
  assert.ok(await page.evaluate(() => !!quyca.modules.net && !!quyca.modules.water));
  assert.deepEqual([...errors, ...(await page.evaluate(() => quyca.errors))], []);
} finally {
  await browser.close();
  server.close();
}
