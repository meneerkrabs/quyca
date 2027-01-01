import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
import { fresh } from '../src/game/state.js';
const s = await serve(0,'/quyca/');
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  for (const mobile of [true,false]) {
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile});
    const errores=[];
    page.on('pageerror',e=>{console.error(e);errores.push(e.message);});
    const foto=async nombre=>{
      if (process.env.FOTOS) await page.screenshot({path:`${process.env.FOTOS}/${mobile?'movil':'pc'}-${nombre}.png`});
    };
    const boton=name=>page.getByRole('button',{name}).first();
    const listo=()=>page.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:60000});
    const red=await page.context().newCDPSession(page);
    await red.send('Network.enable');
    await red.send('Network.emulateNetworkConditions',{offline:false,latency:120,downloadThroughput:500000,uploadThroughput:125000});
    const url=s.url+'?test&inicio=1';
    await page.goto(url);
    await boton(/^Verhaal$/).waitFor({timeout:3000});
    const carga=await page.evaluate(()=>({ms:performance.now(),archivos:performance.getEntriesByType('resource').map(r=>[r.name.split('/').pop(),r.transferSize]),html:performance.getEntriesByType('navigation')[0].transferSize}));
    console.log(carga);
    assert.ok(carga.ms<2000);
    assert.ok(!carga.archivos.some(([n])=>/bin|osm|hoogte|webp|gebouwen|tesela|cabeceras/.test(n)));
    await red.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await foto('inicio');
    await page.evaluate(()=>{
      const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
      navigator.getGamepads=()=>[{axes:[0,0,0,0],buttons}];
      window.pulsar=async i=>{
        const paso=()=>new Promise(requestAnimationFrame);
        buttons[i].pressed=true; await paso(); buttons[i].pressed=false; await paso();
      };
    });
    await page.evaluate(async()=>{await pulsar(13);await pulsar(0);});
    const input=page.getByRole('searchbox');
    await input.fill('0, 0');
    await page.getByText(/Buiten de kaart/).waitFor();
    await input.fill('san andres');
    await boton(/Santander/).waitFor();
    await foto('buscar');
    await input.fill('qqxxzz');
    await page.getByText(/Geen resultaat/).waitFor();
    await foto('vacio');
    await boton(/Verras me/).click();
    assert.equal(await page.locator('.resultados button').count(),1);
    await page.locator('dialog canvas').click();
    assert.equal(await page.locator('.resultados button').count(),1);
    await input.fill('bogota');
    const soltar=Promise.withResolvers();
    await page.route('**/t-741_45.tesela',async r=>{await soltar.promise;await r.continue();},{times:1});
    const pendiente=page.waitForRequest('**/t-741_45.tesela');
    await input.press('Enter');
    await pendiente;
    assert.ok(await page.evaluate(()=>!window.quyca && !localStorage.getItem('quyca.test.game') && !document.querySelector('#laden').hidden));
    soltar.resolve();
    await listo();
    assert.ok(await page.evaluate(()=>quyca.ctx.world.listo(quyca.ctx.player.x,quyca.ctx.player.z)));
    await page.goto(url);
    await boton(/^Verhaal$/).click();
    await listo();
    await page.evaluate(s=>Object.assign(quyca.modules.game.state,s),{...fresh(),story:2,ride:'motor',cash:123456,job:{kind:'taxi',time:0,loaded:false,hits:0,sunday:false}});
    await page.goto(url);
    await boton(/Verdergaan met het verhaal/).waitFor();
    await foto('partida');
    await boton(/Verdergaan met het verhaal/).click();
    await listo();
    for(let i=0;i<3;i++) {
      const pos=await page.evaluate(()=>{
        quyca.modules.game.menu();
        const {x,z}=quyca.ctx.player;
        return {x,z};
      });
      if (!i) await foto('isla');
      await boton(/Naar een locatie/).click();
      await input.fill('4.596, -74.073');
      await boton(/4.596/).click();
      if (!i) {
        await foto('confirmar');
        await page.evaluate(()=>{window.original=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('cuota')};});
        await boton(/^Vertrekken$/).click();
        await page.getByText(/Opslaan mislukt/).first().waitFor();
        assert.ok(await page.evaluate(()=>!!quyca.modules.game));
        await page.evaluate(()=>{Storage.prototype.setItem=window.original;});
      }
      await boton(/^Vertrekken$/).click();
      await page.waitForURL(/lugar=/);
      await listo();
      if (!i) await foto('hud');
      await boton(/^Menu$/).click();
      if (!i) await foto('continente');
      if (!i) {
        await boton(/Naar een locatie/).click();
        await page.getByText('Recent',{exact:true}).waitFor();
        await input.pressSequentially('wasd');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>quyca.ctx.player.speed),0);
      }
      await boton(/Verdergaan met het verhaal/).click();
      await page.waitForURL(/regreso=1/);
      await listo();
      const v=await page.evaluate(()=>{
        const {story,cash,ride}=quyca.modules.game.state,{x,z}=quyca.ctx.player;
        return {story,cash,ride,x,z};
      });
      assert.equal(v.cash,123456); assert.equal(v.story,2); assert.equal(v.ride,'motor');
      assert.ok(Math.hypot(pos.x-v.x,pos.z-v.z)<3);
    }
    await page.goto(url);
    await page.evaluate(()=>localStorage.setItem('quyca.test.game',JSON.stringify({version:1,money:45678})));
    await page.reload();
    await boton(/Verdergaan met het verhaal/).waitFor();
    await boton(/Naar een locatie/).click();
    await input.fill('san andres');
    await boton(/Archipiélago/).click();
    await page.waitForURL(/visita=1/);
    await listo();
    assert.equal(await page.evaluate(()=>quyca.modules.game.state.cash),45678);
    assert.deepEqual(errores,[]);
    await page.close();
  }
} finally {await browser.close();s.close();}