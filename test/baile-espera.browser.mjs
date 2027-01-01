import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const { page, errors, close } = await open({ query: 'test&net=1&taal=es' });
try {
  const fallos = await page.evaluate(() => {
    const { ctx, modules: { baile }, step } = quyca;
    ctx.setLang('es');
    ctx.bus.emit('vehicle', { vehicle: 'voet' });
    ctx.bus.emit('teleport', baile.spot);
    const panel = document.querySelector('.baile-panel');
    const click = label => [...panel.querySelectorAll('button')].find(b => b.textContent.startsWith(label)).click();
    const luz = { ...baile.spot, name: 'Luz', mode: 'voet', y: 0, yaw: 0, speed: 0, vehicle: 'voet' };
    const fallos = [];
    let ms = performance.now();
    performance.now = () => ms;
    const data = { to: ctx.net.id, kind: 'salsa', id: 'inv' };
    const msg = (type, from = 'luz') => ctx.bus.emit('net:msg', { type: 'dance:' + type, from, data });
    ctx.net.send = () => true;
    for (const caso of ['tercero', 'tarde', 'sin respuesta', 'sin confirmación', 'salida antes', 'salida después', 'salida de pareja']) {
      ctx.peers.set('luz', luz);
      if (caso === 'salida de pareja') {
        baile.open(); click('Salsa'); click('En pareja'); click('Luz');
      } else {
        msg('ask');
        if (!['sin respuesta', 'salida antes'].includes(caso)) click('Sí');
      }
      if (caso === 'tercero') {
        ctx.peers.set('otro', { ...luz, name: 'Mar' });
        msg('start', 'otro');
        if (baile.dancing || panel.hidden) fallos.push(caso);
        ctx.peers.delete('otro');
      }
      if (caso.startsWith('salida')) ctx.peers.clear();
      else ms += caso === 'sin respuesta' ? 15001 : 5001;
      if (caso === 'tarde') msg('start');
      step(0);
      if (!panel.hidden || ctx.paused || baile.dancing) fallos.push(caso);
      baile.stop();
      panel.hidden = true; ctx.paused = false;
    }
    // El reloj puede vencer entre dos cuadros, antes de procesar la respuesta.
    let pregunta;
    ctx.net.send = (type, d) => { if (type === 'dance:ask') pregunta = d; };
    for (const caso of ['tarde en grupo', 'última salida']) {
      ctx.peers.set('luz', luz);
      baile.open(); click('Salsa'); click('En grupo');
      if (!panel.querySelector('button').disabled) fallos.push('inicio sin votos');
      if (caso === 'última salida') ctx.peers.clear();
      else {
        ms += 15000;
        ctx.bus.emit('net:msg', { type: 'dance:yes', from: 'luz', data: { ...pregunta, to: ctx.net.id } });
      }
      step(0);
      if (baile.dancing) fallos.push(caso);
      if (caso === 'tarde en grupo') {
        if (!panel.innerText.includes('Nadie se apuntó')) fallos.push(caso);
        click('Cancelar');
      }
      if (!panel.hidden || ctx.paused) fallos.push(caso);
    }
    // Escape tras aceptar: una confirmación atrasada ya no puede empezar el baile.
    const sent = [];
    ctx.net.send = type => { sent.push(type); return true; };
    ctx.peers.set('luz', luz);
    msg('ask'); click('Sí');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
    if (!panel.hidden || ctx.paused || !sent.includes('dance:no')) fallos.push('escape no cancela');
    msg('start');
    if (baile.dancing) fallos.push('empieza después de escape');
    baile.stop(); ctx.peers.clear();
    delete performance.now;
    return fallos;
  });
  assert.deepEqual(fallos, []);
  assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
} finally { await close(); }
