import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
import assert from 'node:assert/strict';
const srv=await serve(), browsers=[], pages=[];
try {
  for(let i=0;i<6;i++) {
    const browser=await chromium.launch({channel:'chrome',args:['--use-mock-keychain']});
    browsers.push(browser);
    const page=await browser.newPage(); pages.push(page);
    await page.goto(srv.url+'p2p/?test&net=1&publico=1');
    await page.waitForFunction(()=>window.lab);
    assert.ok(await page.evaluate(()=>!lab.net.session));
    await page.locator('.net-publico').click({timeout:5000});
    await page.evaluate(()=>{const start=performance.now();const id=setInterval(()=>{
      if(lab.ctx.visitantes.size) {window.primero=performance.now()-start;clearInterval(id)}
    },30)});
    await page.waitForTimeout(1500);
  }
  await Promise.all(pages.map(page=>page.waitForFunction(()=>lab.ctx.visitantes.size===5,null,{timeout:90000})));
  console.log('Primero (ms)',await Promise.all(pages.map(page=>page.evaluate(()=>primero))));
  const [a]=pages;
  assert.equal(await a.evaluate(()=>lab.ctx.peers.size+lab.messages.length),0);
  await a.evaluate(()=>lab.net.session.block([...lab.ctx.visitantes.keys()][0]));
  await a.waitForFunction(()=>lab.ctx.visitantes.size===4);
  await a.locator('.net-solo').click();
  assert.equal(await a.evaluate(()=>lab.ctx.visitantes.size),0);
} catch(e) {
  for(const p of pages) console.log(await p.evaluate(()=>[lab.ctx.visitantes.size,lab.net.session?.conexiones.size,...[...lab.net.session?.salas.values()??[]].map(s=>[s.links.size,s.error,Object.keys(s.room.getPeers()).length])]));
  throw e;
} finally {await Promise.all(browsers.map(b=>b.close()));srv.close()}
