import assert from 'node:assert/strict';
import { dorm } from '../src/interiors/stay.js';
import { open } from './browser.mjs';
const runs=[];
try {
  for(const mobile of [false,true,false]) {
    const run=await open({mobile,query:'test&net=1&publico=1&taal=es'}); runs.push(run);
    const {page}=run;
    const foto=async tipo=>{if(process.env.FOTOS && runs.length<3) await page.screenshot({path:`${process.env.FOTOS}/${tipo}-${mobile?'390':'1280'}.png`})};
    assert.equal(await page.evaluate(()=>quyca.ctx.net.publico),undefined);
    assert.equal(await page.evaluate(()=>!!quyca.modules.net),false,'sin transporte antes del aviso');
    await foto('aviso');
    await page.evaluate(i=>{
      const {ctx}=quyca;
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      const {x,y,z,yaw}=ctx.player;
      const avance=i===2?19:14, lado=i===1?.85:i===2?.2:0;
      // Una misión ya iniciada al mediodía no debe saltar a la hora de la plaza.
      ctx.clock.hours=12;ctx.enMision=()=>true;
      ctx.bus.emit('teleport',{x:x-avance*Math.sin(yaw)+lado*Math.cos(yaw),y,
        z:z-avance*Math.cos(yaw)-lado*Math.sin(yaw),yaw});
    },runs.length-1);
    if(mobile) {
      await page.evaluate(()=>{
        window.mando={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
        navigator.getGamepads=()=>[mando];mando.buttons[0].pressed=true;
      });
      await page.waitForFunction(()=>quyca.ctx.net.publico);
      await page.evaluate(()=>mando.buttons[0].pressed=false);
    } else await page.locator('.net-publico').click();
  }
  await Promise.all(runs.map(({page})=>page.waitForFunction(()=>quyca.ctx.visitantes.size===2,null,{timeout:60000})));
  for(const [i,{page}] of runs.entries()) {
    assert.ok(await page.evaluate(()=>Math.abs(quyca.ctx.clock.hours-12)<1));
    assert.ok(await page.evaluate(()=>{
      const stats=document.querySelector('.game-stats').getBoundingClientRect();
      const cuenta=document.querySelector('#hud small.net-cifra')?.getBoundingClientRect();
      return cuenta && (cuenta.top>=stats.bottom || cuenta.bottom<=stats.top);
    }),'el contador no tapa el saldo');
    if(i<2) assert.ok(await page.evaluate(()=>{
      const {scene,camera}=quyca.ctx;
      const etiquetas=scene.children.filter(s=>s.isSprite && s.userData.tint && s.visible).map(s=>{
        const v=s.position.clone().applyMatrix4(camera.matrixWorldInverse);
        const w=s.scale.x*camera.projectionMatrix.elements[0]/(-2*v.z);
        const h=s.scale.y*camera.projectionMatrix.elements[5]/(-2*v.z);
        const {x,y}=v.applyMatrix4(camera.projectionMatrix);return {x,y,w,h};
      });
      const [a,b]=etiquetas;
      return etiquetas.length===2 && etiquetas.every(e=>Math.abs(e.x)+e.w<=1) &&
        (Math.abs(a.y-b.y)>a.h+b.h || Math.abs(a.x-b.x)>a.w+b.w);
    }),'etiquetas completas y sin solaparse');
    if(process.env.FOTOS && i<2) await page.screenshot({path:`${process.env.FOTOS}/grupo-${i?'390':'1280'}.png`});
    if(i<2) {
      await page.locator('.game-net').click();
      await page.locator('.net-solo').waitFor();
      if(process.env.FOTOS) await page.screenshot({path:`${process.env.FOTOS}/menu-${i?'390':'1280'}.png`});
      await page.locator('.game-net').click();
    }
    assert.deepEqual(await page.evaluate(()=>[quyca.ctx.peers.size,quyca.ctx.net.host,...quyca.errors]),[0,true]);
  }
  const [a,b,c]=runs.map(r=>r.page);
  assert.match(await c.evaluate(([x,z,yaw])=>{
    const {ctx}=quyca;
    const anterior={...ctx.player};
    Object.assign(ctx.player,{x:x+Math.sin(yaw),z:z+Math.cos(yaw),yaw});
    const texto=ctx.interiors.label();ctx.interiors.enter();
    Object.assign(ctx.player,anterior);
    return ctx.interiors.visit?'':texto;
  },dorm.puerta),/privado/);
  for(const page of [a,b]) {
    await page.locator('.game-net').click();
    await page.getByText('Privado con enlace',{exact:true}).click();
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(()=>quyca.ctx.net.id!=='ik' && !quyca.ctx.net.publico);
    assert.match(new URL(page.url()).hash,/^#wereld=/);
    if(page===b) {
      const hash=new URL(page.url()).hash;
      await a.goto(a.url().split('#')[0]+hash);
      await a.reload();await a.waitForFunction(()=>window.quyca?.ctx.net.id && quyca.ctx.net.id!=='ik');
      assert.equal(await a.evaluate(()=>quyca.ctx.net.publico),undefined);
      await a.locator('.game-net').click();await a.locator('.net-solo').click();
    }
    await page.locator('.net-solo').click();
    assert.equal(new URL(page.url()).hash,'');
    if(page===a) await b.waitForFunction(()=>quyca.ctx.visitantes.size===1);
  }
  await a.reload(); await a.waitForFunction(()=>window.quyca?.frames>3);
  assert.equal(await a.evaluate(()=>quyca.modules.net.session),undefined);
} finally {await Promise.all(runs.map(r=>r.close()))}
