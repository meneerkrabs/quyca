import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
// Opent het gebouwde spel in Chrome en geeft pagina, fouten en opruimen terug.
export async function open({ query = 'test', mobile = false } = {}) {
  const s = await serve(), b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--use-mock-keychain'] });
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const page = await c.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${s.url}?${query}`); await page.waitForFunction(() => window.quyca?.frames > 2, null, { timeout: 120000 });
  return { page, errors, close: async () => { await b.close(); s.close(); } };
}
