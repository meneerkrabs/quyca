import assert from 'node:assert/strict';
import { open } from './browser.mjs';
const { page, close } = await open({ mobile: true, query: 'test&lugar=bogota' });
try {
  await page.keyboard.press('m');
  const panel = page.locator('.co-panel');
  assert.doesNotMatch(await panel.innerText(), /-\d+_\d+/);
  assert.ok(await panel.evaluate((e) => e.scrollWidth <= e.clientWidth));
  const buscar = panel.locator('input');
  await buscar.fill('popayan');
  assert.equal(await panel.getByText('Popayán', { exact: true }).count(), 1);
  await buscar.fill('');
  await panel.locator('.co-pais').click({ position: { x: 112, y: 121 } });
  await page.getByText('Salento', { exact: true }).click();
  await page.waitForFunction(() => location.search.includes('lugar=salento'));
} finally {
  await close();
}
