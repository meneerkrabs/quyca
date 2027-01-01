import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,close,errors}=await open({mobile,query:'test&kwaliteit=laag'});
  try {
    const nombre=mobile?'movil':'pc';
    const click=async el=>mobile?el.tap():el.click();
    const active=()=>page.evaluate(()=>quyca.ctx.drive.auto.active);
    if(mobile) await click(page.locator('.game-mini'));
    else await page.keyboard.press('m');
    const map=page.locator('.game-map');
    await map.waitFor({timeout:5000});
    assert.equal(await page.locator('.game-automatic').count(),1);
    const pilot=page.locator('.game-automatic');
    if(mobile) assert.doesNotMatch(await pilot.innerText(),/· P/);
    else {
      await page.keyboard.press('ArrowRight');
      assert.match(await pilot.innerText(),/Kaartpunt|Punto/);
    }
    const rect=await map.boundingBox();
    // Un punto en la Circunvalar.
    const [x,z]=await page.evaluate(()=>quyca.ctx.world.roads.find(r=>r.name?.includes('Circunvalar')).line[40]);
    const position={x:rect.width/2+(x-400)*rect.height/14500,y:rect.height/2+z*rect.height/14500};
    await map[mobile?'tap':'click']({position});
    await click(page.locator('.game-automatic'));
    await page.waitForFunction(()=>quyca.ctx.drive.auto.active,null,{timeout:3000});
    const stop=page.locator('.game-stop');
    await stop.waitFor();
    if(mobile) assert.doesNotMatch(await stop.innerText(),/· P/);
    await page.screenshot({path:`dist/schermen/automatico-${nombre}.png`});
    assert.deepEqual(await stop.evaluate(el=>{
      const a=el.getBoundingClientRect();
      return [...document.querySelectorAll('button')].filter(b=>{
        const r=b.getBoundingClientRect();
        return b!==el && r.width && r.height && r.left<a.right && r.right>a.left && r.top<a.bottom && r.bottom>a.top;
      }).map(b=>b.className);
    }),[]);
    await click(stop);
    assert.ok(!await active());
    if(!mobile) {
      await page.keyboard.press('p');
      assert.ok(await active());
      await page.keyboard.down('w');
      await page.waitForFunction(()=>!quyca.ctx.drive.auto.active);
      await page.keyboard.up('w');
      await page.evaluate(()=>{
        const buttons=Array.from({length:17},(_,i)=>({pressed:i===15,value:+(i===15)}));
        window.pad={buttons,axes:[0,0,.6,0]};
        Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
      });
      await page.waitForFunction(()=>quyca.ctx.drive.auto.active);
      await page.waitForFunction(()=>quyca.ctx.input.lookX>0);
      assert.ok(await active());
      await page.evaluate(()=>pad.axes[0]=.6);
      await page.waitForFunction(()=>!quyca.ctx.drive.auto.active);
      await page.evaluate(()=>{pad.axes[0]=0; pad.buttons[15]={value:0,pressed:false};});
      await page.keyboard.press('m');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const before=await pilot.innerText();
      await page.evaluate(()=>pad.buttons[15]={pressed:true,value:1});
      await page.waitForFunction(label=>document.querySelector('.game-automatic')?.innerText!==label,before,{timeout:3000});
      await page.evaluate(()=>pad.buttons[15]={pressed:false,value:0});
      await page.locator('.game-automatic').focus();
      await page.evaluate(()=>pad.buttons[0]={pressed:true,value:1});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))));
      await page.evaluate(()=>pad.buttons[0]={pressed:false,value:0});
      await page.waitForFunction(()=>quyca.ctx.drive.auto.active,null,{timeout:3000});
      await page.keyboard.press('p');
      await page.keyboard.press('m');
      await page.keyboard.press('p');
      assert.ok(await active());
    }
    if(!mobile) {
      await page.keyboard.press('m');
      await page.getByRole('button',{name:/Volg werk|Seguir trabajo/}).click();
      assert.ok(!await active());
    }
    const control=await page.evaluate(()=>{
      const {step,ctx}=quyca,{player:p,bus,drive,police}=ctx;
      ctx.renderer.setAnimationLoop(null);
      const {x,z,yaw,road}=police.checkpoint;
      bus.emit('vehicle',{vehicle:'motor'});
      bus.emit('teleport',{x,z,yaw});
      const [gx,gz]=road.line.find(([a,b])=>Math.hypot(x-a,z-b)>100);
      p.speed=7;
      const started=drive.auto.start({x:gx,z:gz});
      step(.05);
      const signal=police.state().phase;
      for(let i=0;i<80;i++) step(.05);
      return [started,signal,police.state().phase,p.speed,drive.auto.active];
    });
    assert.deepEqual(control,[true,'signal','talk',0,false]);
    assert.deepEqual(errors,[]);
  } finally {await close();}
}