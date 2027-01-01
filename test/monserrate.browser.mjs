import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for (const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile,query:'test&taal=es&manual'});
  try {
    await page.emulateMedia({reducedMotion:'no-preference'});
    const click=selector=>page.locator(selector)[mobile?'tap':'click']();
    const foto=async name=>{
      await page.evaluate(()=>quyca.ctx.draw());
      await page.screenshot({path:`dist/schermen/monserrate-${name}-${mobile?'movil':'pc'}.png`});
      assert.ok(await page.evaluate(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect();
        const nav=box('.cerro nav'), title=box('.cerro header');
        return title.bottom<nav.top && nav.bottom<=innerHeight && nav.left>=0 && nav.right<=innerWidth &&
          [...document.querySelectorAll('.cerro button')].every(b=>b.getBoundingClientRect().height>=44);
      }));
    };
    const step=n=>page.evaluate(n=>{for(let i=0;i<n;i++) quyca.step(.1);},n);
    const estado=()=>page.evaluate(()=>{
      const {clock,player,plaza}=quyca.ctx;
      return [clock.hours,clock.day,player.x,player.z,player.vehicle,plaza.p];
    });
    await click('.game-menu');
    await page.getByRole('button',{name:'Bogotá · Plaza de Bolívar'}).click();
    await page.locator('.plaza-cerro').waitFor();
    const antes=await estado();
    await click('.plaza-cerro');
    const elegir=id=>click(`.cerro [data-id="${id}"]`);
    const texto=()=>page.locator('.cerro header').innerText();
    const aviso=()=>page.locator('.cerro [role=status][aria-live=polite]').textContent();
    const foco=()=>page.evaluate(()=>document.activeElement.dataset.id);
    // Sin dar un paso, la vuelta termina en la estación de origen.
    await elegir('pie');
    await page.keyboard.press('Tab');
    assert.equal(await foco(),'regreso');
    await page.keyboard.press('Enter');
    await step(1);
    assert.match(await texto(),/Pie del cerro/);
    assert.equal(await foco(),'cable');
    assert.match(await aviso(),/Pie del cerro/);
    await elegir('cable');
    await step(25);
    assert.equal(await aviso(),'');
    await elegir('paso');
    const pausa=await texto();
    await step(25);
    assert.equal(await texto(),pausa);
    await elegir('regreso');
    await elegir('paso');
    await step(30);
    assert.match(await texto(),/Pie del cerro/);
    for (const ruta of ['cable','riel','pie']) {
      for (const subida of [true,false]) {
        await elegir(ruta);
        if (ruta==='pie') {
          await step(20);
          assert.match(await texto(),/\b0 %/);
          if (mobile) await elegir('paso');
          else await page.keyboard.down('w');
          await step(61);
          assert.match(await texto(),/Descanso/);
        } else await step(48);
        if (subida) await foto(ruta);
        await step(160);
        await page.keyboard.up('w');
        assert.match(await texto(),subida?/Cumbre/:/Pie del cerro/);
        assert.match(await aviso(),subida?/Cumbre/:/Pie del cerro/);
        if (subida) {
          if (ruta==='cable') {
            await elegir('pie');
            await page.evaluate(()=>{
              const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
              Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
              pad.axes[0]=1; quyca.step(.05);
              pad.axes[0]=0; quyca.step(.05);
              pad.buttons[2]={pressed:true,value:1}; quyca.step(.05);
              // Mantener X no debe abrir el mirador al recuperar el foco.
              quyca.step(.05);
              delete navigator.getGamepads;
              quyca.step(.05);
            });
            assert.match(await aviso(),/Cumbre/);
            assert.equal(await foco(),'vista');
          }
          if (ruta==='cable') await foto('iglesia');
          await elegir('comida');
          assert.match(await texto(),/almojábana/);
          await elegir('postal');
          assert.match(await texto(),/álbum/);
          assert.match(await aviso(),/álbum/);
          await step(1);
          if (ruta==='cable') await foto('postal');
          await elegir('vista');
          if (ruta==='cable') await foto('ocaso');
          await step(130);
          assert.match(await texto(),/Noche/);
          assert.match(await aviso(),/Noche/);
          if (ruta==='cable') await foto('luces');
          await elegir('cumbre');
        }
      }
    }
    assert.equal(await page.evaluate(()=>quyca.ctx.inventory.items.filter(i=>i.id==='postal:monserrate').length),1);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')).found.filter(i=>i.id==='postal:monserrate').length),1);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage');
    const bytes=usedSize+backingStorageSize;
    const info=await page.evaluate(()=>quyca.info);
    console.log({mobile,bytes,info});
    assert.ok(bytes<=250e6 && info.calls<=120 && info.triangles<=600000);
    await elegir('plaza');
    assert.deepEqual(await estado(),antes);
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.plaza-cerro')));
    await page.emulateMedia({reducedMotion:'reduce'});
    await click('.plaza-cerro');
    await elegir('riel');
    await step(1);
    assert.match(await texto(),/Cumbre/);
    await elegir('vista');
    await step(130);
    assert.match(await texto(),/Atardecer/);
    await elegir('noche');
    await step(1);
    assert.match(await texto(),/Noche/);
    await page.keyboard.press('Escape');
    assert.deepEqual(await estado(),antes);
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.plaza-cerro')));
    await click('.plaza-cerro');
    await elegir('pie');
    await page.keyboard.down('w');
    await page.keyboard.press('e');
    await step(10);
    assert.deepEqual(await estado(),antes);
    await page.keyboard.up('w');
    await page.keyboard.press('f');
    await step(1);
    await page.keyboard.down('d');
    await step(1);
    await page.keyboard.up('d');
    assert.ok(await page.evaluate(()=>document.activeElement.dataset.id==='riel'));
    await page.evaluate(()=>{quyca.ctx.netOpen=true; quyca.step(.05); quyca.ctx.netOpen=false;});
    assert.ok(await page.evaluate(()=>!quyca.ctx.player.busy && !quyca.ctx.plaza && document.activeElement.matches('.game-menu')));
    assert.deepEqual([...errors,...await page.evaluate(()=>quyca.errors)],[]);
  } finally { await close(); }
}
