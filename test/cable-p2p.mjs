import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

const runs=[];
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click({timeout:8000});
try {
  await mkdir('dist/schermen',{recursive:true});
  let hash='';
  for(const name of ['Sol','Mar','Luna']) {
    const run=await open({mobile:name==='Luna',query:'test&net=1&taal=es&kwaliteit=laag'+hash});
    runs.push(run);
    const {page}=run;
    // Preparar la parada antes de conectar: un salto en sala no es una pose válida.
    await page.evaluate(()=>{
      const {ctx}=quyca, stop=ctx.life.line.served[1][0];
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:stop.x,z:stop.z,yaw:0});
    });
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await click(page,'Conectar');
    await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
    hash=new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
  }
  const [a,b,c]=runs.map(r=>r.page);
  // B sigue en la isla mientras el anfitrión visita el andén.
  await Promise.all([a,b,c].map(p=>p.waitForFunction(()=>quyca.ctx.peers.size===2,null,{timeout:60000})));
  await b.waitForFunction(()=>quyca.ctx.life.snapshot().some(row=>row[1]===9));
  await a.locator('.game-menu').click();
  await click(a,'Bogotá · TransMiCable');
  await click(a,'Caminar al andén');
  const origen=await a.evaluate(()=>[quyca.ctx.player.x,quyca.ctx.player.z]);
  const buses=await a.evaluate(()=>quyca.ctx.life.snapshot().filter(row=>row[1]===9));
  assert.ok(buses.length);
  await a.waitForFunction(inicial=>quyca.ctx.life.snapshot().some(([id,t,x,z])=>
    t===9 && inicial.some(([otro,,u,v])=>id===otro && Math.hypot(x-u,z-v)>150)),buses,{timeout:20000});
  await b.waitForFunction(inicial=>quyca.ctx.life.snapshot().some(([id,t,x,z])=>
    t===9 && inicial.some(([otro,,u,v])=>id===otro && Math.hypot(x-u,z-v)>150)),buses,{timeout:20000});
  assert.deepEqual(await a.evaluate(()=>[quyca.ctx.player.x,quyca.ctx.player.z]),origen);
  console.log('El bus sigue en marcha para B con el anfitrión en el andén');
  await Promise.all([b,c].map(async p=>{
    await p.locator('.game-menu').click();
    await click(p,'Bogotá · TransMiCable');
    await click(p,'Caminar al andén');
    assert.equal(await p.locator('.plaza-hud').count(),0);
  }));
  assert.ok(await a.evaluate(()=>quyca.ctx.net.host));
  const subir=p=>click(p,'Subir · Juan Pablo II');
  await subir(a);
  const foco=()=>a.evaluate(()=>document.activeElement.textContent);
  await a.keyboard.press('Tab');
  assert.equal(await foco(),'Bajar');
  await subir(b);
  await b.getByRole('button',{name:'Bajar',exact:true}).waitFor();
  await a.waitForFunction(()=>quyca.ctx.linea.viaje?.ids.length===2 && document.querySelector('.cable output').textContent.includes('2/2'));
  assert.equal(await foco(),'Bajar');
  await a.keyboard.press('Enter');
  await b.waitForFunction(()=>quyca.ctx.linea.viaje?.ids.length===1 && document.querySelector('.cable output').textContent.includes('1/2'));
  assert.equal(await b.evaluate(()=>quyca.ctx.linea.viaje.ms),0);
  assert.equal(await b.evaluate(()=>document.activeElement.textContent),'Bajar');
  await click(b,'Bajar');
  await b.waitForFunction(()=>!quyca.ctx.linea.viaje);
  await subir(a);
  await Promise.all([b,c].map(subir));
  await Promise.all([b,c].map(p=>p.waitForFunction(()=>quyca.ctx.linea.viaje || quyca.ctx.linea.aviso==='llena')));
  const [pasajero,otro]=await b.evaluate(()=>!!quyca.ctx.linea.viaje)?[b,c]:[c,b];
  assert.equal(await otro.evaluate(()=>quyca.ctx.linea.aviso),'llena');
  await pasajero.screenshot({path:'dist/schermen/cable-compartida.png'});
  await click(a,'Partir');
  await pasajero.waitForFunction(()=>quyca.ctx.linea.viaje?.ms>0);
  assert.deepEqual(await a.evaluate(()=>quyca.ctx.linea.viaje.ids),await pasajero.evaluate(()=>quyca.ctx.linea.viaje.ids));
  await runs[0].close();
  await pasajero.waitForFunction(()=>quyca.ctx.linea.aviso==='perdida');
  assert.equal(await pasajero.evaluate(()=>quyca.ctx.linea.anden),0);
  // El otro extremo puede seguir eligiendo al anfitrión anterior durante el corte.
  await Promise.all([b,c].map(p=>p.waitForFunction(()=>quyca.ctx.peers.size===1)));
  const jefe=await pasajero.evaluate(()=>quyca.ctx.net.hostId);
  await otro.waitForFunction(id=>quyca.ctx.net.hostId===id,jefe);
  assert.ok(await pasajero.evaluate(id=>quyca.ctx.net.hostId===id,jefe));
  await subir(pasajero);
  await click(pasajero,'Partir');
  await pasajero.waitForFunction(()=>quyca.ctx.linea.anden===1);
  for(const r of runs.slice(1)) assert.deepEqual(await r.page.evaluate(()=>quyca.errors),[]);
  console.log('Tres clientes: última plaza, pérdida del anfitrión y viaje nuevo');
} finally {await Promise.all(runs.map(r=>r.close()));}
