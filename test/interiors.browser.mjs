import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { shops } from '../src/interiors/rules.js';

await mkdir('dist/schermen',{recursive:true});
for (const mobile of [false,true]) {
  const {page,errors,close} = await open({ mobile });
  try {
    await page.evaluate(() => {
      const {ctx} = quyca;
      ctx.renderer.setAnimationLoop(null);
      ctx.setLang('es');
      ctx.bus.emit('vehicle',{vehicle:'voet'});
    });
    const cdp = await page.context().newCDPSession(page);
    const key = (code,time) => page.evaluate(([code,time]) => {
      dispatchEvent(new KeyboardEvent('keydown',{code}));
      while (time>0) { quyca.step(Math.min(.05,time)); time-=.05; }
      dispatchEvent(new KeyboardEvent('keyup',{code}));
    },[code,time]);
    const turn = Math.PI/2/2.3;
    for (const shop of shops) {
      const approach = await page.evaluate(([x,z,yaw]) => {
        const {ctx,step} = quyca;
        ctx.bus.emit('teleport',{x:x+1.6*Math.sin(yaw),z:z+1.6*Math.cos(yaw),yaw});
        for(let k=0;k<10;k++) step(.05);
        ctx.bus.emit('notify',{text:''});
        ctx.draw();
        return [ctx.player.x,ctx.player.z,ctx.interiors?.near()?.nombre,quyca.errors];
      },shop.puerta);
      assert.equal(approach[2],shop.nombre,JSON.stringify(approach));
      const path = `dist/schermen/${shop.id}-${mobile?'movil':'pc'}`;
      const shot = async suffix => {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => {quyca.ctx.draw();resolve();})));
        await page.screenshot({path:path+suffix+'.png'});
      };
      await shot('-calle');
      if (mobile) console.log('Calle',await page.evaluate(()=>quyca.info));
      const cash = await page.evaluate(() => quyca.modules.game.balance);
      await key('KeyW',.37);
      assert.ok(await page.evaluate(() => !quyca.ctx.player.busy));
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
      const ms = await page.evaluate(async () => {
        const {ctx,step} = quyca;
        const start = performance.now();
        dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));
        for(let k=0;k<6 && !ctx.player.busy;k++) step(.02);
        dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));
        if (!ctx.interiors.visit) throw Error(JSON.stringify([ctx.player,quyca.errors]));
        await new Promise(resolve => requestAnimationFrame(resolve));
        step(.02);
        ctx.draw();
        const gl = ctx.renderer.getContext();
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
        return performance.now()-start;
      });
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
      await shot('');
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      const bytes = heap.usedSize+heap.backingStorageSize;
      const stats = await page.evaluate(() => quyca.info);
      console.log(shop.nombre,mobile,ms,stats,bytes);
      assert.ok(ms<1000,'Entrada en menos de un segundo con CPU ×4');
      if (mobile) assert.ok(stats.calls<=120 && stats.triangles<=600000 && bytes<=250e6);
      const depth = -shop.caja[1]-1.35;
      await key('KeyW',(depth-.65)/2.35);
      await key('KeyA',turn);
      await key('KeyW',1.1/2.35);
      await key('KeyD',turn);
      const click = async () => {
        const button = page.locator('.interiors-act');
        if (mobile) await button.tap({timeout:2000});
        else await button.click({timeout:2000});
        await page.evaluate(() => quyca.step(.02));
      };
      await click();
      assert.equal(await page.evaluate(() => quyca.ctx.interiors.visit.basket.length),1);
      await key('KeyD',turn);
      await key('KeyW',2.3/2.35);
      await key('KeyA',turn);
      if (shop === shops[0]) {
        await page.evaluate(() => {
          const write = Storage.prototype.setItem;
          try {
            Storage.prototype.setItem = () => { throw Error('Cuota'); };
            document.querySelector('.interiors-act').click();
          } finally { Storage.prototype.setItem = write; }
        });
        assert.deepEqual(await page.evaluate(() => [quyca.modules.game.balance,quyca.ctx.inventory.items.length]),[cash,0]);
      }
      await click();
      const paid = await page.evaluate(() => quyca.modules.game.balance);
      assert.ok(paid<cash);
      await click();
      assert.equal(await page.evaluate(() => quyca.modules.game.balance),paid);
      await key('KeyA',turn);
      await key('KeyW',1.2/2.35);
      await key('KeyD',turn);
      if (shop === shops.at(-1)) await page.evaluate(() => { quyca.ctx.clock.hours = 23; });
      await key('KeyS',(depth-.3)/2.35);
      assert.ok(await page.evaluate(() => !quyca.ctx.player.busy && quyca.ctx.drive.space.dry(quyca.ctx.player)));
      assert.deepEqual(await page.evaluate(() => quyca.errors),[]);
    }
    const finalCash = await page.evaluate(() => quyca.modules.game.balance);
    assert.equal(await page.evaluate(() => quyca.ctx.inventory.items.length),3);
    await page.reload();
    await page.waitForFunction(() => window.quyca?.frames>2);
    assert.deepEqual(await page.evaluate(() => [quyca.modules.game.balance,quyca.ctx.inventory.items.length]),[finalCash,3]);
    const pad = await page.evaluate(([x,z,yaw]) => {
      const {ctx,step} = quyca;
      ctx.renderer.setAnimationLoop(null);
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x,z:z+1.6,yaw});
      const buttons = Array.from({length:16},()=>({pressed:false,value:0}));
      Object.defineProperty(navigator,'getGamepads',{value:()=>[{axes:[0,0,0,0],buttons}]});
      const tap = i => {
        buttons[i] = {pressed:true,value:1};
        step(.02);
        buttons[i] = {pressed:false,value:0};
        step(.02);
      };
      ctx.clock.hours = 23;
      tap(2);
      const closed = !ctx.player.busy;
      ctx.clock.hours = 9;
      tap(2);
      const entered = ctx.player.busy;
      tap(3);
      const used = ctx.inventory.items.length;
      buttons[6].value = 1;
      for(let k=0;k<4;k++) step(.05);
      return [closed,entered,used,ctx.player.busy,quyca.errors];
    },shops[0].puerta);
    assert.deepEqual(pad,[true,'interior',2,false,[]]);
    assert.deepEqual(errors,[]);
  } finally { await close(); }
}
