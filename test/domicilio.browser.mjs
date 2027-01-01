import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {open} from './browser.mjs';
import {restaurant} from '../src/interiors/rules.js';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,close,errors}=await open({mobile,query:'test&taal=es'});
  try {
    const click=el=>mobile?el.tap({timeout:30000}):el.click({timeout:30000});
    const action=id=>click(page.locator(`[data-domi=${id}]`));
    await page.evaluate(()=>{
      const {ctx}=quyca;
      ctx.setLang('es');
      ctx.peers.set('mar',{...ctx.player,name:'Mar'});
      window.pad=Array.from({length:16},()=>({pressed:false}));
      navigator.getGamepads=()=>[{buttons:pad,axes:[0,0,0,0]}];
    });
    await click(page.locator('.game-menu'));
    await click(page.getByText('Celular · Domi Azul',{exact:true}));
    const box=await page.locator('.game-panel article').boundingBox();
    const size=page.viewportSize();
    assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=size.width && box.y+box.height<=size.height);
    assert.ok(await page.locator('.game-panel article').evaluate(el=>{
      const buttons=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
      return el.scrollWidth===el.clientWidth && buttons.every((b,i)=>buttons.slice(i+1).every(a=>a.top>=b.bottom||a.bottom<=b.top||a.left>=b.right||a.right<=b.left));
    }));
    console.log(size,box);
    await page.screenshot({path:`dist/schermen/domi-${size.width}.png`});
    if(mobile) await action('order');
    else await page.evaluate(()=>{
      for(const i of [13,13,0]) {
        pad[i].pressed=true;quyca.modules.game.update(0);
        pad[i].pressed=false;quyca.modules.game.update(0);
      }
    });
    await page.locator('[data-domi=route]').waitFor();
    assert.equal(await page.evaluate(()=>quyca.ctx.inventory.cash),69000);
    await action('cancel');await action('sure');
    assert.equal(await page.evaluate(()=>quyca.ctx.inventory.cash),85000);
    await action('done');
    await page.evaluate(([x,z,yaw])=>{
      const {bus}=quyca.ctx;
      bus.emit('vehicle',{vehicle:'voet'});
      bus.emit('teleport',{x:x+2*Math.sin(yaw),z:z+2*Math.cos(yaw),yaw});
      const id=crypto.randomUUID();
      window.signal=phase=>bus.emit('net:msg',{from:'mar',type:'domi1',data:{id,phase}});
      signal('offer');
    },restaurant.puerta);
    await action('accept');await page.evaluate(()=>signal('ready'));
    await page.locator('[data-domi=pick]').waitFor();
    const press=key=>mobile?page.evaluate(i=>{
      pad[i].pressed=true;quyca.modules.game.update(0);
      pad[i].pressed=false;quyca.modules.game.update(0);
    },key==='Enter'?0:13):page.keyboard.press(key);
    const focus=()=>page.evaluate(()=>document.activeElement.dataset.domi);
    for(let i=0;i<5 && await focus()!=='pick';i++) await press('ArrowDown');
    assert.equal(await focus(),'pick');await press('Enter');
    assert.equal(await focus(),'route');
    await page.evaluate(()=>signal('transit'));
    await page.locator('[data-domi=route]').filter({hasText:'Puesto Nube'}).waitFor();
    assert.equal(await focus(),'route');
    assert.ok(await page.evaluate(()=>parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2));
    await page.screenshot({path:`dist/schermen/domi-ruta-${size.width}.png`});
    await press('Enter');
    assert.equal(await page.evaluate(()=>quyca.modules.game.target().name),'Puesto Nube');
    assert.deepEqual(errors,[]);
  } finally {await close();}
}
