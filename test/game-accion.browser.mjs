import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const { page, errors, close } = await open({ query: 'test&taal=es' });
try {
  const acciones = await page.evaluate(() => {
    const { ctx, modules: { game } } = quyca;
    ctx.setLang('es');
    ctx.bus.emit('vehicle', { vehicle: 'voet' });
    game.state.job = { kind: 'taxi', loaded: false, time: 0, hits: 0 };
    const hotel = game.target();
    ctx.bus.emit('teleport', hotel);
    const resultados = [];
    let accion, nivel;
    ctx.interiors = { near: () => nivel < 2 && (nivel ? { id: 'otra' } : hotel), label: () => 'Puerta', enter: () => accion = 'Puerta' };
    ctx.busride = { canBoard: () => nivel <= 2, board: () => accion = 'Subir al bus' };
    ctx.baile = { near: () => nivel <= 3, open: () => accion = 'Bailar' };
    ctx.life.near = () => nivel <= 4 ? [{ ...ctx.player, id: 4, type: 1, kind: 'auto', speed: 0 }] : [];
    for (nivel of [0, 1, 2, 3, 4, 5]) {
      game.state.job.loaded = false;
      game.update(0.25);
      const aviso = document.querySelector('.game-context').innerText;
      accion = null;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
      if (game.state.job.loaded) accion = 'Recoger';
      if (document.querySelector('.game-panel:not([hidden])')?.innerText.includes('Robar')) {
        accion = 'Vehículo';
        dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      }
      resultados.push([aviso, accion]);
    }
    return resultados;
  });
  assert.deepEqual(acciones, ['Recoger', 'Puerta', 'Subir al bus', 'Bailar', 'Vehículo', 'Recoger'].map(x => [x + ' · F', x]));
  assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
} finally { await close(); }
