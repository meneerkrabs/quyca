import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile,query:'test&taal=es&net=1'});
  try {
    const cdp=await page.context().newCDPSession(page);
    const boton=name=>page.getByRole('button',{name,exact:true});
    const destinos=()=>mobile?boton('Destinos · F').tap():page.keyboard.press('f');
    const foto=async nombre=>{
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      await page.screenshot({path:`dist/schermen/parque-${nombre}-${mobile?'movil':'pc'}.png`});
    };
    const abrir=async()=>{
      await page.locator('.game-menu').click();
      await boton('Parque Jaime Duque').click();
      await page.locator('.parque').waitFor();
    };
    const isla=()=>page.evaluate(()=>{
      const {player:{x,z,mode},clock:{hours,rate,day}}=quyca.ctx;
      return {x,z,mode,hours,rate,day};
    });
    await abrir();
    const antes=await isla();
    await foto('mapa');
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage');
    const bytes=usedSize+backingStorageSize, info=await page.evaluate(()=>quyca.info);
    console.log({mobile,bytes,info});
    assert.ok(info.calls>2 && info.calls<=120 && info.triangles<=600000 && bytes<=250e6);
    assert.ok(await page.evaluate(()=>{
      const [a,b,c]=['header','nav','output'].map(s=>document.querySelector('.parque '+s).getBoundingClientRect());
      return a.bottom<=b.top && b.bottom<=c.top && c.bottom<innerHeight*.32 && b.left>=0 && b.right<=innerWidth;
    }));
    for(const [nombre,id] of [['Taj Mahal','taj'],['Castillo Medieval','castillo'],['Monorriel · maqueta','riel'],['Gran Mapa de Colombia','mapa']]) {
      await boton('Recorrer').click();await boton(nombre).click();
      if(id!=='mapa') await foto(id);
      assert.ok(await page.evaluate(()=>{
        const {plaza,input}=quyca.ctx;
        const z=plaza.p.z;
        input.throttle=1;
        for(let i=0;i<4;i++) plaza.update(.05);
        input.throttle=0;
        return plaza.p.z<z-.7;
      }),nombre);
    }
    if(mobile) {
      const {x,y}=await page.locator('.drive-gas').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+16,y:y+22}]});
    } else await page.keyboard.down('w');
    await page.waitForFunction(()=>quyca.ctx.plaza.p.z<.55);
    if(mobile) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    else await page.keyboard.up('w');
    await destinos();
    await page.locator('.parque dialog').waitFor();
    await foto('destinos');
    const cable=boton('Bogotá · TransMiCable'), plaza=boton('Bogotá · Plaza de Bolívar');
    assert.ok(await cable.isDisabled());
    await plaza.evaluate(async b=>{
      const primero=b.onclick();b.onclick();
      document.querySelector('.parque dialog>button').click();await primero;
    });
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.parque nav button:first-child')));
    await boton('Destinos · F').click();
    await plaza.evaluate(b=>Promise.all([b.onclick(),b.onclick()]));
    assert.equal(await page.locator('.plaza-hud').count(),1);
    assert.deepEqual(await isla(),antes);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));
    await abrir();
    const pie=await isla();
    await destinos();
    // Retener la descarga real del módulo durante dos intentos. El primero se
    // cancela y el segundo vence sin esperar treinta segundos en el runner.
    const retenida=Promise.withResolvers();
    await page.route('**/*.js',route=>retenida.resolve(route),{times:1});
    await cable.click();
    await page.getByText('Cargando…',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    assert.ok(await boton('Destinos · F').evaluate(b=>b===document.activeElement));
    await destinos();
    await cable.evaluate(async b=>{
      const original=window.setTimeout;
      let vencer,pendiente;
      try {
        window.setTimeout=(fn,ms,...args)=>{
          if(ms===30000) vencer=fn;
          return original(fn,ms,...args);
        };
        pendiente=b.onclick();
      } finally {window.setTimeout=original;}
      vencer();await pendiente;
    });
    assert.match(await page.locator('.parque dialog p').innerText(),/No se pudo/);
    assert.ok(await cable.evaluate(b=>document.activeElement===b));
    await foto('plazo');
    await plaza.click();await page.locator('.plaza-hud').waitFor();
    const ruta=await retenida.promise;
    await ruta.continue();
    assert.ok(await page.evaluate(async url=>{
      const modulo=await import(url);
      await new Promise(r=>requestAnimationFrame(()=>r()));
      return typeof modulo.abrir==='function' && !quyca.ctx.cable && quyca.ctx.player.busy==='plaza' && document.activeElement.matches('.plaza-volver');
    },ruta.request().url()));
    assert.deepEqual(await isla(),pie);
    await page.keyboard.press('Escape');
    await abrir();await destinos();
    const reintento=await isla();
    // Fallo real al montar el diálogo de destino, después de soltar la escena.
    await cable.evaluate(async b=>{
      const mostrar=HTMLDialogElement.prototype.showModal;
      HTMLDialogElement.prototype.showModal=function(){
        if(this.matches('.cable')) throw Error('Prueba de recuperación');
        return mostrar.call(this);
      };
      try {await b.onclick();} finally {HTMLDialogElement.prototype.showModal=mostrar;}
    });
    assert.match(await page.locator('.parque dialog p').innerText(),/No se pudo/);
    assert.ok(await cable.evaluate(b=>document.activeElement===b));
    assert.deepEqual(await isla(),reintento);
    await cable.click();await page.locator('dialog.cable').waitFor();
    assert.deepEqual(await isla(),reintento);
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>!quyca.ctx.plaza && !quyca.ctx.cable && !quyca.ctx.player.busy && document.activeElement.matches('.game-menu')));
    assert.deepEqual([...errors,...await page.evaluate(()=>quyca.errors)],[]);
  } finally {await close();}
}
