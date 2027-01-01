import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { plaza } from '../src/interiors/plaza.js';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile});
  try {
    const cdp=await page.context().newCDPSession(page);
    const step=(n=1)=>page.evaluate(n=>{while(n--) quyca.step(.05);},n);
    const shot=async label=>{
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{quyca.ctx.draw();resolve();})));
      await page.screenshot({path:`dist/schermen/centro-${mobile?'movil':'pc'}-${label}.png`});
    };
    await page.evaluate(([x,z,yaw])=>{
      const {ctx}=quyca;
      ctx.renderer.setAnimationLoop(null);
      ctx.setLang('es');
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
      ctx.bus.emit('notify',{text:''});
    },plaza.puerta);
    await step(12);
    assert.match(await page.locator('.game-context').innerText(),/New Point Plaza/);
    await shot('calle');
    const press=async (key,selector)=>{
      if(mobile) await page.locator(selector).tap();
      else await page.keyboard.press(key);
      await step();
    };
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    const start=await page.evaluate(()=>performance.now());
    await press('f','.game-context');
    await page.waitForFunction(()=>quyca.ctx.interiors.visit?.crowd);
    await step();
    const ms=await page.evaluate(start=>{
      const {ctx}=quyca;
      ctx.draw();
      const gl=ctx.renderer.getContext();
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      return performance.now()-start;
    },start);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    assert.equal(await page.evaluate(()=>document.activeElement.className),'interiors-use');
    await shot('pasillo');
    await cdp.send('HeapProfiler.collectGarbage');
    const heap=await cdp.send('Runtime.getHeapUsage');
    const bytes=heap.usedSize+heap.backingStorageSize;
    const stats=await page.evaluate(()=>quyca.info);
    console.log({mobile,ms,bytes,...stats});
    if(mobile) assert.ok(stats.calls<=120 && stats.triangles<=600000 && bytes<250e6);
    for(const [i,l] of plaza.locales.entries()) {
      if(mobile) {
        const {x,y}=await page.locator('.drive-gas').boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+15,y:y+15}]});
      } else await page.keyboard.down('w');
      await step(i?25:20);
      if(mobile) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.keyboard.up('w');
      await step();
      const map=await page.locator('.interiors-info').innerText();
      assert.ok(map.includes('Usted está aquí') && map.includes('● '+(l.lado<0?'← ':'')+l.tipo),map);
      assert.ok((await page.locator('.interiors-act').innerText()).includes(l.accion[1]));
      assert.ok(await page.evaluate(()=>['.interiors-use','.interiors-act'].every(sel=>{
        const b=document.querySelector(sel),r=b.getBoundingClientRect();
        return r.height>=44 && r.left>=0 && r.right<=innerWidth && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b;
      })));
      if(i===2) await shot('regalo');
      await press('f','.interiors-act');
    }
    assert.deepEqual(await page.evaluate(()=>quyca.ctx.inventory.items.map(f=>f.name)),['Camiseta coral','Pulsera de hilo reparada','Perfume de coco']);
    assert.equal(await page.evaluate(()=>quyca.ctx.interiors.visit.seated),true);
    await shot('cafe');
    await page.evaluate(()=>{window.oldRoom=quyca.ctx.interiors.visit.scene;});
    await press('e','.interiors-use');
    assert.deepEqual(await page.evaluate(()=>[oldRoom.children.length,document.activeElement.className,quyca.ctx.player.busy]),[0,'game-menu',false]);
    await step(10);
    await shot('salida');
    await page.evaluate(()=>{
      const buttons=Array.from({length:12},()=>({value:0,get pressed(){return this.value>0;}}));
      const gp={axes:[0,0,0,0],buttons};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[gp]});
      window.pad=i=>{buttons[i].value=1;quyca.step(.05);buttons[i].value=0;quyca.step(.05);};
      pad(2);
    });
    await page.waitForFunction(()=>quyca.ctx.interiors.visit?.crowd);
    assert.deepEqual(await page.evaluate(()=>{
      const {ctx}=quyca;
      navigator.getGamepads()[0].axes[1]=-1;
      for(let i=0;i<20;i++) quyca.step(.05);
      navigator.getGamepads()[0].axes[1]=0;
      if (Math.abs(ctx.interiors.visit.z+3)>.2) throw Error(JSON.stringify([ctx.input,ctx.interiors.visit.z,quyca.errors]));
      pad(2);pad(3);
      return [ctx.inventory.items[0].name,ctx.player.busy,ctx.interiors.near()?.id,quyca.errors];
    }),['Camiseta turquesa',false,plaza.id,[]]);
    assert.deepEqual(errors,[]);
  } finally {await close();}
}
