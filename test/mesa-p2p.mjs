// Tres mundos reales. Un pago antes del cierre abrupto y otro después.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { restaurant } from '../src/interiors/rules.js';

const runs=[];
const click=(p,id)=>p.locator(`[data-mesa^="${id}"]`).first().click({timeout:30000});
const snapshot=p=>p.evaluate(()=>{
  const {mesa,cash,ledger}=JSON.parse(localStorage.getItem('quyca.test.game'));
  return {mesa,cash,receipts:ledger.filter(k=>k.startsWith('mesa:'))};
});
try {
  let hash='';
  for(const name of ['Sol','Mar','Luz']) {
    const run=await open({query:'test&net=1&taal=es'+hash});
    runs.push(run);
    const {page}=run;
    await page.evaluate(([x,z,yaw])=>{
      const {ctx}=quyca;
      ctx.setLang('es');
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:x+1.6*Math.sin(yaw),z:z+1.6*Math.cos(yaw),yaw});
    },restaurant.puerta);
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
    hash=new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
    await page.keyboard.press('f');
    await page.locator('[data-mesa=create]').waitFor();
  }
  const pages=runs.map(r=>r.page);
  await Promise.all(pages.map(p=>p.waitForFunction(()=>quyca.ctx.peers.size===2,null,{timeout:90000})));
  const a=pages[(await Promise.all(pages.map(p=>p.evaluate(()=>quyca.ctx.net.host)))).indexOf(true)];
  const [b,c]=pages.filter(p=>p!==a);
  await click(a,'create');
  for(const p of [b,c]) await click(p,'join');
  await a.locator('.mesa').getByText(/3\/6/).waitFor();
  await click(a,'start');
  for(const p of pages) for(const key of ['dish0','pedido','servido','comido']) await click(p,key);
  await click(b,'tip');await click(b,'pay');
  await Promise.all(pages.map(p=>p.locator('.mesa').getByText(/3\/3 pedidos .*1\/3 pagados/).waitFor()));
  const paid=await snapshot(b), pending=await snapshot(c);
  assert.equal(paid.cash,73000);assert.equal(pending.cash,85000);
  assert.deepEqual(paid.mesa.seats,pending.mesa.seats);
  assert.equal(paid.mesa.id,pending.mesa.id);
  const session=await a.context().newCDPSession(a), crashed=a.waitForEvent('crash');
  session.send('Page.crash').catch(()=>{});
  await crashed;
  for(const p of [b,c]) await p.waitForFunction(()=>quyca.ctx.peers.size===1,null,{timeout:30000});
  assert.deepEqual(await snapshot(b),paid);assert.deepEqual(await snapshot(c),pending);
  await click(c,'pay');
  const after=await snapshot(c);
  assert.equal(after.cash,74000);
  for(const p of [b,c]) {
    const saved=await snapshot(p);
    assert.equal(saved.receipts.length,1);
    await p.reload();await p.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});
    assert.deepEqual(await snapshot(p),saved);
    assert.equal(await p.evaluate(()=>quyca.ctx.inventory.mesa.phase),'pagado');
    assert.deepEqual(await p.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(runs.find(r=>r.page===p).errors,[]);
  }
  console.log('Tres comensales, caída del anfitrión, dos recibos únicos tras recargar',paid.cash,after.cash);
} finally {await Promise.all(runs.map(r=>r.close()));}
