// Tres mundos reales. Primero se pierde una lista; después cae el anfitrión entre pagos.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { restaurant } from '../src/interiors/rules.js';

await mkdir('dist/schermen',{recursive:true});
const click=(p,id)=>p.locator(`[data-mesa^="${id}"]`).first().click({timeout:30000});
const snapshot=p=>p.evaluate(()=>{
  const {mesa,cash,ledger}=JSON.parse(localStorage.getItem('quyca.test.game'));
  return {mesa,cash,receipts:ledger.filter(k=>k.startsWith('mesa:'))};
});
async function enter(page,name) {
  await page.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});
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
  await page.locator('.net-panel button:visible').first().click();
  await page.keyboard.press('f');
  await page.locator('.mesa:visible').waitFor();
}
const connected=(pages,n)=>Promise.all(pages.map(p=>p.waitForFunction(count=>quyca.ctx.peers.size===count,n,{timeout:90000})));
async function crash(a,b,c) {
  const session=await a.context().newCDPSession(a), crashed=a.waitForEvent('crash');
  session.send('Page.crash').catch(()=>{});
  await crashed;
  await connected([b,c],1);
}
async function blocked(p) {
  assert.equal(await p.locator('[data-mesa^=dish],[data-mesa=pay]').count(),0);
  assert.ok(await p.locator('[data-mesa=cancel]').isVisible());
  assert.doesNotMatch(await p.locator('.mesa').innerText(),/Patacones/);
  assert.equal((await snapshot(p)).cash,85000);
  assert.deepEqual((await snapshot(p)).receipts,[]);
}
for(const scenario of ['lista','baja','pago']) {
  const partial=scenario==='lista';
  const runs=[], names=new Map();
  try {
    let hash='';
    for(const name of ['Sol','Mar','Luz']) {
      const run=await open({query:'test&net=1&taal=es'+hash});
      runs.push(run);names.set(run.page,name);
      await enter(run.page,name);
      hash=new URL(run.page.url()).hash;
    }
    const pages=runs.map(r=>r.page);
    await connected(pages,2);
    const a=pages[(await Promise.all(pages.map(p=>p.evaluate(()=>quyca.ctx.net.host)))).indexOf(true)];
    const [b,c]=pages.filter(p=>p!==a);
    await click(a,'create');
    for(const p of [b,c]) await click(p,'join');
    await a.locator('.mesa').getByText(/3\/6/).waitFor();
    if (partial) await c.evaluate(host=>{
      // Suprimir solamente A → C después del transporte WebRTC. B → C sigue activo.
      const {bus}=quyca.ctx, emit=bus.emit;
      window.lost=window.other=0;
      bus.emit=(event,m)=>{
        if(event==='net:msg' && m.type==='mesa3' && m.data?.kind==='table') {
          if(m.from===host) {window.lost++;return;}
          window.other++;
        }
        emit(event,m);
      };
    },await a.evaluate(()=>quyca.ctx.net.id));
    await click(a,'start');
    await b.waitForFunction(()=>quyca.ctx.inventory.mesa?.phase==='reserva');
    if (partial) {
      await c.waitForFunction(()=>window.lost>0 && window.other>0);
      const saved=await Promise.all([b,c].map(snapshot));
      assert.deepEqual(saved.map(s=>s.mesa.phase),['reserva','espera']);
      assert.equal(saved[0].mesa.seats.length,3);
      assert.ok(saved[0].mesa.seats.includes(saved[1].mesa.seat));
      for(const p of pages) await blocked(p);
      await crash(a,b,c);
      for(const p of [b,c]) await blocked(p);
      for(const p of [b,c]) {await p.reload();await enter(p,names.get(p));}
      await connected([b,c],1);
      await b.waitForTimeout(1200);
      assert.deepEqual(await Promise.all([b,c].map(snapshot)),saved);
      for(const p of [b,c]) {
        await blocked(p);
        await p.screenshot({path:`dist/schermen/mesa-${p===b?'parcial':'espera'}.png`});
        await click(p,'cancel');
        assert.deepEqual(await snapshot(p),{mesa:null,cash:85000,receipts:[]});
        await click(p,'create');await click(p,'start');
        await p.locator('[data-mesa=dish0]').waitFor();
      }
      console.log('Lista A → C perdida, B → C entregada: sin pedido ni cobro, recarga y cancelación correctas');
    } else if (scenario==='baja') {
      for (const p of pages) await p.locator('[data-mesa=accept]').waitFor();
      await a.screenshot({path:'dist/schermen/mesa-reparto.png'});
      await click(a,'accept');
      await b.evaluate(sender=>{
        const {bus}=quyca.ctx, emit=bus.emit;
        window.held=[];
        bus.emit=(event,m)=>{
          if(event==='net:msg' && m.type==='mesa3' && m.from===sender && m.data===null) {
            window.held.push(m);return;
          }
          emit(event,m);
        };
        window.releaseCancel=()=>{bus.emit=emit;for(const m of window.held) emit('net:msg',m);};
      },await c.evaluate(()=>quyca.ctx.net.id));
      await click(c,'cancel');
      await b.waitForFunction(()=>window.held.length>0);
      // B todavía ve los tres puestos. Su aceptación no sustituye la de C.
      await click(b,'accept');
      await b.waitForFunction(()=>quyca.ctx.inventory.mesa.accepted.length===2);
      const saved=await snapshot(b);
      assert.equal(saved.mesa.phase,'firme');
      assert.equal(saved.cash,85000);assert.deepEqual(saved.receipts,[]);
      const noOrder=async()=>{
        assert.equal(await b.locator('[data-mesa^=dish],[data-mesa=pay],[data-mesa=cancel]').count(),0);
        assert.ok(await b.locator('[data-mesa=decline]').isVisible());
        assert.deepEqual(await snapshot(b),saved);
      };
      await noOrder();
      await b.screenshot({path:'dist/schermen/mesa-baja.png'});
      await b.evaluate(()=>window.releaseCancel());
      await crash(a,b,c);
      await noOrder();
      for(const p of [b,c]) {await p.reload();await enter(p,names.get(p));}
      await connected([b,c],1);
      await noOrder();
      await click(b,'decline');
      for(const p of [b,c]) {
        assert.deepEqual(await snapshot(p),{mesa:null,cash:85000,receipts:[]});
        await click(p,'create');await click(p,'start');
        await p.locator('[data-mesa=dish0]').waitFor();
      }
      console.log('Baja C → B retenida: dos acuerdos no permiten pedir. Caída, recarga y salida sin cobro');
    } else {
      for(const p of pages) await click(p,'accept');
      for(const p of pages) await p.locator('[data-mesa=dish0]').waitFor();
      const before=await snapshot(c);
      await c.reload();await enter(c,names.get(c));
      await connected(pages,2);
      assert.deepEqual(await snapshot(c),before);
      for(const p of pages) for(const key of ['dish0','pedido','servido','comido']) await click(p,key);
      await click(b,'tip');await click(b,'pay');
      await Promise.all(pages.map(p=>p.locator('.mesa').getByText(/3\/3 pedidos .*1\/3 pagados/).waitFor()));
      const paid=await snapshot(b), pending=await snapshot(c);
      assert.equal(paid.cash,73000);assert.equal(pending.cash,85000);
      assert.deepEqual(paid.mesa.seats,pending.mesa.seats);
      assert.equal(paid.mesa.id,pending.mesa.id);
      await crash(a,b,c);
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
      }
      console.log('Recarga antes del pedido y caída entre pagos: dos recibos únicos',paid.cash,after.cash);
    }
    for(const p of [b,c]) {
      assert.deepEqual(await p.evaluate(()=>quyca.errors),[]);
      assert.deepEqual(runs.find(r=>r.page===p).errors,[]);
    }
  } finally {await Promise.all(runs.map(r=>r.close()));}
}
