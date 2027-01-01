import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for (const mobile of [false,true]) {
  const {page,errors,close} = await open({mobile,query:'test&taal=es&net=1'});
  const boton = name => page.getByRole('button',{name});
  const pulsar = name => mobile ? boton(name).tap() : boton(name).click();
  const foto = nombre => page.screenshot({path:`dist/schermen/vuelo-${nombre}-${mobile?'movil':'pc'}.png`});
  const paso = segundos => page.evaluate(dt=>{
    const v = quyca.ctx.vuelo;
    v.paso(dt);
    return v.fase;
  },segundos);
  const reloj = () => page.evaluate(()=>{
    const v = quyca.ctx.vuelo;
    v.paso = v.update;
    v.update = ()=>{};
  });
  try {
    const saldo = await page.evaluate(()=>{
      const {ctx,modules:{game:g},step} = quyca;
      function click(nombre) {
        const b = [...document.querySelectorAll('.game-panel button')].find(e=>e.textContent.startsWith(nombre));
        if (!b) throw Error(nombre+': '+document.body.innerText);
        b.click();
      }
      g.action(); click('Taxi');
      for (const dt of [25,95]) {
        const {x,z} = g.target();
        ctx.bus.emit('teleport',{x,z,yaw:0}); step(dt); g.action();
      }
      click('Hablar');
      const slider = document.querySelector('.game-panel input');
      slider.value = 0; slider.dispatchEvent(new Event('input'));
      click('Comparar'); click('Guardar'); click('Cartagena');
      if (g.state.story!==3 || document.body.innerText.includes('Abordar')) throw Error('CTG');
      click('Bogotá');
      window.isla = [ctx.player.x,ctx.player.z,ctx.draw,ctx.camera];
      const preparar = g.plaza.preparar;
      window.carga = Promise.withResolvers();
      g.plaza.preparar = ()=>carga.promise.then(preparar);
      window.original = preparar;
      return g.state.cash;
    });
    await foto('tiquete');
    await page.evaluate(()=>{
      window.escribir=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw Error('cuota');};
    });
    await pulsar(/Abordar/);
    assert.ok(await page.evaluate(()=>!quyca.ctx.vuelo && !quyca.modules.game.state.vuelo));
    await page.evaluate(()=>{Storage.prototype.setItem=escribir;});
    await pulsar(/Reintentar/);
    await reloj();
    assert.equal(await paso(2),'despegue');
    await paso(3); await foto('despegue');
    assert.equal(await paso(3),'nubes');
    assert.equal(await paso(4),'espera');
    for (let i=0;i<2;i++) assert.equal(await paso(6),'espera');
    await paso(1.5); await foto('espera');
    assert.ok(await page.evaluate(async()=>{
      const {ctx} = quyca;
      await ctx.openNet();
      const [a,b,c] = ['header','canvas','footer'].map(s=>document.querySelector('.vuelo '+s).getBoundingClientRect());
      return !ctx.netOpen && !ctx.net.enSala() && a.bottom<=b.top && b.bottom<=c.top &&
        b.width>=300 && b.height>=320 && c.bottom<=innerHeight && c.left>=0 && c.right<=innerWidth;
    }));
    await page.evaluate(()=>carga.reject(Error('sin conexión')));
    await boton(/Reintentar/).waitFor(); await foto('error');
    await page.evaluate(()=>{quyca.modules.game.plaza.preparar=original;});
    await pulsar(/Reintentar/);
    await page.waitForFunction(()=>quyca.ctx.vuelo.listo);
    assert.equal(await paso(4),'aterrizaje');
    await paso(4); await foto('aterrizaje');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize,backingStorageSize} = await cdp.send('Runtime.getHeapUsage');
    const bytes = usedSize+backingStorageSize, info = await page.evaluate(()=>quyca.info);
    console.log({mobile,bytes,info});
    assert.ok(bytes<250e6 && info.calls<=120 && info.triangles<=600000);
    await page.evaluate(()=>{
      window.escribir=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw Error('cuota');};
    });
    await paso(2);
    assert.equal(await page.evaluate(()=>quyca.modules.game.state.vuelo),'asiento');
    await page.evaluate(()=>{Storage.prototype.setItem=escribir;});
    await pulsar(/Reintentar/);
    await page.locator('.plaza-volver').waitFor();
    await foto('llegada');
    await page.emulateMedia({reducedMotion:'reduce'});
    await pulsar(/Ir al pie de Monserrate/);
    await pulsar(/Teleférico/);
    const postal=()=>page.evaluate(()=>{
      const contar=s=>[s.vuelo,s.found.filter(f=>f.id==='postal:monserrate').length];
      return [contar(quyca.modules.game.state),contar(JSON.parse(localStorage['quyca.test.game']))];
    });
    const aviso=page.locator('.cerro [role=status]');
    await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('cuota');};});
    await pulsar(/^Postal$/);
    assert.match(await aviso.innerText(),/No se pudo guardar/);
    assert.deepEqual(await postal(),[['bogota',0],['bogota',0]]);
    await page.evaluate(()=>{Storage.prototype.setItem=escribir;});
    await pulsar(/^Postal$/);
    assert.match(await aviso.innerText(),/álbum/);
    await pulsar(/^Postal$/);
    assert.deepEqual(await postal(),[['bogota',1],['bogota',1]]);
    await pulsar(/← Plaza de Bolívar/);
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.plaza-cerro')));
    await pulsar(/Volver.*San Andrés/);
    assert.deepEqual(await page.evaluate(()=>{
      const {ctx,modules:{game:g}} = quyca;
      return [g.balance,g.state.story,JSON.parse(localStorage['quyca.test.game']).vuelo,
        isla.every((v,i)=>v===[ctx.player.x,ctx.player.z,ctx.draw,ctx.camera][i]),!!ctx.player.busy,!!ctx.vuelo];
    }),[saldo,4,'bogota',true,false,false]);
    await page.evaluate(()=>{
      window.carga=Promise.withResolvers();
      quyca.modules.game.plaza.preparar=()=>carga.promise.then(original);
      quyca.modules.game.story();
    });
    await pulsar(/Abordar/);
    assert.deepEqual(await page.evaluate(()=>{
      const {ctx,step} = quyca;
      const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
      const tecla=i=>{pad.buttons[i]={pressed:true,value:1}; step(.05);};
      tecla(2);
      const fase=ctx.vuelo.fase, lienzo=document.querySelector('.vuelo canvas');
      const antes=lienzo.toDataURL();
      step(2);
      const quieto=antes===lienzo.toDataURL();
      step(5);
      Storage.prototype.setItem=()=>{throw Error('cuota');};
      tecla(3);
      return [fase,quieto,ctx.vuelo?.fase,quyca.modules.game.state.vuelo,JSON.parse(localStorage['quyca.test.game']).vuelo];
    }),['despegue',true,'nubes','asiento','asiento']);
    await page.evaluate(async()=>{carga.resolve(); await original(); Storage.prototype.setItem=escribir;});
    assert.match(await page.locator('.vuelo output').innerText(),/cancelación/);
    await pulsar(/Reintentar/);
    assert.ok(await page.evaluate(()=>!quyca.ctx.plaza && !quyca.ctx.vuelo && document.activeElement.matches('.game-menu')));
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage['quyca.test.game']).vuelo),'bogota');
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    await page.reload();
    await page.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});
    assert.deepEqual(await postal(),[['bogota',1],['bogota',1]]);
    // Reloj real, cancelación por sala pendiente y recuperación de una partida en vuelo.
    await page.evaluate(()=>{
      quyca.ctx.bus.emit('teleport',{x:1409,z:-5097,yaw:0});
      quyca.modules.game.story();
    });
    await pulsar(/Abordar/);
    await page.evaluate(()=>{quyca.ctx.net.enSala=()=>true;});
    await page.waitForFunction(()=>!quyca.ctx.vuelo);
    await page.evaluate(()=>{quyca.ctx.net.enSala=()=>false; quyca.modules.game.story();});
    await pulsar(/Abordar/);
    await pulsar(/Saltar/);
    // Volver al punto inicial de la Circunvalar para arrancar allí el piloto.
    await page.evaluate(()=>history.replaceState(null,'','?test&taal=es&net=1'));
    await page.reload();
    await page.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});
    await page.locator('.game-menu').click();
    await pulsar(/La cinta de equipaje/);
    assert.ok(await page.evaluate(()=>{
      const {world,drive,player}=quyca.ctx;
      const [x,z]=world.roads.find(r=>r.name?.includes('Circunvalar')).line[40];
      window.inicio=[player.x,player.z];
      return drive.auto.start({x,z}) && drive.auto.active;
    }));
    await pulsar(/Reanudar vuelo/);
    await page.keyboard.press('p');
    await page.keyboard.down('w');
    await page.waitForFunction(()=>quyca.ctx.vuelo?.listo);
    await page.waitForFunction(()=>!!quyca.ctx.plaza,null,{timeout:90000});
    assert.equal(await page.evaluate(()=>quyca.modules.game.state.vuelo),'bogota');
    assert.deepEqual(await page.evaluate(()=>{
      const {ctx,step}=quyca;
      const pausa=ctx.player.x===inicio[0] && ctx.player.z===inicio[1];
      ctx.plaza.salir();
      let quieto=true;
      for (let i=0;i<40;i++) {
        step(.05);
        quieto &&= ctx.player.x===inicio[0] && ctx.player.z===inicio[1] && ctx.player.speed===0 && !ctx.input.throttle;
      }
      return [pausa,ctx.drive.auto.active,quieto,ctx.player.mode];
    }),[true,false,true,'voertuig']);
    await page.keyboard.up('w');
    await page.keyboard.down('w');
    await page.waitForFunction(()=>quyca.ctx.input.throttle>0 && quyca.ctx.player.speed>0);
    await page.keyboard.up('w');
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
  } finally { await close(); }
}
