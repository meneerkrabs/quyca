// Prueba con relés reales, aparte de las pruebas de navegador sin red.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';

const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
const server = await serve(0,'/quyca/');
const pages = [], errors = [];
let hash = '';
async function join(name) {
  const page = await browser.newPage();
  pages.push(page);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${server.url}?test&net=1&kwaliteit=laag${hash}`);
  await page.waitForFunction(()=>window.quyca?.frames>2);
  await page.evaluate(() => {
    const {ctx,modules}=quyca;
    // Mantener la misma escena parada para que ambas peticiones compitan por el mismo id.
    ctx.renderer.setAnimationLoop(null);
    ctx.drive.toggle();
    const car = [...ctx.dynamic.values()].find(c=>c.kind==='auto');
    Object.assign(car,{speed:0,vx:0,vz:0,x:ctx.player.x+2,z:ctx.player.z});
    window.carId = car.id;
    const moto = [...ctx.dynamic.values()].find(c=>c.helmet!==undefined);
    Object.assign(moto,{helmet:false,passengers:2,fall:1.7});
    window.motoId = moto.id;
    setInterval(()=>{modules.net.update(); modules.game.update(.05);},50);
    modules.net.toggle();
  });
  await page.getByLabel('Naam',{exact:true}).fill(name);
  await page.getByText('Verbinden',{exact:true}).click();
  await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
  hash = new URL(page.url()).hash;
  await page.evaluate(()=>quyca.modules.net.toggle());
  return page;
}
try {
  const host = await join('Sol'), a = await join('Mar'), b = await join('Luz');
  const id = await host.evaluate(()=>quyca.ctx.net.id);
  await Promise.all(pages.map(page=>page.waitForFunction(id=>{
    const {ctx}=quyca;
    const c = ctx.dynamic.get('life:v'+carId);
    const moto=ctx.dynamic.get('life:v'+motoId);
    return moto?.helmet===false && moto.passengers===2 && moto.fall===1.7 && ctx.peers.size===2 && ctx.net.hostId===id && c?.vx===0 && (ctx.net.host || !c.edge);
  },id,{timeout:60000})));
  // El mismo anfitrión debe servir simultáneamente a las dos versiones.
  await b.evaluate(()=>quyca.ctx.net.send('drive:version',1));
  await b.waitForFunction(()=>quyca.ctx.dynamic.get('life:v'+motoId)?.helmet===true);
  assert.equal(await a.evaluate(()=>quyca.ctx.dynamic.get('life:v'+motoId)?.passengers),2);
  await b.evaluate(()=>quyca.ctx.net.send('drive:version',2));
  await b.waitForFunction(()=>quyca.ctx.dynamic.get('life:v'+motoId)?.fall===1.7);
  const interrupt = process.env.RELEVO === '1';
  if (interrupt) {
    await b.evaluate(()=>{
      const {ctx}=quyca, send=ctx.net.send;
      ctx.net.send=(type,data)=>{
        if (type!=='drive:confirm') return send(type,data);
        ctx.net.send=send;
        return true; // Se pierde el primer recibo, no la conexión.
      };
      ctx.life.take(ctx.dynamic.get('life:v'+carId));
    });
    await b.waitForFunction(()=>quyca.ctx.drive.source==='theft');
    assert.ok(await a.evaluate(()=>quyca.ctx.dynamic.get('life:v'+carId)?.reserved));
  } else await Promise.all([a,b].map(page=>page.evaluate(()=>{
    const {ctx}=quyca;
    ctx.life.take(ctx.dynamic.get('life:v'+carId));
  })));
  if (!interrupt) await Promise.all(pages.map(page=>page.waitForFunction(()=>!quyca.ctx.dynamic.has('life:v'+carId))));
  const count = async () => (await Promise.all([a,b].map(page=>page.evaluate(()=>quyca.ctx.drive.source)))).filter(s=>s==='theft').length;
  assert.equal(await count(),1);
  await host.close();
  await Promise.all([a,b].map(page=>page.waitForFunction(id=>quyca.ctx.peers.size===1 && quyca.ctx.net.hostId!==id,id)));
  if (interrupt) {
    await a.evaluate(()=>{
      const {ctx}=quyca;
      ctx.life.update(.05);
      ctx.life.take(ctx.dynamic.get('life:v'+carId));
    });
    await b.evaluate(()=>quyca.ctx.life.update(.05));
    await a.waitForFunction(()=>!quyca.ctx.dynamic.has('life:v'+carId));
    console.log('Relevo entre entrada y confirmación.');
  }
  for (const page of [a,b]) assert.ok(await page.evaluate(()=>{
    const {ctx}=quyca;
    ctx.life.update(.05);
    return !!ctx.drive.parked && !ctx.dynamic.has('life:v'+carId);
  }));
  assert.equal(await count(),1);
  console.log('Tres jugadores: una sola adjudicación antes y después del relevo.');
  for (const page of [a,b]) await page.evaluate(()=>{
    const {ctx}=quyca;
    if (ctx.drive.source) ctx.drive.toggle();
  });
  await a.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'suv'}));
  for (const kind of ['guest','loan']) {
    await b.waitForFunction(()=>[...quyca.ctx.peers.values()][0]?.vehicle==='suv');
    await a.waitForFunction(()=>[...quyca.ctx.peers.values()][0]?.mode==='voet');
    await b.evaluate(()=>quyca.modules.game.menu());
    await b.locator('.game-'+kind).click({timeout:4000});
    console.log('Solicitud:',kind);
    await a.getByText('Toestaan',{exact:true}).click({timeout:5000});
    await b.waitForFunction(kind=>quyca.ctx.drive.source===kind,kind,{timeout:5000});
    assert.equal(await b.evaluate(()=>quyca.ctx.player.vehicle),'suv');
    if (kind==='guest') {
      await a.waitForFunction(()=>[...quyca.ctx.peers.values()][0]?.mode==='buszit');
      await a.evaluate(()=>quyca.ctx.drive.toggle());
      await b.waitForFunction(()=>!quyca.ctx.drive.source);
      await a.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'suv'}));
    } else {
      assert.equal(await a.evaluate(()=>!!quyca.ctx.drive.parked),false);
      await b.evaluate(()=>quyca.ctx.drive.toggle());
      await a.waitForFunction(()=>quyca.ctx.drive.parked?.vehicle==='suv');
    }
  }
  console.log('Pasajero y préstamo con permiso; el original vuelve al dueño.');
  for (const page of [a,b]) assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
  assert.deepEqual(errors,[]);
} catch(error) {
  for (const page of pages) if (!page.isClosed()) console.log(await page.evaluate(()=>{
    const {ctx}=quyca;
    return [ctx.player.mode,ctx.player.speed,ctx.drive.source,ctx.paused,ctx.lent,document.body.innerText.slice(-250),
      [...ctx.peers.values()].map(o=>[o.vehicle,o.mode,Math.hypot(o.x-ctx.player.x,o.z-ctx.player.z)])];
  }));
  throw error;
} finally {
  await browser.close();
  server.close();
}