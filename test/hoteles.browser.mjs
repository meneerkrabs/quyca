import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { hotels } from '../src/interiors/stay.js';

await mkdir('dist/schermen',{recursive:true});
for (const mobile of [false,true]) {
  const {page,close,errors} = await open({mobile});
  try {
    const setup = () => page.evaluate(() => {
      const {ctx} = quyca;
      ctx.renderer.setAnimationLoop(null);
      ctx.setLang('es');
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.clock.rate = 0;
    });
    await setup();
    await page.evaluate(() => {quyca.modules.game.state.cash=200000;});
    const key = (code,n=1) => page.evaluate(([code,n]) => {
      dispatchEvent(new KeyboardEvent('keydown',{code}));
      for(let i=0;i<n;i++) quyca.step(.05);
      dispatchEvent(new KeyboardEvent('keyup',{code}));
      quyca.step(.01);
    },[code,n]);
    const state = () => page.evaluate(() => quyca.modules.game.state);
    const act = page.locator('.interiors-act');
    for (const h of hotels) {
      const shot = async name => {
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => {
          const {ctx,step} = quyca;
          step(.02); ctx.bus.emit('notify',{text:''}); ctx.draw(); done();
        })));
        await page.screenshot({path:`dist/schermen/${h.tipo}-${mobile?'movil':'pc'}-${name}.png`});
        console.log(h.tipo,name,await page.evaluate(() => [quyca.info,quyca.ctx.renderer.info.memory]));
      };
      const near = await page.evaluate(([x,z,yaw]) => {
        const {ctx,step} = quyca;
        ctx.bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
        for(let i=0;i<10;i++) step(.05);
        return [ctx.interiors.near()?.id,ctx.player,quyca.errors];
      },h.puerta);
      assert.equal(near[0],h.id,JSON.stringify(near));
      await shot('calle');
      await key('KeyF');
      await page.waitForFunction(()=>quyca.ctx.interiors.visit?.crowd,null,{timeout:5000});
      await shot('recepcion');
      await key('KeyW',14);
      const before = (await state()).cash;
      assert.match(await act.textContent(),/Registrar/);
      await page.evaluate(() => {
        const write = Storage.prototype.setItem;
        try {
          Storage.prototype.setItem = () => {throw Error('Cuota');};
          document.querySelector('.interiors-act').click();
        } finally {Storage.prototype.setItem=write;}
      });
      assert.equal((await state()).cash,before);
      await act.dblclick();
      await key('KeyW',1);
      assert.equal((await state()).cash,before-h.price);
      assert.equal((await state()).stay.hotel,h.id);
      if (!await page.evaluate(()=>quyca.ctx.interiors.visit.privateRoom)) await key('KeyF');
      await shot('cuarto');
      await key('KeyW',14);
      assert.match(await act.textContent(),/Dormir/);
      if (mobile) await act.tap(); else await key('KeyF');
      const saved = await page.evaluate(()=>JSON.parse(localStorage['quyca.test.game']));
      assert.equal(saved.returnTo,h.id);
      assert.equal(saved.energy,100);
      assert.equal(saved.hours,7);
      assert.equal(saved.day,saved.stay.until);
      await page.reload();
      await page.waitForFunction(()=>window.quyca?.frames>2);
      await setup();
      assert.equal((await state()).cash,before-h.price);
      await page.evaluate(()=>quyca.modules.game.menu());
      await page.getByText('Volver · '+h.nombre,{exact:true}).click();
      assert.ok(await page.evaluate(()=>quyca.ctx.interiors.visit.privateRoom));
      await key('KeyS',5);
      await key('KeyW',14);
      await key('KeyE');
      assert.equal((await state()).stay,null);
      await key('KeyS',21);
      assert.ok(await page.evaluate(()=>!quyca.ctx.player.busy && quyca.ctx.drive.space.dry(quyca.ctx.player)));
      assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    }
    assert.deepEqual(errors,[]);
  } finally {await close();}
}
