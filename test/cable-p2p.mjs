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
    await page.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await click(page,'Conectar');
    await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
    hash=new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
  }
  const [a,b,c]=runs.map(r=>r.page);
  await Promise.all([a,b,c].map(async p=>{
    await p.waitForFunction(()=>quyca.ctx.peers.size===2,null,{timeout:60000});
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
  await click(a,'Partir');
  await pasajero.waitForFunction(()=>quyca.ctx.linea.viaje?.ms>0);
  assert.deepEqual(await a.evaluate(()=>quyca.ctx.linea.viaje.ids),await pasajero.evaluate(()=>quyca.ctx.linea.viaje.ids));
  await pasajero.screenshot({path:'dist/schermen/cable-compartida.png'});
  await runs[0].close();
  await pasajero.waitForFunction(()=>quyca.ctx.linea.aviso==='perdida');
  assert.equal(await pasajero.evaluate(()=>quyca.ctx.linea.anden),0);
  await pasajero.waitForFunction(()=>quyca.ctx.peers.size===1);
  await subir(pasajero);
  await click(pasajero,'Partir');
  await pasajero.waitForFunction(()=>quyca.ctx.linea.anden===1);
  for(const r of runs.slice(1)) assert.deepEqual(await r.page.evaluate(()=>quyca.errors),[]);
  console.log('Tres clientes: última plaza, pérdida del anfitrión y viaje nuevo');
} finally {await Promise.all(runs.map(r=>r.close()));}
