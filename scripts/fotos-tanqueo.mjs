import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import datos from '../data/estaciones.json' with {type:'json'};
import { mkdirSync } from 'node:fs';
const dir=process.argv[2]; mkdirSync(dir,{recursive:true});
const s=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  for (const width of [390,1280]) {
    const page=await browser.newPage({viewport:{width,height:width===390?844:720},hasTouch:width===390,isMobile:width===390});
    page.on('pageerror',e=>console.error(e.message));
    await page.goto(s.url+'?test&nivel=laag');
    await page.waitForFunction(()=>window.quyca?.frames>6,null,{timeout:60000});
    for (const [tipo,i,litros,hora] of [['medidor',-1,16,12],['reserva',-1,2,18],['vacio',-1,0,20],['grande',2,12,12],['sencilla',0,12,18.5],['tanqueo',2,1,12]]) {
      await page.evaluate(([fila,n,h])=>{
        const {ctx,modules}=quyca;
        ctx.clock.hours=h;
        modules.game.state.tanques.golfkar=n;
        const p=ctx.player;
        Object.assign(p,{mode:'voertuig',vehicle:'golfkar',speed:0});
        if (fila) {
          const [,,,,x,z,a,b]=fila;
          Object.assign(p,{x,z,yaw:Math.atan2(-a+b*.65,-b-a*.65)});
        }
      },[datos.isla[i],litros,hora]);
      await page.waitForTimeout(900);
      if (tipo==='tanqueo') {
        await page.locator('#tanque button').last().click({timeout:3000});
        await page.locator('#islero [data-valor="50000"]').click();
        await page.waitForTimeout(600);
      }
      await page.screenshot({path:`${dir}/${width}-${tipo}.png`});
    }
    await page.close();
  }
} finally {await browser.close();s.close();}
