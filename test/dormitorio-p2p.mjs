// Tres clientes y señalización WebRTC real. Ejecutar por separado, como hoteles-p2p.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { dorm } from '../src/interiors/stay.js';

const runs=[];
try {
  let hash='';
  for(const name of ['Sol','Mar','Luna']) {
    const run=await open({query:'test&net=1&taal=es'+hash});
    runs.push(run);
    const {page}=run;
    await page.evaluate(([x,z,yaw])=>{
      const {ctx}=quyca;
      ctx.setLang('es');
      window.received=[];
      ctx.bus.on('net:msg',({type,data})=>{
        if(type==='dorm' || (type==='interior' && data) || type==='barrier') window.received.push({type,data});
      });
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
      ctx.interiors.enter();
    },dorm.puerta);
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
    hash=new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
  }
  const [a,b,c]=runs.map(r=>r.page);
  await Promise.all(runs.map(({page})=>page.waitForFunction(()=>quyca.ctx.peers.size===2,null,{timeout:90000})));
  for(const page of [a,b]) {
    await page.evaluate(()=>{
      const {ctx,modules}=quyca;
      function walk(){
        ctx.input.throttle=1;
        for(let j=0;j<14;j++) modules.interiors.update(.05);
        ctx.input.throttle=0;
      }
      const press=()=>document.querySelector('.interiors-act').click();
      walk(); press(); press(); walk(); press();
    });
    await page.locator('[data-dorm="start"]').waitFor();
  }
  assert.equal(await c.evaluate(()=>quyca.ctx.inventory.stay),null);
  const invite=()=>a.getByText('Invitar · Mar',{exact:true}).click();
  await invite();
  await b.getByText('Unirse · Sol',{exact:true}).click();
  await a.waitForFunction(()=>window.received.some(m=>m.data.op==='yes'));
  await a.locator('[data-dorm="start"]').click();
  for(const page of [a,b]) await page.waitForFunction(()=>document.querySelector('.interiors-dorm').innerText.includes('Ronquido lejano'));
  await b.locator('[data-dorm="close"]').click();
  await a.waitForFunction(()=>window.received.some(m=>m.data.op==='leave'));
  // Barreras ordenadas en el mismo canal. El transporte sigue abierto después de salir.
  const barrier=async n=>{
    await a.evaluate(n=>quyca.ctx.net.send('barrier',n),n);
    for(const page of [b,c]) await page.waitForFunction(n=>window.received.some(m=>m.type==='barrier' && m.data===n),n);
  };
  await barrier(1);
  const count=()=>b.evaluate(()=>window.received.filter(m=>m.data.op==='sync').length);
  const before=await count();
  assert.ok(before>0);
  await a.waitForFunction(()=>document.querySelector('.interiors-dorm').innerText.includes('01:20') || document.querySelector('.interiors-dorm').innerText.includes('02:10'));
  await barrier(2);
  assert.equal(await count(),before);
  assert.deepEqual(await c.evaluate(()=>window.received.filter(m=>m.type!=='barrier')),[]);
  for(const {page,errors} of runs) {
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
  }
  console.log('WebRTC: tercero sin llave aislado, salida revocada con conexión activa');
} finally { await Promise.all(runs.map(r=>r.close())); }
