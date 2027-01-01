import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
const motor={firefox,webkit,chromium}[process.env.MOTOR||'chromium'];
const b=await motor.launch(motor===chromium?{channel:'chrome',args:['--use-mock-keychain','--enable-unsafe-swiftshader']}:{});
const s=await serve(0,'/quyca/');
try {
  for (const caso of ['ahorro','reduce','3g','2g','error','espera','directo','playa','destino','pausa']) {
    const p=await b.newPage({reducedMotion:caso==='reduce'?'reduce':'no-preference'});
    await p.addInitScript(caso=>{
      const original=window.fetch;
      window.descargas=[];
      window.fetch=(url,opciones)=>{
        if (String(url).endsWith('.mp4')) descargas.push({signal:opciones.signal,activo:!!document.querySelector('video.visible')});
        return original(url,opciones);
      };
      Object.defineProperty(navigator,'connection',{value:{saveData:caso==='ahorro',effectiveType:caso}});
    },caso);
    let pedidos=0;
    await p.route('**/*.mp4',ruta=>{
      pedidos++;
      if (caso==='error') return ruta.abort();
      if (caso!=='espera') return ruta.continue();
    });
    await p.goto(s.url+(caso==='directo'?'?test&visita=1':'?test&inicio=1'),{waitUntil:'domcontentloaded'});
    if (caso==='directo') {
      await p.waitForTimeout(400);
      assert.equal(await p.locator('dialog.inicio').count(),0);
      assert.equal(pedidos,0);
    } else {
      await p.waitForSelector('.inicio button');
      assert.equal(await p.locator('.inicio img').count(),1,caso);
      if (['ahorro','reduce','3g','2g'].includes(caso)) {
        await p.waitForTimeout(300);
        assert.equal(pedidos,0);
      } else if (caso==='error') {
        await p.waitForFunction(()=>document.querySelector('.pausa')?.hidden);
        assert.ok(pedidos>0);
        assert.equal(await p.locator('video').count(),0);
        assert.ok(await p.locator('.inicio img').isVisible());
      } else if (caso==='playa') {
        await p.click('.destino');
        await p.waitForURL(/visita=1/);
        assert.equal(new URL(p.url()).searchParams.get('plek'),'12.58635,-81.69721');
        if (motor===chromium) {
          await p.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:60000});
          assert.ok(await p.evaluate(()=>{
            const {x,z}=quyca.ctx.player;
            return Math.hypot(x-1932.9,z+5127.3)<10;
          }));
        }
      } else if (caso==='destino') {
        await p.waitForFunction(()=>descargas.length===2);
        assert.deepEqual(await p.evaluate(()=>descargas.map(d=>d.activo)),[false,true]);
        await p.evaluate(()=>document.querySelector('video.visible').currentTime=5);
        await p.waitForFunction(()=>document.querySelector('.destino').textContent.includes('Bogotá'));
        await p.click('.destino');
        await p.waitForURL(/lugar=simon-bolivar/);
      } else if (caso==='espera') {
        await p.waitForTimeout(300);
        assert.equal(pedidos,1);
        await p.evaluate(()=>{
          Object.defineProperty(document,'hidden',{value:true,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        assert.ok(await p.evaluate(()=>descargas[0].signal.aborted));
        await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
        await p.waitForFunction(()=>descargas.length===2);
        await p.locator('.inicio>button').nth(1).click();
        await p.waitForSelector('input[type=search]');
        assert.ok(await p.evaluate(()=>descargas.every(d=>d.signal.aborted)));
        await p.keyboard.press('Escape');
        await p.locator('.inicio>button').first().click();
        await p.waitForURL(/regreso=1/);
        assert.equal(await p.locator('video').count(),0);
      } else {
        await p.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
        await p.evaluate(()=>{
          window.video=document.querySelector('video');
          Object.defineProperty(document,'hidden',{value:true,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        });
        assert.ok(await p.evaluate(()=>video.paused));
        await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
        await p.waitForFunction(()=>!video.paused);
        await p.click('.pausa');
        assert.ok(await p.evaluate(()=>video.paused));
        await p.locator('.inicio>button').nth(1).click();
        assert.ok(await p.evaluate(()=>!video.hasAttribute('src') && !video.isConnected));
      }
    }
    await p.close();
  }
} finally {await b.close();s.close();}
