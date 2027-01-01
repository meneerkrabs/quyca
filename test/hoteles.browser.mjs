import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { hotels } from '../src/interiors/stay.js';

await mkdir('dist/schermen',{recursive:true});
for (const mobile of [false,true]) {
  const {page,close,errors} = await open({mobile});
  try {
    const cdp = await page.context().newCDPSession(page);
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
        await cdp.send('HeapProfiler.collectGarbage');
        const {usedSize,backingStorageSize} = await cdp.send('Runtime.getHeapUsage');
        const bytes = usedSize+backingStorageSize;
        const stats = await page.evaluate(() => quyca.info);
        console.log(h.tipo,name,mobile,stats,bytes);
        if (mobile) assert.ok(stats.calls<=120 && stats.triangles<=600000 && bytes<=250e6);
      };
      const near = await page.evaluate(([x,z,yaw]) => {
        const {ctx,step} = quyca;
        ctx.bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
        for(let i=0;i<10;i++) step(.05);
        return [ctx.interiors.near()?.id,ctx.player,quyca.errors];
      },h.puerta);
      assert.equal(near[0],h.id,JSON.stringify(near));
      await shot('calle');
      const memoria = await page.evaluate(async () => {
        const {ctx,modules}=quyca;
        const memoria=()=>({...ctx.renderer.info.memory});
        const antes=memoria();
        for (let i=0;i<10;i++) {
          ctx.interiors.enter();
          if (!ctx.interiors.visit || ctx.interiors.visit.crowd) throw Error('Se esperaba una carga pendiente');
          ctx.draw();
          ctx.input.brake=1;
          for (let j=0;j<4;j++) modules.interiors.update(.05);
          ctx.input.brake=0;
          modules.interiors.update(.01);
          if (ctx.interiors.visit) throw Error('No salió a la calle');
        }
        await new Promise(requestAnimationFrame);
        return [antes,memoria()];
      });
      console.log(h.tipo,'salidas rápidas',memoria);
      assert.deepEqual(memoria[1],memoria[0]);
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
      await page.evaluate(()=>{
        const {ctx,step}=quyca;
        ctx.peers.set('otro',{...ctx.player}); step(.01);
      });
      assert.match(await act.textContent(),/Descansar y proponer pasar la noche/);
      await page.evaluate(()=>{quyca.ctx.peers.delete('otro');quyca.step(.01);});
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
      if (h===hotels[0]) {
        const counts = await page.evaluate(async () => {
          const {ctx,step} = quyca, counts = [];
          for (let i=0;i<20;i++) {
            const tap = (code,n) => {
              dispatchEvent(new KeyboardEvent('keydown',{code}));
              while(n--) step(.05);
              dispatchEvent(new KeyboardEvent('keyup',{code}));
              step(.01);
            };
            tap('KeyS',4);
            while(!ctx.interiors.visit.crowd) await new Promise(requestAnimationFrame);
            step(.02); ctx.draw();
            tap('KeyW',14); tap('KeyF',1);
            if (!ctx.interiors.visit.privateRoom) throw Error('Falta la habitación');
            ctx.draw(); counts.push({...ctx.renderer.info.memory});
          }
          return counts;
        });
        console.log('GPU ×20',counts[0],counts.at(-1));
        assert.deepEqual(counts[0],counts.at(-1));
      }
      await key('KeyS',5);
      await key('KeyW',14);
      assert.match(await page.locator('.interiors-back').textContent(),/Entregar la llave/);
      if (h===hotels.at(-1)) {
        await page.evaluate(()=>{quyca.ctx.clock.hours=10+59/60;quyca.step(.01);});
        assert.ok((await state()).stay);
        if (mobile) await page.evaluate(()=>{quyca.ctx.clock.hours=11;quyca.step(.01);quyca.ctx.clock.hours=9;quyca.step(.01);});
        else await page.evaluate(()=>{
          Storage.prototype.setItem = () => {throw Error('Cuota');};
          quyca.ctx.clock.hours=11; quyca.step(.01);
          quyca.ctx.clock.hours=9; quyca.step(.01);
        });
        assert.equal((await state()).stay,null,'No se reactiva la llave al atrasar el reloj');
        await page.reload();
        await page.waitForFunction(()=>window.quyca?.frames>2);
        await setup();
        assert.equal((await state()).stay,null,'La partida anterior no restaura la llave');
        await page.evaluate(()=>quyca.modules.game.menu());
        await page.getByText('Volver · '+h.nombre,{exact:true}).click();
        assert.equal(await page.evaluate(()=>quyca.ctx.interiors.visit.privateRoom),false);
      } else await key('KeyE');
      assert.equal((await state()).stay,null);
      await key('KeyS',21);
      assert.ok(await page.evaluate(()=>!quyca.ctx.player.busy && quyca.ctx.drive.space.dry(quyca.ctx.player)));
      if (h===hotels.at(-1)) {
        await page.evaluate(()=>quyca.modules.game.menu());
        await page.getByText('Volver · '+h.nombre,{exact:true}).click();
        assert.equal(await page.evaluate(()=>quyca.ctx.interiors.visit.privateRoom),false);
        await key('KeyS',5);
      }
      assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    }
    await page.evaluate(()=>{
      const {game} = quyca.modules;
      game.state.job = {kind:'taxi',loaded:false,sunday:false,hits:0,time:0};
      game.action();
    });
    assert.ok((await state()).job.loaded,'Recoger a Lina en la puerta sin reservar');
    assert.equal((await state()).stay,null);
    assert.deepEqual(errors,[]);
  } finally {await close();}
}
