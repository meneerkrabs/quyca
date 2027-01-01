import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for (const mobile of [false,true]) {
  const {page,errors,close} = await open({mobile,query:'test&net=1&taal=es'});
  try {
    await page.locator('.game-net').click();
    const box = page.locator('.net-tunal');
    await box.locator('summary').click();
    const shot = async state => {
      assert.ok(await box.evaluate(e => {
        const r = e.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
          e.scrollWidth <= e.clientWidth && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }));
      await page.screenshot({path:`dist/schermen/tunal-${mobile?'movil':'pc'}-${state}.png`});
    };
    assert.match(await box.innerText(),/SIMULACIÓN/);
    await shot('solo');
    await page.evaluate(() => {
      const {net,peers,bus} = quyca.ctx;
      // El tiempo entre acciones de Playwright no debe envejecer la muestra.
      const stamp = Date.now(), inicio = performance.now();
      // Avanzar un intervalo del panel para iniciar el intercambio de reloj.
      window.delta = 100;
      performance.now = () => inicio + delta;
      net.direct = (from,type) => {
        window.key = type.split(':')[2]+'abcd1234';
        bus.emit('net:msg',{from,type:`tunal:time:${key}`,data:stamp});
      };
      Object.assign(net,{id:'b',hostId:'a',host:false});
      peers.set('a',{}); peers.set('c',{});
      bus.emit('net:leader','a');
      window.show = (from,delay) => bus.emit('net:msg',{from,type:`tunal:show:${key}`,data:[1,'Portal Tunal','P1','Centro',stamp+180000,stamp-delay]});
    });
    await page.waitForFunction(()=>window.key);
    await page.evaluate(()=>show('c',2000));
    assert.match(await box.innerText(),/SIMULACIÓN/);
    await page.evaluate(() => { show('a',42000); show('a',70000); });
    assert.match(await box.innerText(),/Antigüedad: 42 s/);
    await shot('prueba');
    await page.evaluate(() => { delta += 48000; });
    await box.getByText(/SIMULACIÓN/).waitFor();
    const titulo=box.locator('summary'), oferta=box.getByRole('button',{name:'Enviar muestra de prueba'});
    await titulo.focus();
    await page.keyboard.press('Tab');
    assert.ok(await oferta.evaluate(b=>document.activeElement===b));
    await page.evaluate(() => {
      show('a',1000);
      const {net,bus} = quyca.ctx;
      net.direct=()=>{}; // El nuevo anfitrión todavía no ha enviado su reloj.
      net.hostId='c'; bus.emit('net:leader','c'); show('a',0);
    });
    assert.match(await box.innerText(),/SIMULACIÓN/);
    assert.ok(await oferta.isVisible() && await oferta.isDisabled());
    assert.ok(await titulo.evaluate(t=>document.activeElement===t));
    await shot('relevo');
    assert.deepEqual(errors,[]);
  } finally { await close(); }
}