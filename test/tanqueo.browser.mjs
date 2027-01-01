import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
const servidor=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  const context=await browser.newContext({hasTouch:true});
  const page=await context.newPage();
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
  await page.locator('#islero [data-valor="5000"]').evaluate(b=>{b.click();b.click();});
  await page.waitForFunction(()=>!document.querySelector('#islero').open);
  const s=await page.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')));
  assert.equal(s.cash,80000);
  assert.ok(s.tanques.golfkar>1);
  assert.equal(s.ledger.filter(k=>k.startsWith('tanque:')).length,1);
  await page.keyboard.press('g');
  await page.locator('#islero [data-valor="50000"]').click({timeout:4000});
  await page.waitForTimeout(230);
  await page.reload();
  await page.waitForFunction(()=>window.quyca?.frames>4);
  const leer=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')));
  const tras=await leer();
  assert.equal(tras.cash,s.cash);
  assert.ok(Math.abs(tras.tanques.golfkar-s.tanques.golfkar)<.01);
  const llegar=()=>page.evaluate(()=>{
    const {ctx}=quyca, l=ctx.tanqueo.cerca();
    Object.assign(ctx.player,{x:l.x,z:l.z,vehicle:'golfkar',mode:'voertuig',speed:0});
    ctx.tanqueo.actualizar(1);
  });
  await llegar();
  await page.locator('#tanque button').last().tap();
  const otra=await page.context().newPage();
  await otra.goto(servidor.url+'?test&inicio=1');
  await otra.evaluate(()=>{
    const k='quyca.test.game', s=JSON.parse(localStorage.getItem(k));
    s.cash=70000; localStorage.setItem(k,JSON.stringify(s));
  });
  await page.waitForSelector('[data-partida-antigua]');
  await otra.close();
  await page.locator('#islero [data-valor="5000"]').click();
  await page.waitForFunction(()=>!document.querySelector('#islero').open);
  const final=await leer();
  assert.equal(final.cash,70000);
  assert.equal(final.tanques.golfkar,tras.tanques.golfkar);
  assert.equal(final.ledger.length,tras.ledger.length);
} finally { await browser.close(); servidor.close(); }