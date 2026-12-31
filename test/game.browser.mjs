import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { mkdir } from 'node:fs/promises';
await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ mobile, query: 'test&taal=es' });
  try {
    const screenshot = (name) => page.screenshot({ path: `dist/schermen/spel-${name}.png` });
    await screenshot(mobile ? 'movil' : 'es');
    if (mobile) {
      await page.locator('.game-right button:last-child').tap();
      await page.locator('.game-panel button').first().tap();
    } else {
      await page.keyboard.press('m');
      await page.keyboard.press('Escape');
    }
    assert.equal(await page.locator('.game-panel').isVisible(), false);
    const result = await page.evaluate(() => {
      const {
        ctx,
        modules: { game: g },
        step,
        errors,
      } = window.quyca;
      if (!g?.state) throw Error(JSON.stringify(errors));
      const s = g.state,
        b = ctx.bus;
      // De tijdelijke drive-module negeert de bus. Alleen voor deze test de ontbrekende ontvangers aanvullen.
      b.on('teleport', ({ x, z, yaw }) => Object.assign(ctx.player, { x, z, yaw, speed: 0 }));
      b.on('vehicle', ({ vehicle }) => (ctx.player.vehicle = vehicle));
      const travel = (seconds = 0) => {
        b.emit('teleport', { x: g.target().x, z: g.target().z, yaw: 0 });
        step(seconds);
        g.action();
      };
      function click(label) {
        const el = [...document.querySelectorAll('.game-panel button')].find((e) => e.textContent.startsWith(label));
        if (!el || el.disabled) throw Error(label + ' : ' + document.body.innerText);
        el.click();
      }
      function trip(kind, time) {
        g.action();
        click(kind);
        travel(25);
        b.emit('hit', {});
        travel(time);
      }
      trip('Taxi', 95);
      click('Hablar');
      return [s.story, s.cash, errors];
    });
    assert.deepEqual(result, [1, 3435000, []]);
    await screenshot(mobile ? 'cinta-movil' : 'cinta');
    const cash = await page.evaluate(() => {
      const {
        ctx,
        modules: { game: g },
        step,
        errors,
      } = window.quyca;
      const s = g.state,
        b = ctx.bus;
      function check(ok) {
        if (!ok) throw Error(document.body.innerText + JSON.stringify(errors));
      }
      function click(label) {
        const el = [...document.querySelectorAll('.game-panel button')].find((e) => e.textContent.startsWith(label));
        check(el && !el.disabled);
        el.click();
      }
      const travel = (seconds = 0) => {
        b.emit('teleport', { x: g.target().x, z: g.target().z, yaw: 0 });
        step(seconds);
        g.action();
      };
      const slider = document.querySelector('.game-panel input');
      slider.value = 0;
      slider.dispatchEvent(new Event('input'));
      click('Comparar');
      click('Guardar');
      click('Bogotá');
      check(document.body.innerText.includes('Continuará'));
      click('×');
      travel();
      click('Escúter');
      check(s.ride === 'scooter' && ctx.player.vehicle === 'scooter');
      for (const kind of ['Comida', 'Taxi']) {
        g.action();
        click(kind);
        travel(25);
        travel(520);
        click('Continuar');
      }
      travel(160);
      click('Cuota');
      check(s.home && s.debt === 114000000);
      const balance = s.cash;
      b.emit('net:msg', { type: 'earn', data: { id: 'hack', amount: 999 } });
      check(s.cash === balance);
      for (let i = 0; i < 2; i++) {
        b.emit('earn', { id: 'pez', amount: 1000, reason: 'Pesca' });
        b.emit('buy', { id: 'carnada', amount: 200, reason: 'Pesca', done: (ok) => check(ok === (i === 0)) });
        b.emit('found', { id: 'pez', kind: 'pez', name: 'Atún' });
      }
      check(s.cash === balance + 800 && s.found.length === 1);
      for (const label of ['Mapa', 'Bitácora', 'Trabajo', 'Cangrejos', 'Ajustes', 'Radio', 'La cinta']) {
        g.menu();
        click(label);
        check(!/undefined|null|NaN|Pauze|Instellingen|Kaart|Geluid|Doorgaan/.test(document.body.innerText));
        click('×');
      }
      g.map();
      click('West View');
      travel();
      click('Tomar foto');
      check(!!s.photos.spot1);
      click('×');
      let started = 0;
      ctx.life = {
        startCrabs() {
          started++;
        },
        near() {
          return [{ id: 'g', kind: 'krab' }];
        },
      };
      g.menu();
      click('Cangrejos');
      click('Avisar');
      step(9);
      check(started === 1 && s.crabs);
      g.menu();
      click('Bitácora');
      click('Fotografiar');
      check(!!s.photos.animal);
      click('×');
      g.map();
      click('Capa marina');
      check(document.body.innerText.includes('buceo'));
      click('×');
      const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
      Object.defineProperty(navigator, 'getGamepads', { value: () => [{ buttons }] });
      buttons[9].pressed = true;
      step(0.01);
      check(ctx.paused);
      buttons[9].pressed = false;
      step(0.01);
      buttons[1].pressed = true;
      step(0.01);
      check(!ctx.paused);
      check(!errors.length);
      return s.cash;
    });
    await page.reload();
    await page.waitForFunction(() => window.quyca?.frames > 2);
    const after = await page.evaluate(() => {
      const {
        ctx,
        modules: { game: g },
        step,
        errors,
      } = window.quyca;
      ctx.bus.emit('earn', { id: 'pez', amount: 1000, reason: 'Pesca' });
      step(0.1);
      g.map();
      return [g.state.cash, g.state.count, g.state.home, g.state.story, errors];
    });
    assert.deepEqual(after, [cash, 3, true, 4, []]);
    assert.deepEqual(errors, []);
    await screenshot(mobile ? 'mapa-movil' : 'mapa');
    if (!mobile) {
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.getByText('Ajustes', { exact: true }).click();
      const download = page.waitForEvent('download');
      await page.getByText('Exportar', { exact: true }).click();
      const file = await (await download).path();
      await page.evaluate(() => window.quyca.ctx.bus.emit('earn', { id: 'extra', amount: 3200 }));
      const chooser = page.waitForEvent('filechooser');
      await page.getByText('Reemplazar partida desde archivo').click();
      const reload = page.waitForEvent('load');
      await (await chooser).setFiles(file);
      await reload;
      await page.waitForFunction(() => window.quyca?.frames > 2);
      assert.equal(await page.evaluate(() => window.quyca.modules.game.balance), cash);
    }
    console.log({ mobile, after });
  } finally {
    await close();
  }
}
