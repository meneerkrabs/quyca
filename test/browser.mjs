import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';

export async function open({ query = 'test', mobile = false, beforeNavigation } = {}) {
  const s = await serve(0, '/quyca/');
  let browser;
  const close = async () => { s.close(); await browser?.close(); };
  try {
    browser = await chromium.launch({ channel: 'chrome', args: [
      '--enable-unsafe-swiftshader', '--use-mock-keychain', '--enable-precise-memory-info',
    ] });
    const page = await browser.newPage(mobile
      ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', req => errors.push(`${req.url()}: ${req.failure()?.errorText}`));
    page.on('response', res => { if (res.status() >= 400) errors.push(`${res.url()}: ${res.status()}`); });
    await beforeNavigation?.(page);
    const start = performance.now();
    await page.goto(`${s.url}?${query}`);
    await page.waitForFunction(() => window.quyca?.frames > 2 || document.querySelector('#laden')?.textContent.includes('mislukt'), null, { timeout: 90000 });
    const loadMs = Math.round(performance.now() - start);
    if (!await page.evaluate(() => !!window.quyca)) throw Error(`Laden mislukt: ${errors}`);
    return { page, errors, close, loadMs };
  } catch (e) { await close(); throw e; }
}
