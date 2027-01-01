import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen', { recursive:true });
for (const mobile of [false,true]) {
  const { page, errors, close } = await open({ mobile, query:'test&taal=es&net=1' });
  const foto = async nombre => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.screenshot({path:`dist/schermen/plaza-${nombre}-${mobile?'movil':'pc'}.png`});
  };
  try {
    const cdp = await page.context().newCDPSession(page);
    const menu = page.locator('.game-menu');
    const entrada = page.getByRole('button',{name:'Bogotá · Plaza de Bolívar'});
    const entrar = async () => {
      await menu.click();
      await entrada.click();
      await page.locator('.plaza-volver').waitFor();
    };
    // Cancelar antes del primer await del import, sin depender de la velocidad de red.
    await menu.click();
    await entrada.evaluate(async b => {
      const cargando = b.onclick();
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));
      await cargando;
    });
    assert.equal(await page.evaluate(()=>!!quyca.ctx.plaza),false);
    assert.ok(await page.evaluate(()=>{
      const {world,drive}=quyca.ctx;
      const [x,z]=world.roads.find(r=>r.name?.includes('Circunvalar')).line[40];
      return drive.auto.start({x,z}) && drive.auto.active;
    }));
    await entrar();
    assert.equal(await page.evaluate(()=>quyca.ctx.drive.auto.active),false);
    assert.equal(await page.evaluate(async () => {
      await quyca.ctx.openNet();
      return !quyca.ctx.netOpen && !quyca.ctx.net.enSala() && document.activeElement.matches('.plaza-volver');
    }),true);
    const isla = () => page.evaluate(() => {
      const {x,z,mode,vehicle} = quyca.ctx.player;
      return {x,z,mode,vehicle};
    });
    const antes = await isla();
    await foto('entrada');
    const info = await page.evaluate(() => quyca.info);
    assert.ok(info.calls > 2 && info.calls <= 120 && info.triangles < 600000,JSON.stringify(info));
    console.log({mobile,info});
    if (mobile) {
      const gas = page.locator('.drive-gas');
      await gas.scrollIntoViewIfNeeded();
      const {x,y} = await gas.boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+18,y:y+28}]});
    } else await page.keyboard.down('w');
    await page.waitForFunction(() => quyca.ctx.plaza.p.x > -14.5);
    if (mobile) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    else await page.keyboard.up('w');
    const subida = await page.evaluate(() => {
      const {plaza,input} = quyca.ctx;
      const y = plaza.camera.position.y;
      input.throttle = 1;
      for (let i=0; i<70 && plaza.p.x < -10; i++) plaza.update(.05);
      input.throttle = 0;
      return plaza.camera.position.y-y;
    });
    assert.ok(subida>.12);
    assert.match(await page.locator('.plaza-voz').innerText(),/mpanada/);
    await page.evaluate(() => {
      const {plaza,input} = quyca.ctx;
      input.lookX = -1.28;
      input.lookY = .16;
      plaza.update(0);
      input.lookX = input.lookY = 0;
    });
    await foto('venta');
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize,backingStorageSize} = await cdp.send('Runtime.getHeapUsage');
    const bytes = usedSize+backingStorageSize;
    const venta = await page.evaluate(()=>quyca.info);
    console.log({mobile,venta,bytes});
    if (mobile) {
      assert.ok(venta.calls<=120 && venta.triangles<=600000 && bytes<=250e6);
      assert.ok(await page.evaluate(()=>{
        const [titulo,boton,voz,pad] = ['.plaza-hud header','.plaza-volver','.plaza-voz','.drive-pad']
          .map(s=>document.querySelector(s).getBoundingClientRect());
        return titulo.left>=10 && titulo.top>=10 && titulo.right<boton.left && boton.right<=innerWidth-10 &&
          voz.top>titulo.bottom && voz.bottom<pad.top && voz.left>0 && voz.right<innerWidth;
      }));
    }
    await page.evaluate(() => {
      const {plaza,input} = quyca.ctx;
      input.lookX = 1.28;
      input.lookY = -.16;
      plaza.update(0);
      input.lookX = input.lookY = 0;
      input.throttle = 1;
      for (let i=0;i<25;i++) plaza.update(.1);
      input.throttle = 0;
      input.lookX = -Math.PI/2;
      plaza.update(0);
      input.lookX = 0;
    });
    await foto('balcones');
    assert.deepEqual(await isla(),antes);
    if (mobile) await page.locator('.plaza-volver').tap();
    else await page.locator('.plaza-volver').click();
    await page.waitForFunction(() => !quyca.ctx.plaza && !quyca.ctx.player.busy);
    await page.evaluate(()=>{for(let i=0;i<40;i++) quyca.step(.05);});
    assert.deepEqual(await isla(),antes);
    await entrar();
    assert.equal(await page.evaluate(() => quyca.ctx.plaza.p.x),-16);
    await page.keyboard.press('Escape');
    await menu.waitFor();
    assert.ok(await menu.evaluate(b=>document.activeElement===b));
    // Con el reloj manual se compara la cámara antes de que siga al vehículo otra vez.
    const alquiler = () => page.evaluate(()=>{
      const {camera,drive,player:{x,y,z,yaw,vehicle}} = quyca.ctx;
      return {x,y,z,yaw,vehicle,origen:drive.source,aparcado:drive.parked,
        camera:[...camera.position.toArray(),...camera.quaternion.toArray(),camera.near,camera.far]};
    });
    assert.ok(await page.evaluate(()=>{
      const {ctx,step} = quyca;
      ctx.renderer.setAnimationLoop(null);
      const {x,z,yaw} = ctx.player;
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      const ok = ctx.drive.start('rental',{x,z,yaw,vehicle:'auto'});
      step(.02);
      return ok;
    }));
    const inicial = await alquiler();
    assert.equal(inicial.origen,'rental');
    for (const mando of [false,true]) {
      await entrar();
      await page.evaluate(mando=>{
        if (mando) {
          const buttons=Array.from({length:17},(_,i)=>({pressed:i===3,value:Number(i===3)}));
          Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{buttons,axes:[0,0,0,0]}]});
        } else dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
        quyca.step(.05);
        if (mando) delete navigator.getGamepads;
        else dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}));
      },mando);
      assert.equal(await page.evaluate(()=>!!quyca.ctx.plaza),false);
      assert.deepEqual(await alquiler(),inicial);
    }
    assert.deepEqual([...errors,...await page.evaluate(() => quyca.errors)],[]);
  } finally { await close(); }
}
