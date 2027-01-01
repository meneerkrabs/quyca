import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const { page, errors, close } = await open({ query: 'test&taal=es' });
try {
  const fallos = await page.evaluate(() => {
    const { ctx, modules: { baile } } = quyca;
    ctx.setLang('es');
    ctx.bus.emit('vehicle', { vehicle: 'voet' });
    const abiertos = new Set();
    window.AudioContext = class {
      constructor() { abiertos.add(this); }
      currentTime = 0;
      resume() {}
      close() { abiertos.delete(this); }
      createBuffer() { return { getChannelData: () => new Float32Array(8) }; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }, connect() {} }; }
      createOscillator() { return { frequency: { setValueAtTime() {} }, start() {}, stop() {}, connect() {} }; }
    };
    ctx.soundOn = () => true;
    const fallos = [];
    for (const salida of ['Listo', 'Parar', 'Esc', 'fin', 'pareja', 'teleport', 'policía', 'caída']) {
      ctx.bus.emit('teleport', baile.spot);
      if (salida === 'Listo') {
        baile.open();
        document.querySelector('.baile-panel button:last-child').click();
        baile.avanzar(1);
        ctx.test = false;
        baile.update(0);
      } else {
        ctx.test = false;
        if (salida === 'pareja') {
          ctx.peers.set('luz', { name: 'Luz' });
          baile.start('salsa', 'pareja', { peer: 'luz' });
        } else baile.start('salsa', 'solo');
      }
      ctx.test = true;
      if (abiertos.size !== 1) throw Error('No suena: ' + salida);
      if (salida === 'Listo' || salida === 'Parar') document.querySelector('.baile-stop').click();
      if (salida === 'Esc') dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      if (salida === 'fin') baile.avanzar(200);
      if (salida === 'pareja') ctx.peers.clear();
      if (salida === 'teleport') ctx.bus.emit('teleport', { ...baile.spot, x: baile.spot.x + 10 });
      if (salida === 'policía') ctx.bus.emit('police', { kind: 'arrest' });
      if (salida === 'caída') ctx.player.fall = 1;
      baile.update(0);
      if (abiertos.size || baile.dancing || (salida === 'teleport' && ctx.player.x !== baile.spot.x + 10)) fallos.push(salida);
      ctx.player.fall = 0;
      baile.stop();
      if (!document.querySelector('.baile-panel').hidden) {
        const botones = document.querySelectorAll('.baile-panel button');
        botones[salida === 'fin' ? botones.length - 1 : 0].click();
      }
    }
    return fallos;
  });
  assert.deepEqual(fallos, []);
  assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
} finally { await close(); }
