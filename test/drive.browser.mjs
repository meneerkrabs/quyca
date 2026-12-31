import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ mobile });
  try {
    const pose = () => page.evaluate(() => ({ ...quyca.ctx.player }));
    const tick = n => page.evaluate(n => { for (let i = 0; i < n; i++) quyca.step(1 / 60); }, n);
    const start = await pose();
    assert.notEqual(start.yaw, 0);
    await page.screenshot({ path: `dist/schermen/drive-${mobile ? 'mobile' : 'desktop'}.png` });
    if (mobile) {
      const box = await page.locator('.drive-gas').boundingBox();
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 20, y: box.y + 30 }] });
      await tick(150);
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.keyboard.down('w'); await tick(150); await page.keyboard.up('w');
    }
    const end = await pose();
    assert.ok(Math.hypot(start.x - end.x, start.z - end.z) > 5);
    await page.keyboard.press('e'); await tick(1);
    assert.equal((await pose()).vehicle, 'voet');
    await page.keyboard.press('e'); await tick(1);
    assert.equal((await pose()).vehicle, 'golfkar');
    await page.keyboard.press('c'); await tick(10);
    assert.ok(await page.evaluate(() => quyca.ctx.camera.position.y - quyca.ctx.player.y < 2));
    if (!mobile) await page.screenshot({ path: 'dist/schermen/drive-cockpit.png' });
    await page.keyboard.press('c');
    for (const vehicle of ['auto', 'taxi', 'scooter', 'motor']) {
      await page.evaluate(vehicle => quyca.ctx.bus.emit('vehicle', { vehicle }), vehicle);
      await tick(10);
      assert.equal((await pose()).vehicle, vehicle);
      if (!mobile) await page.screenshot({ path: `dist/schermen/drive-${vehicle}.png` });
    }
    await page.evaluate(({ x, z, yaw }) => {
      quyca.ctx.bus.emit('teleport', { x, z, yaw });
      Object.defineProperty(navigator, 'getGamepads', { value: () => [{ axes: [.4, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 7, value: +(i === 7) })) }] });
    }, start);
    await tick(60);
    assert.ok((await pose()).yaw < start.yaw);
    await page.keyboard.press('r');
    const takeover = await page.evaluate(() => {
      const { ctx, modules } = quyca, { player, camera, input } = ctx;
      Object.assign(player, { busy: 'water', mode: 'duik', vehicle: 'boot' });
      const snapshot = () => JSON.stringify([player, camera.position, camera.quaternion]);
      const before = snapshot();
      const keys = ['KeyE', 'KeyF', 'KeyQ', 'Space', 'KeyC', 'KeyR', 'KeyS'];
      for (const code of keys) dispatchEvent(new KeyboardEvent('keydown', { code }));
      modules.drive.update(.1);
      const controls = { ...input };
      const visible = document.querySelector('.drive-up').getBoundingClientRect().height > 0;
      const unchanged = snapshot() === before;
      for (const code of keys) dispatchEvent(new KeyboardEvent('keyup', { code }));
      Object.assign(player, { busy: false, mode: 'voet' });
      modules.drive.update(.1);
      return { unchanged, controls, visible, vehicle: player.vehicle, hidden: document.querySelector('.drive-up').hidden };
    });
    assert.ok(takeover.unchanged && takeover.hidden);
    assert.equal(takeover.visible, mobile);
    assert.equal(takeover.vehicle, 'voet');
    for (const k of ['up', 'down', 'action', 'enter', 'brake', 'throttle', 'steer']) assert.ok(takeover.controls[k]);
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
    console.log({ mobile, start, end });
  } finally { await close(); }
}
{
  // Scrollen zoomt uit en weer in, zonder de pagina of het menu te raken.
  const { page, errors, close } = await open();
  try {
    const away = () => page.evaluate(() => { for (let i = 0; i < 90; i++) quyca.step(1 / 60); const { camera: c, player: p } = quyca.ctx; return Math.hypot(c.position.x - p.x, c.position.y - p.y, c.position.z - p.z); });
    const near = await away();
    await page.mouse.move(640, 300);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 120);
    const far = await away();
    assert.ok(far > near * 8, `${near} ${far}`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'dist/schermen/drive-uitgezoomd.png' });
    for (let i = 0; i < 20; i++) await page.mouse.wheel(0, -120);
    assert.ok(await away() < near + .5);
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
    console.log({ near, far });
  } finally { await close(); }
}
