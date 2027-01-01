import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
const servidor=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  const page=await browser.newPage({hasTouch:true});
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(servidor.url+'?test&nivel=laag');
  await page.waitForFunction(()=>window.quyca?.frames>4,null,{timeout:90000});
  assert.equal(await page.locator('#tanque').count(),1);
  await page.evaluate(()=>{
    const {ctx,modules}=quyca;
    const l=ctx.tanqueo.cerca();
    modules.game.state.tanques.golfkar=1;
    Object.assign(ctx.player,{x:l.x,z:l.z,vehicle:'golfkar',mode:'voertuig',speed:0});
  });
  await page.locator('#tanque button').last().tap();
  await page.locator('#islero [data-valor="5000"]').click();
  await page.waitForFunction(()=>!document.querySelector('#islero').open);
  const s=await page.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')));
  assert.equal(s.cash,80000);
  assert.ok(s.tanques.golfkar>1);
} finally { await browser.close(); servidor.close(); }
