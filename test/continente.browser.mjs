import assert from 'node:assert/strict';
import { open } from './browser.mjs';
const { page, errors, close } = await open({ query: 'test&lugar=bogota&nivel=medio', mobile: true });
try {
  assert.ok(await page.evaluate(() => !!quyca.ctx.world.tiles), 'Modo continental');
  await page.waitForFunction(() => quyca.ctx.world.buildings.length > 0);
  const info = await page.evaluate(() => ({
    ...quyca.info,
    host: quyca.ctx.net.host,
    altura: quyca.ctx.player.y,
  }));
  assert.ok(info.altura > 2500 && !info.host);
  assert.ok(info.calls <= 120 && info.triangles <= 600000);
  console.log(info);
  assert.deepEqual(errors, []);
} finally {
  await close();
}
