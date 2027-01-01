import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { dorm } from '../src/interiors/stay.js';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,close,errors}=await open({mobile});
  try {
    await page.emulateMedia({reducedMotion:mobile?'reduce':'no-preference'});
    const cdp=await page.context().newCDPSession(page);
    const setup=()=>page.evaluate(()=>{
      const {ctx}=quyca;
      ctx.renderer.setAnimationLoop(null);
      ctx.setLang('es'); ctx.clock.rate=0;
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      // Pasos enteros: al restar un origen fraccionario, 34 s podían quedar en 33,99999999999999.
      window.now=Math.floor(performance.now());
      performance.now=()=>window.now;
      // El grafo y los buffers son reales, incluso en ?test.
      window.audio=[];
      window.AudioContext=class extends AudioContext {
        constructor(){super(); window.audio.push(this); this.sources=[];}
        createBufferSource(){const node=super.createBufferSource(); this.sources.push(node); return node;}
      };
    });
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage['quyca.test.game']));
    const move=(key,n)=>page.evaluate(([key,n])=>{
      const {ctx,modules}=quyca;
      ctx.input[key]=1;
      while(n--) modules.interiors.update(.05);
      ctx.input[key]=0; modules.interiors.update(.01);
    },[key,n]);
    const tick=ms=>page.evaluate(ms=>{window.now+=ms;quyca.modules.interiors.update(.01);},ms);
    const walk=()=>move('throttle',14);
    const panel=page.locator('.interiors-dorm');
    const tap=async id=>{
      const b=page.locator(`[data-dorm="${id}"]`);
      if(mobile) await b.tap(); else await b.click();
      await tick(0);
    };
    const shot=async label=>{
      const {fit,stats,signs}=await page.evaluate(label=>new Promise(resolve=>requestAnimationFrame(()=>{
        const {ctx}=quyca;
        ctx.draw();
        const boxes=[...document.querySelector('.interiors-dorm').children].map(el=>el.getBoundingClientRect());
        const fit=boxes.every((b,i)=>b.left>=0 && b.right<=innerWidth && b.bottom<=innerHeight && (!i || boxes[i-1].bottom<=b.top));
        const {camera,scene}=ctx.interiors.visit, signs=[];
        if(label!=='terraza') scene.traverse(m=>{
          if(!m.material?.map || (m.rotation.y===Math.PI)!==(label==='desayuno')) return;
          const pos=m.geometry.attributes.position;
          const corners=Array.from({length:pos.count},(_,i)=>new ctx.THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).project(camera));
          if(corners.some(p=>p.z>1 || p.z< -1)) return;
          const xs=corners.map(v=>(1+v.x)*innerWidth/2), ys=corners.map(v=>(1-v.y)*innerHeight/2);
          const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
          signs.push({left,right,top,bottom,visible:left>=0 && right<=innerWidth && top>=0 && bottom<=innerHeight &&
            boxes.every(b=>b.left>=right || b.right<=left || b.bottom<=top || b.top>=bottom)});
        });
        resolve({fit,stats:quyca.info,signs});
      })),label);
      assert.ok(fit);
      assert.equal(signs.length,label==='noche'?8:label==='desayuno'?1:0);
      assert.ok(signs.every(s=>s.visible),JSON.stringify(signs));
      await page.screenshot({path:`dist/schermen/dormitorio-${mobile?'movil':'pc'}-${label}.png`});
      await cdp.send('HeapProfiler.collectGarbage');
      const {usedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage');
      console.log(label,mobile,stats,usedSize+backingStorageSize);
      if(mobile) assert.ok(stats.calls<=120 && stats.triangles<=600000 && usedSize+backingStorageSize<=250e6);
    };
    await setup();
    assert.equal(await page.evaluate(([x,z,yaw])=>{
      const {ctx,modules}=quyca;
      modules.game.state.energy=10; ctx.clock.hours=22;
      ctx.bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
      ctx.interiors.enter();
      return ctx.interiors.visit?.shop.id;
    },dorm.puerta),dorm.id);
    await walk(); await move('action',1);
    const reservation=await saved();
    assert.equal(reservation.stay.hotel,dorm.id);
    await move('action',1); await walk();
    await move('action',1);
    await page.keyboard.press('Escape');
    assert.ok(await panel.isHidden());
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.interiors-act') && !quyca.ctx.paused));
    await move('action',1);
    await page.evaluate(()=>{
      const pads=navigator.getGamepads;
      try {
        navigator.getGamepads=()=>[{buttons:[{}, {pressed:true}]}];
        quyca.modules.interiors.update(.01);
      } finally { navigator.getGamepads=pads; }
    });
    assert.ok(await panel.isHidden());
    assert.equal((await saved()).dorm,null);
    await page.evaluate(()=>{
      const original=crypto.getRandomValues;
      try {
        crypto.getRandomValues=array=>array.fill(2);
        document.querySelector('.interiors-act').click();
      } finally {crypto.getRandomValues=original;}
    });
    assert.match(await panel.innerText(),/Humor sexual: no/);
    if(!mobile) await tap('humor');
    await tap('start');
    await page.waitForFunction(()=>window.audio[0]?.state==='running');
    assert.match(await panel.innerText(),/Ronquido lejano/);
    await tap('plugs'); await tick(8000);
    assert.match(await panel.innerText(),/puerta · Portazo/);
    await shot('noche');
    await tick(4000); assert.match(await panel.innerText(),/Nico/);
    await tap('terrace'); await shot('terraza'); await tap('terrace');
    for(const action of ['pillow','move','desk','quiet','swap','noisy']) await tap(action);
    assert.match(await panel.innerText(),/tratando de dormir/);
    await tick(4000); await tick(4000);
    assert.match(await panel.innerText(),/03:40/);
    assert.equal(await page.evaluate(()=>quyca.ctx.interiors.visit.light.intensity),mobile?.48:2.5);
    await tick(4000);
    assert.match(await panel.innerText(),mobile?/tornillo/:/somos ocho aquí/);
    assert.ok(await page.evaluate(()=>window.audio[0].sources.filter(n=>n.buffer?.getChannelData(0).some(v=>v>.01)).length>=5));
    for(const ms of [4000,2000,2000]) await tick(ms);
    assert.match(await panel.innerText(),/05:10/);
    await page.evaluate(()=>{
      const write=Storage.prototype.setItem;
      try {
        Storage.prototype.setItem=()=>{throw Error('Cuota');};
        window.now+=2000; quyca.modules.interiors.update(.01);
      } finally {Storage.prototype.setItem=write;}
    });
    assert.match(await panel.innerText(),/No se pudo guardar/);
    assert.ok(await page.locator('[data-dorm="close"]').isVisible());
    assert.ok(!(await saved()).dorm);
    await tap('retry');
    assert.equal(await page.evaluate(()=>window.audio[0].state),'closed');
    const after=await saved();
    assert.equal(after.hours,22); assert.equal(after.day,reservation.day);
    assert.equal(after.cash,reservation.cash);
    assert.ok(after.energy>10 && after.energy<100);
    assert.equal(after.dorm.choice,'');
    const resume=async()=>{
      await page.reload(); await page.waitForFunction(()=>window.quyca?.frames>2);
      await setup(); await page.evaluate(()=>quyca.modules.game.menu());
      await page.getByText('Volver · '+dorm.nombre,{exact:true}).click();
      await walk(); await move('action',1);
    };
    await resume(); await shot('desayuno');
    assert.match(await panel.innerText(),/dando golpes/);
    assert.match(await panel.innerText(),/Pista entre las bolsas: Nico/);
    await tap('close'); assert.equal((await saved()).dorm.choice,'');
    await move('action',1);
    await tap(mobile?'talk':'gossip');
    await page.evaluate(()=>quyca.ctx.peers.set('otro',{name:'Sol'}));
    await tick(0); assert.equal(await page.locator('[data-dorm="morning"]').count(),0);
    await page.evaluate(()=>quyca.ctx.peers.clear());
    if(!mobile) assert.match(await panel.innerText(),/alarma a las cinco/);
    await resume();
    assert.equal((await saved()).dorm.next,mobile?'strips':'alarm');
    await tap('close'); await move('brake',21);
    assert.equal(await page.evaluate(()=>quyca.ctx.interiors.visit.privateRoom),false);
    await walk(); await move('enter',1);
    assert.equal((await saved()).stay,null);
    assert.match(await page.locator('.interiors-act').innerText(),/Desayuno/);
    await page.evaluate(()=>{quyca.ctx.clock.day++;}); await tick(0);
    assert.match(await page.locator('.interiors-act').innerText(),/Registrarse/);
    await move('action',1); await move('action',1);
    assert.notEqual((await saved()).stay.id,reservation.stay.id);
    await walk(); await move('action',1);
    assert.match(await panel.innerText(),mobile?/sin ronquidos/:/venganza/);
    await tap('start'); await tap('close');
    assert.equal((await saved()).dorm.next,mobile?'strips':'alarm');
    await move('action',1); await tap('skip');
    assert.ok((await saved()).energy<100 && (await saved()).energy>after.energy);
    assert.doesNotMatch(await panel.innerText(),/Pista entre/);
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
  } finally {await close();}
}
