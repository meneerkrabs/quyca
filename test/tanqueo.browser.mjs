import datos from '../data/estaciones.json' with {type:'json'};
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
const servidor=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  const context=await browser.newContext({hasTouch:true});
  const page=await context.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(servidor.url+'?test&nivel=laag');
  await page.waitForFunction(()=>window.quyca?.frames>4,null,{timeout:90000});
  assert.equal(await page.locator('#tanque').count(),1);
  await page.evaluate(()=>{
    const {ctx,modules}=quyca;
    const l=ctx.tanqueo.cerca();
    modules.game.state.tanques.golfkar=1;
    Object.assign(ctx.player,{x:l.x,z:l.z,vehicle:'golfkar',mode:'voertuig',speed:0});
  });
  await page.locator('#tanque button').last().tap();
  await page.locator('#islero [data-valor="5000"]').evaluate(b=>{b.click();b.click();});
  await page.waitForFunction(()=>!document.querySelector('#islero').open);
  const s=await page.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')));
  assert.equal(s.cash,80000);
  assert.ok(s.tanques.golfkar>1);
  assert.equal(s.ledger.filter(k=>k.startsWith('tanque:')).length,1);
  await page.keyboard.press('g');
  await page.locator('#islero [data-valor="50000"]').click({timeout:4000});
  await page.waitForTimeout(230);
  await page.reload();
  await page.waitForFunction(()=>window.quyca?.frames>4);
  const leer=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')));
  const tras=await leer();
  assert.equal(tras.cash,s.cash);
  assert.ok(Math.abs(tras.tanques.golfkar-s.tanques.golfkar)<.01);
  const llegar=()=>page.evaluate(()=>{
    const {ctx}=quyca, l=ctx.tanqueo.cerca();
    Object.assign(ctx.player,{x:l.x,z:l.z,vehicle:'golfkar',mode:'voertuig',speed:0});
    ctx.tanqueo.actualizar(1);
  });
  await llegar();
  await page.locator('#tanque button').last().tap();
  const otra=await page.context().newPage();
  await otra.goto(servidor.url+'?test&inicio=1');
  await otra.evaluate(()=>{
    const k='quyca.test.game', s=JSON.parse(localStorage.getItem(k));
    s.cash=70000; localStorage.setItem(k,JSON.stringify(s));
  });
  await page.waitForSelector('[data-partida-antigua]');
  await otra.close();
  await page.locator('#islero [data-valor="5000"]').click();
  await page.waitForFunction(()=>!document.querySelector('#islero').open);
  const final=await leer();
  assert.equal(final.cash,70000);
  assert.equal(final.tanques.golfkar,tras.tanques.golfkar);
  assert.equal(final.ledger.length,tras.ledger.length);
  await page.reload();
  await page.waitForFunction(()=>window.quyca?.frames>4);
  await page.evaluate(async()=>{
    const {modules,ctx}=quyca;
    const botones=Array.from({length:17},()=>({value:0,pressed:false}));
    navigator.getGamepads=()=>[{axes:[0,0,0,0],buttons:botones}];
    const cuadro=()=>new Promise(requestAnimationFrame);
    window.pulsar=async i=>{
      botones[i].value=1; botones[i].pressed=true; await cuadro();
      botones[i].value=0; botones[i].pressed=false; await cuadro();
    };
    const s=modules.game.state;
    s.cash=0; s.tanques.golfkar=0;
    Object.assign(ctx.player,{vehicle:'golfkar',mode:'voertuig',speed:0});
    ctx.tanqueo.actualizar(1);
    await cuadro(); await pulsar(13);
  });
  await page.waitForSelector('#islero[open]',{timeout:4000});
  await page.evaluate(async()=>{await pulsar(12);await pulsar(0);});
  await page.waitForFunction(()=>!document.querySelector('#islero').open,null,{timeout:4000});
  const ayuda=await leer();
  assert.equal(ayuda.tanques.golfkar,.25);
  assert.equal(ayuda.cash,0);
  // Las cuatro bahías locales tienen otra proyección y otro suelo en la playa.
  for (const fila of datos.isla) {
    const resultado=await page.evaluate(async ([id,,,,x,z,dx,dz,,a,b])=>{
      const {ctx}=quyca,{player:p,drive:{space}}=ctx;
      Object.assign(p,{x:a,z:b,y:space.ground(a,b)+.13,yaw:Math.atan2(-dx,-dz),
        vehicle:'golfkar',mode:'voertuig',speed:0});
      const via=p.y;
      // Un perro o un taxi pueden cruzarse: esperar en el sitio. Lo que no se mueve sí es un fallo.
      const mover=async(u,v)=>{
        const inicio={x:p.x,y:p.y,z:p.z};
        for (let i=0;i<60;i++) {
          const choque=space.move(p,u,v);
          if (!choque) return true;
          Object.assign(p,inicio,{speed:0});
          if (!String(choque.id).startsWith('life:')) return false;
          await new Promise(r=>setTimeout(r,250));
        }
        return false;
      };
      if (!await mover(x-a,z-b)) return 'entrada';
      await new Promise(r=>setTimeout(r,2050));
      await new Promise(requestAnimationFrame);
      if (ctx.tanqueo.cerca().id!==id || Math.hypot(p.x-x,p.z-z)>.25) return 'parada';
      if (!(Math.abs(p.y-via)<.35 && Math.abs(p.y-space.ground(p.x,p.z))<.16)) return 'cota';
      const c=ctx.camera.position;
      if (!(c.y>space.ground(c.x,c.z))) return 'cámara';
      if (!document.querySelector('#tanque button:last-child').checkVisibility()) return 'botón';
      const gl=ctx.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const rgba=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      let claros=0;
      for (let i=0;i<rgba.length;i+=4) if (Math.max(rgba[i],rgba[i+1],rgba[i+2])>24) claros++;
      if (claros<w*h*.1) return 'negro';
      if (!await mover(a-p.x,b-p.z)) return 'salida';
      await new Promise(requestAnimationFrame);
      return Math.hypot(p.x-a,p.z-b)<.25 && Math.abs(p.y-via)<.2 ? 'ok' : 'regreso';
    },fila);
    assert.equal(resultado,'ok',fila[0]+': '+resultado);
  }

} finally { await browser.close(); servidor.close(); }