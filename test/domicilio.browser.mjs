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
      // Igual que el cliente real, renovar el mismo pedido hasta la aceptación.
      window.sent=0;
      function offer(){
        if(quyca.ctx.inventory.delivery) return clearInterval(window.renew);
        window.sent++;signal('offer');
      }
      offer();window.renew=setInterval(offer,650);
    },restaurant.puerta);
    try {
      const accept=page.locator('[data-domi=accept]');
      await accept.waitFor();
      // Superar la vigencia de una oferta aislada, sin alargar el plazo del clic.
      const original=await accept.elementHandle();
      await page.waitForTimeout(5500);
      assert.ok(await original.evaluate(b=>b.isConnected && window.sent>1));
      await action('accept');
      assert.equal(await page.evaluate(()=>quyca.ctx.inventory.delivery?.phase),'accepted');
    } finally {await page.evaluate(()=>{clearInterval(window.renew);delete window.renew;});}
    await page.evaluate(()=>{signal('ready');});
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
    if(!mobile) {
      const brake=async()=>{
        await page.keyboard.down('Space');
        await page.waitForFunction(()=>quyca.ctx.input.handbrake);
        await page.keyboard.up('Space');
        await page.waitForFunction(()=>!quyca.ctx.input.handbrake);
        assert.equal(await page.locator('.game-panel').isVisible(),false);
      };
      await page.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'golfkar'}));
      await brake();
      for(let i=0;i<3;i++) await page.keyboard.press('Tab');
      assert.ok(await page.locator('.game-menu').evaluate(b=>b===document.activeElement));
      await page.keyboard.press('Enter');
      const phone=page.getByText('Celular · Domi Azul',{exact:true});
      const focused=()=>phone.evaluate(b=>b===document.activeElement);
      for(let i=0;i<12 && !await focused();i++) await page.keyboard.press('Tab');
      assert.ok(await focused());
      await page.keyboard.press('Enter');await page.locator('[data-domi=route]').waitFor();
      await page.keyboard.press('Escape');await brake();
      await page.screenshot({path:'dist/schermen/domi-freno.png'});
    }
    assert.deepEqual(errors,[]);
  } finally {await close();}
}
