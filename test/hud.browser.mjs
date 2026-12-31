import { open } from './browser.mjs';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ mobile, query: 'test&net=1&taal=es' });
  try {
    const shot = (name) => page.screenshot({ path: `dist/schermen/hud-${name}.png` });
    assert.equal(await page.locator('.game-tools svg').count(), 3);
    for (const [width, height] of mobile
      ? [
          [390, 844],
          [844, 390],
        ]
      : [[1280, 720]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => quyca.ctx.bus.emit('notify', { text: 'San Andrés' }));
      await shot(width);
      const overlaps = await page.evaluate(() => {
        const nodes = [
          ...document.querySelectorAll(
            '.game-tools button,.game-address,.game-stats,.game-speed,.game-chart,.game-task,.game-context,.game-toast,.drive-pad button,#bronnen',
          ),
        ].filter((n) => n.offsetWidth);
        const bad = [];
        for (const [i, n] of nodes.entries()) {
          const a = n.getBoundingClientRect();
          if (a.left < 0 || a.right > innerWidth || a.bottom > innerHeight || a.top < 0) bad.push(n.className);
          for (const m of nodes.slice(i + 1)) {
            const b = m.getBoundingClientRect();
            if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
              bad.push([n.className, m.className]);
          }
        }
        return bad;
      });
      assert.deepEqual(overlaps, []);
    }
    if (mobile) {
      await page.keyboard.press('b');
      await page.locator('#water-west').tap();
      await page.waitForSelector('.game-wet', { state: 'attached' });
      for (const [width, height] of [
        [844, 390],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await shot(`zee-${width}`);
        const collisions = await page.evaluate(() => {
          const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          const controls = [...document.querySelectorAll('.drive-pad button,.game-tools button')].filter(
            (e) => e.offsetWidth,
          );
          const sea = [...document.querySelectorAll('.water-actions button,.water-meter,.water-pitch button')];
          return sea
            .filter((e) => controls.some((m) => overlap(e.getBoundingClientRect(), m.getBoundingClientRect())))
            .map((e) => e.id || e.className);
        });
        assert.deepEqual(collisions, []);
      }
      assert.deepEqual([...errors, ...(await page.evaluate(() => quyca.errors))], []);
      continue;
    }
    const released = await page.evaluate(() => {
      const counts = { roads: 0, blocks: 0 };
      quyca.ctx.scene.traverse((o) => {
        if (o.userData.static && !o.geometry.attributes.position.array)
          counts[o.parent === quyca.ctx.scene ? 'blocks' : 'roads']++;
      });
      return counts;
    });
    assert.ok(released.roads && released.blocks, JSON.stringify(released));
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('button:focus-visible').count());
    await page.getByRole('button', { name: 'Jugar juntos' }).click();
    await shot('net');
    await page.keyboard.press('Escape');
    await page.keyboard.press('e');
    await page.waitForFunction(() => quyca.ctx.player.mode === 'voet');
    await page.waitForFunction(() => !document.querySelector('.game-speed').textContent);
    await shot('voet');
    await page.evaluate(() => {
      window.cameraWheels = 0;
      quyca.ctx.renderer.domElement.addEventListener('wheel', () => window.cameraWheels++);
    });
    await page.locator('.game-zoom').click();
    await page.keyboard.press('m');
    await shot('kaart');
    const map = page.locator('.game-map');
    const pixels = await map.evaluate((c) => c.toDataURL());
    await map.hover();
    await page.mouse.wheel(0, -240);
    await page.waitForFunction((data) => document.querySelector('.game-map').toDataURL() !== data, pixels);
    await page.locator('.game-panel h2').hover();
    await page.mouse.wheel(0, 180);
    await page.waitForFunction(() => document.querySelector('.game-panel article').scrollTop > 0);
    assert.equal(await page.evaluate(() => window.cameraWheels), 0);
    assert.equal(await page.evaluate(() => quyca.ctx.input.zoom), 0);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { value: ({ url }) => (window.shared = url) });
      location.hash = 'wereld=a&sleutel=b';
    });
    await page.getByText('Compartir este lugar').click();
    const link = await page.evaluate(() => window.shared);
    assert.match(link, /\?plek=[-0-9.,]+&kijk=\d+&stand=voet$/);
    await page.locator('.game-map').click();
    await page.getByText('Compartir este lugar').click();
    const point = await page.evaluate(() => window.shared);
    assert.notEqual(point, link);
    assert.equal(new URL(point).hash, '');
    assert.equal(new URL(page.url()).hash, '#wereld=a&sleutel=b');
    const before = await page.evaluate(() => ({ ...quyca.ctx.player }));
    await page.goto(link + '&test');
    await page.waitForFunction(() => window.quyca?.frames > 2);
    const after = await page.evaluate(() => ({ ...quyca.ctx.player, cash: quyca.modules.game.balance }));
    const downloads = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
    for (const stem of ['main', 'gebouwen', 'hoogte', 'osm'])
      assert.equal(downloads.filter((url) => url.includes('/' + stem + '-')).length, 1, stem);
    assert.equal(downloads.filter((url) => url.endsWith('/mensen.bin')).length, 1);
    assert.equal(after.cash, 85000);
    assert.equal(after.mode, 'voet');
    assert.ok(Math.hypot(before.x - after.x, before.z - after.z) < 1);
    await page.keyboard.press('f');
    await page.getByText(/^Taxi/).first().click();
    await shot('werk');
    assert.deepEqual([...errors, ...(await page.evaluate(() => quyca.errors))], []);
  } finally {
    await close();
  }
}
