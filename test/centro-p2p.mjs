// Dos navegadores, con caída real de la pestaña que abrió la sala.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { plaza } from '../src/interiors/plaza.js';
const runs=[];
try {
  let hash='';
  for(const name of ['Mar','Luz']) {
    const run=await open({query:'test&net=1&taal=es'+hash});
    runs.push(run);
    const {page}=run;
    await page.evaluate(([x,z,yaw])=>{
      const {ctx}=quyca;
      ctx.setLang('es');
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:x+1.6*Math.sin(yaw),z:z+1.6*Math.cos(yaw),yaw});
    },plaza.puerta);
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
    hash=new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
    await page.keyboard.press('f');
    await page.waitForFunction(()=>quyca.ctx.interiors.visit?.crowd);
  }
  const [a,b]=runs.map(r=>r.page);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>{
    const {ctx}=quyca;
    return ctx.peers.size===1 && ctx.interiors.visiting([...ctx.peers.keys()][0]);
  },null,{timeout:90000})));
  const session=await a.context().newCDPSession(a);
  const crashed=a.waitForEvent('crash');
  session.send('Page.crash').catch(()=>{});
  await crashed;
  await b.waitForFunction(()=>!quyca.ctx.peers.size,null,{timeout:90000});
  await b.keyboard.press('e');
  await b.waitForFunction(()=>!quyca.ctx.player.busy && quyca.ctx.interiors.near()?.id==='w374898224');
  assert.deepEqual(await b.evaluate(()=>quyca.errors),[]);
  assert.deepEqual(runs[1].errors,[]);
  console.log('Plaza: presencia mutua, caída y salida libre');
} finally { await Promise.all(runs.map(r=>r.close())); }
