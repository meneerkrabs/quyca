import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { mkdir } from 'node:fs/promises';
await mkdir('dist/schermen', { recursive: true });
const { page, errors, close } = await open({ query: 'test&kwaliteit=laag' });
try {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  assert.ok(await page.evaluate(() => !!quyca.modules.water));
  const shot = async (name) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `dist/schermen/water-${name}.png` });
    const info = await page.evaluate(() => quyca.info);
    console.log(name, info);
    if (['snorkel', 'wrak', 'wand'].includes(name)) assert.ok(info.calls <= 80 && info.triangles <= 300000);
  };
  const click = async (id) => id === 'menu' ? page.keyboard.press('b') : page.locator('#water-' + id).click({ timeout: 30000 });
  await click('menu');
  await click('west');
  await shot('snorkel');
  await click('photo');
  await click('home');
  await click('menu');
  await click('log');
  assert.ok(await page.locator('.water-book img').count());
  await click('back');
  await click('close');
  for (const [site, photo, steps] of [
    ['Barco Hundido', 'wrak', 360],
    ['Blue Wall', 'wand', 600],
  ]) {
    await click('menu');
    await page.selectOption('#water-site', { label: site === 'Blue Wall' ? site : site + ' E' });
    await click('school');
    await click('tank');
    await click('dive');
    await page.evaluate((n) => {
      const w = quyca.modules.water;
      w.control.down = true;
      for (let i = 0; i < n; i++) w.update(1 / 60);
      w.control.down = false;
    }, steps);
    await shot(photo);
    assert.ok(await page.evaluate(() => quyca.ctx.player.underwater > 10));
    await page.evaluate(() => {
      const w = quyca.modules.water;
      w.control.up = true;
      for (let i = 0; i < 2100; i++) w.update(1 / 60);
      w.control.up = false;
    });
    await click('home');
    assert.ok(
      await page.evaluate(() => {
        const { player: p, world } = quyca.ctx;
        return !p.busy && world.onLand(p.x, p.z);
      }),
    );
  }
  await click('menu');
  await click('rent');
  await page.keyboard.down('ArrowUp');
  assert.ok(
    await page.evaluate(() => {
      const { ctx, step } = quyca,
        x = ctx.player.x,
        z = ctx.player.z;
      for (let i = 0; i < 65; i++) step(1 / 60);
      return Math.hypot(ctx.player.x - x, ctx.player.z - z) > 2;
    }),
  );
  await shot('boot');
  await page.keyboard.up('ArrowUp');
  await click('home');
  await click('menu');
  await page.selectOption('#water-dock', '1');
  await click('rent');
  await click('moor');
  assert.ok(await page.evaluate(() => !quyca.ctx.player.busy));
  await click('menu');
  await click('shore');
  await click('rod');
  await shot('vissen');
  const sales = await page.evaluate(() => {
    const {
        ctx,
        modules: { water: w },
      } = quyca,
      results = [];
    ctx.bus.on('earn', (e) => results.push(e));
    for (let i = 0; i < 800; i++) {
      const msg = document.querySelector('.water-meter').textContent;
      w.control.pull = msg.includes('Beet!') || Number(msg.match(/Spanning (\d+)/)?.[1]) < 61;
      w.update(1 / 60);
      if (document.querySelector('#water-sell')) break;
    }
    const sell = document.querySelector('#water-sell');
    sell?.click();
    sell?.click();
    return results;
  });
  assert.equal(sales.length, 1);
  assert.match(sales[0].id, /^water:/);
  await click('home');
  assert.deepEqual([...errors, ...(await page.evaluate(() => quyca.errors))], []);
} finally {
  await close();
}
const mobile = await open({ query: 'test&taal=es', mobile: true });
try {
  const p = mobile.page;
  const tap = async (id) => {
    if (id === 'menu') { await p.locator('.game-menu').tap(); return p.locator('.game-sea').tap(); }
    return p.locator('#water-' + id).tap({ timeout: 30000 });
  };
  await tap('menu');
  await tap('night');
  await tap('school');
  await tap('tank');
  await tap('dive');
  const result = await p.evaluate(() => {
    const {
      ctx,
      modules: { water: w },
    } = quyca;
    const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 6 }));
    Object.defineProperty(navigator, 'getGamepads', { value: () => [{ buttons, axes: [0, 0, 0, 0] }] });
    for (let i = 0; i < 72; i++) w.update(0.1);
    buttons[6].pressed = false;
    return ctx.player.underwater;
  });
  assert.ok(result > 10);
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'dist/schermen/water-nacht.png' });
  const info = await p.evaluate(() => quyca.info);
  console.log('mobiel', info);
  assert.ok(info.calls <= 80 && info.triangles < 300000);
  assert.equal(
    await p.evaluate(() => {
      const {
        ctx,
        modules: { water: w },
      } = quyca;
      for (let i = 0; i < 6000; i++) {
        w.update(0.1);
        if (
          ![ctx.player.x, ctx.player.y, ctx.player.z, ctx.player.speed, ...ctx.camera.position.toArray()].every(
            Number.isFinite,
          )
        )
          return 'NaN';
      }
      return ctx.player.mode;
    }),
    'boot',
  );
  await tap('home');
  assert.deepEqual([...mobile.errors, ...(await p.evaluate(() => quyca.errors))], []);
} finally {
  await mobile.close();
}