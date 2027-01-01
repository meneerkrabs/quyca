import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { restaurant } from '../src/interiors/rules.js';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile});
  try {
    const enter=async(street=false)=>{
      await page.waitForFunction(()=>window.quyca?.frames>2);
      await page.evaluate(([x,z,yaw])=>{
        const {ctx}=quyca;
        ctx.setLang('es');
        ctx.bus.emit('vehicle',{vehicle:'voet'});
        ctx.bus.emit('teleport',{x:x+1.6*Math.sin(yaw),z:z+1.6*Math.cos(yaw),yaw});
      },restaurant.puerta);
      await page.waitForFunction(()=>quyca.ctx.interiors.near()?.dining,null,{timeout:8000});
      if (street) await page.screenshot({path:`dist/schermen/mesa-calle-${mobile?'movil':'pc'}.png`});
      await page.keyboard.press('f');
      await page.waitForFunction(()=>quyca.ctx.interiors.visit?.crowd,null,{timeout:8000});
    };
    const btn=k=>page.locator(`[data-mesa="${k}"]`);
    const click=k=>mobile?btn(k).tap({timeout:8000}):btn(k).click({timeout:8000});
    const money=()=>page.evaluate(()=>quyca.ctx.inventory.cash);
    const shot=async label=>{
      await page.waitForTimeout(300);
      const fits=await page.evaluate(()=>{
        const [a,b]=Array.from(document.querySelectorAll('.mesa div'),el=>el.getBoundingClientRect());
        const {camera}=quyca.ctx.interiors.visit;
        const point=new quyca.ctx.THREE.Vector3(0,.8,-4).project(camera);
        const y=(1-point.y)*innerHeight/2;
        return a.bottom<y && b.top>y && b.bottom<=innerHeight && b.left>=0 && b.right<=innerWidth;
      });
      assert.ok(fits,'Mesa visible entre los controles');
      await page.screenshot({path:`dist/schermen/mesa-${label}-${mobile?'movil':'pc'}.png`});
    };
    await enter(true);
    const cash=await money();
    await click('create');await click('start');
    const saved=await page.evaluate(()=>quyca.ctx.inventory.mesa);
    assert.equal(saved.phase,'reserva');
    await page.reload();await enter();
    assert.deepEqual(await page.evaluate(()=>quyca.ctx.inventory.mesa),saved);
    if (mobile) {await click('dish0');await click('pedido');}
    else {
      await btn('dish1').focus();
      await page.keyboard.press('Shift+Tab');
      const focused=()=>page.evaluate(()=>document.activeElement.dataset.mesa);
      assert.equal(await focused(),'dish0');
      await page.keyboard.press('Enter');
      assert.equal(await focused(),'pedido');
      assert.match(await page.locator('.mesa [role=status][aria-live=polite]').innerText(),/Pedido registrado/);
      await shot('foco');
      await page.keyboard.press('Enter');
      assert.equal(await focused(),'servido');
    }
    await shot('plato');
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    const heap=await cdp.send('Runtime.getHeapUsage');
    const bytes=heap.usedSize+heap.backingStorageSize;
    const stats=await page.evaluate(()=>quyca.info);
    console.log({mobile,stats,bytes});
    if (mobile) assert.ok(stats.calls<=120 && stats.triangles<=600000 && bytes<=250e6);
    await click('servido');await click('comido');
    assert.match(await btn('tip').innerText(),/No/);
    await shot('cuenta');
    await page.evaluate(()=>{
      const old=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw Error('cuota');};
      try {document.querySelector('[data-mesa=pay]').click();} finally {Storage.prototype.setItem=old;}
    });
    assert.equal(await money(),cash);
    await page.reload();await enter();
    if (mobile) await click('tip');
    await page.evaluate(()=>{const b=document.querySelector('[data-mesa=pay]');b.click();b.click();});
    const balance=cash-15000-(mobile?1000:0);
    assert.equal(await money(),balance);
    await page.reload();await enter();
    assert.equal(await money(),balance);
    assert.equal(await btn('pay').count(),0);
    await click('done');
    if (mobile) await click('work');
    else await page.evaluate(()=>{
      const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
      Object.defineProperty(navigator,'getGamepads',{value:()=>[{axes:[0,0,0,0],buttons}]});
      for(const i of [3,2]) {buttons[i]={pressed:true,value:1};quyca.step(.02);buttons[i]={pressed:false,value:0};quyca.step(.02);}
    });
    const dish=(await page.locator('.mesa').innerText()).includes('Arroz')?0:1;
    await shot('turno');
    for (const k of ['take','tray'+(1-dish),'tray'+dish,'deliver','bill','clean','wage','exit']) await click(k);
    assert.equal(await money(),balance+8000);
    assert.ok(await page.evaluate(()=>!quyca.ctx.interiors.visit && !quyca.ctx.player.busy));
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
  } finally {await close();}
}
