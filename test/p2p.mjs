// Twee losse browserprofielen vinden elkaar via openbare relays en wisselen posities uit.
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';

const srv = await serve();
const url = `${srv.url}p2p/#wereld=${randomUUID()}&sleutel=${randomUUID()}`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-mock-keychain'] });
let code = 0;
try {
  const [a, b] = await Promise.all([0, 1].map(async () => {
    const p = await (await browser.newContext()).newPage();
    p.on('pageerror', (e) => { console.error('paginafout', e.message); code = 1; });
    await p.goto(url);
    return p;
  }));
  const t = Date.now();
  await Promise.all([a, b].map((p) => p.waitForFunction(() => window.lab?.others.size === 1, null, { timeout: 60000 })));
  console.log(`verbonden na ${Date.now() - t} ms`);
  for (const [from, to, x, z] of [[a, b, 111, 222], [b, a, 333, 44]]) {
    await from.evaluate(([x, z]) => window.lab.move(x, z), [x, z]);
    await to.waitForFunction(([x, z]) => [...window.lab.others.values()].some((p) => p.x === x && p.z === z), [x, z], { timeout: 10000 });
  }
  console.log('posities in beide richtingen ontvangen');
  await a.context().close();
  await b.waitForFunction(() => window.lab.others.size === 0, null, { timeout: 60000 });
  console.log('vertrek opgemerkt');
} catch (e) { console.error(e.message); code = 1; }
await browser.close(); srv.close(); process.exit(code);
