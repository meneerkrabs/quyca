import assert from 'node:assert/strict';
import { open } from './browser.mjs';
const runs=[];
try {
  for(const mobile of [false,true,false]) {
    const run=await open({mobile,query:'test&net=1&publico=1&taal=es'}); runs.push(run);
    const {page}=run;
    const foto=async tipo=>{if(process.env.FOTOS && runs.length<3) await page.screenshot({path:`${process.env.FOTOS}/${tipo}-${mobile?'390':'1280'}.png`})};
    assert.equal(await page.evaluate(()=>quyca.ctx.net.publico),undefined);
    await foto('menu');
    await page.locator('.net-publico').click();
    if(await page.evaluate(()=>quyca.ctx.netOpen)) await page.locator('.game-net').click();
    await page.evaluate(i=>{
      const {ctx}=quyca;
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      const {x,y,z,yaw}=ctx.player;
      ctx.bus.emit('teleport',{x:x+i*2,y,z:z-i*2,yaw});
    },runs.length-1);
  }
  await Promise.all(runs.map(({page})=>page.waitForFunction(()=>quyca.ctx.visitantes.size===2,null,{timeout:60000})));
  for(const [i,{page}] of runs.entries()) {
    if(process.env.FOTOS && i<2) await page.screenshot({path:`${process.env.FOTOS}/grupo-${i?'390':'1280'}.png`});
    assert.deepEqual(await page.evaluate(()=>[quyca.ctx.peers.size,quyca.ctx.net.host,...quyca.errors]),[0,true]);
  }
  const [a,b]=runs.map(r=>r.page);
  await a.locator('.game-net').click();await a.locator('.net-solo').click();
  await b.waitForFunction(()=>quyca.ctx.visitantes.size===1);
  await a.reload(); await a.waitForFunction(()=>window.quyca?.frames>3);
  assert.equal(await a.evaluate(()=>quyca.modules.net.session),undefined);
} finally {await Promise.all(runs.map(r=>r.close()))}
