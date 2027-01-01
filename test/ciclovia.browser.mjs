import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile,query:'test&taal=es'});
  try {
    const entrar=async()=>{
      await page.locator('.game-menu').click();
      await page.getByRole('button',{name:'Bogotá · Plaza de Bolívar'}).click();
      await page.locator('.plaza-bici').click();
      await page.waitForSelector('.ciclo[open]');
    };
    const clic=async sel=>mobile?page.locator(sel).tap():page.locator(sel).click();
    const foto=async nombre=>page.screenshot({path:`dist/schermen/ciclo-${nombre}-${mobile?'movil':'pc'}.png`});
    const saldo=()=>page.evaluate(()=>quyca.ctx.inventory.cash);
    const montar=async()=>{
      if(mobile) await clic('.ciclo-bici'); else await page.keyboard.press('f');
      await page.waitForFunction(()=>document.querySelector('.ciclo-bici').textContent.includes('Bajar'));
    };
    const ir=async segundos=>page.evaluate(n=>{
      const c=quyca.ctx;
      const avanzar=(throttle,brake,dt)=>{
        Object.assign(c.input,{throttle,brake,action:false,enter:false});
        c.plaza.update(dt);
      };
      for(let i=0;i<n*20;i++) avanzar(1,0,.05);
      for(let i=0;i<30;i++) avanzar(0,1,.05);
      avanzar(0,0,0);
    },segundos);
    await entrar();
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.ciclo-bici')));
    assert.ok(await page.evaluate(()=>{
      const rects=[...document.querySelectorAll('.ciclo button:not([hidden])')].map(b=>b.getBoundingClientRect());
      return rects.every((a,i)=>a.left>=0 && a.right<=innerWidth && a.bottom<=innerHeight && a.height>=44 &&
        rects.slice(i+1).every(b=>a.right<=b.left || a.left>=b.right || a.top>=b.bottom || a.bottom<=b.top));
    }));
    const inicio=await saldo();
    await montar();
    const cdp=await page.context().newCDPSession(page);
    const tocar=async (sel,espera)=>{
      const r=await page.locator(sel).boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
      await page.waitForFunction(espera);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    if(mobile) {
      await tocar('.ciclo-avanza',()=>document.querySelector('.ciclo-bici').disabled);
      await tocar('.ciclo-frena',()=>!document.querySelector('.ciclo-bici').disabled);
    } else {
      await page.keyboard.down('w');
      await page.waitForFunction(()=>document.querySelector('.ciclo-bici').disabled);
      await page.keyboard.up('w');
      await page.keyboard.down('s');
      await page.waitForFunction(()=>!document.querySelector('.ciclo-bici').disabled);
      await page.keyboard.up('s');
    }
    await ir(3.4);
    await foto('paseo');
    await clic('.ciclo-bici');
    await page.evaluate(()=>{window.original=Storage.prototype.setItem; Storage.prototype.setItem=()=>{throw Error('cuota')};});
    await clic('.ciclo-trabajo');
    await clic('.ciclo-trabajo');
    assert.equal(await saldo(),inicio);
    assert.match(await page.locator('.ciclo output').textContent(),/guardar/);
    await page.evaluate(()=>{Storage.prototype.setItem=window.original});
    await clic('.ciclo-trabajo');
    assert.equal(await saldo(),inicio+4000);
    await montar();
    await ir(5.7);
    await clic('.ciclo-bici');
    await clic('.ciclo-trabajo');
    await clic('.ciclo-trabajo');
    assert.equal(await saldo(),inicio+7000);
    await foto('jugos');
    await page.reload();
    await page.waitForFunction(()=>window.quyca?.frames>2);
    await entrar(); await montar(); await ir(3.4); await clic('.ciclo-bici');
    await clic('.ciclo-trabajo'); await clic('.ciclo-trabajo');
    assert.equal(await saldo(),inicio+7000);
    const isla=()=>page.evaluate(()=>({reloj:{...quyca.ctx.clock},hotel:quyca.ctx.inventory.stay}));
    await page.evaluate(()=>{
      const {inventory,clock}=quyca.ctx;
      inventory.change(s=>{
        s.ledger.push('reserva:prueba');
        s.stay={id:'prueba',hotel:'n4589816831',unit:'A',until:clock.day,marked:true};
        return true;
      },'Reserva');
    });
    const antes=await isla();
    assert.ok(antes.hotel && antes.reloj.hours<11 && antes.reloj.rate>0);
    await page.locator('.ciclo-avanza').focus();
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('.ciclo-trabajo:focus').count());
    const horas=n=>page.evaluate(h=>quyca.ctx.plaza.update(h*3600/quyca.ctx.clock.rate),n);
    await horas(5);
    await page.waitForFunction(()=>document.querySelector('.ciclo-bici').disabled);
    assert.ok(await page.locator('.ciclo-volver:focus').count());
    await foto('cierre');
    assert.deepEqual(await isla(),antes);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ciclo',{state:'detached'});
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.plaza-bici')));
    assert.deepEqual(await isla(),antes);
    await clic('.plaza-bici');
    await horas(7*24);
    assert.deepEqual(await isla(),antes);
    await montar(); await ir(3.4); await clic('.ciclo-bici');
    await clic('.ciclo-trabajo'); await clic('.ciclo-trabajo');
    assert.equal(await saldo(),inicio+7000);
    await page.locator('.ciclo small').evaluate(el=>{el.tabIndex=-1; el.focus();});
    await horas(5);
    assert.ok(await page.locator('.ciclo small:focus').count());
    await page.keyboard.press('e');
    await page.waitForSelector('.ciclo',{state:'detached'});
    await page.evaluate(()=>Object.assign(quyca.ctx.clock,{day:9,hours:6.9}));
    await clic('.plaza-bici');
    await page.evaluate(()=>quyca.ctx.plaza.update(3.2));
    await page.waitForFunction(()=>document.querySelector('.ciclo output').textContent.includes('Cerrada'));
    await foto('cerrada');
    const aviso=await page.evaluate(()=>{
      const estado=document.querySelector('.ciclo output');
      for(let i=0;i<200 && estado.textContent.includes('Cerrada');i++) quyca.ctx.plaza.update(.1);
      return estado.textContent;
    });
    assert.match(aviso,/despeje/);
    await page.evaluate(()=>quyca.ctx.plaza.update(10));
    await page.waitForFunction(()=>!document.querySelector('.ciclo-bici').disabled);
    await montar();
    await page.evaluate(()=>{
      const {plaza,input}=quyca.ctx;
      Object.assign(input,{throttle:1,brake:0,action:false,enter:false});
      for(let i=0;i<1400;i++) plaza.update(.1);
    });
    assert.match(await page.locator('.ciclo small').textContent(),/1401 \/ 1401 m · 0 km/);
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.plaza-bici') && !!quyca.ctx.plaza));
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>!quyca.ctx.plaza));
    assert.deepEqual(errors,[]);
    console.log('Ciclovía OK',mobile?'móvil':'escritorio');
  } finally {await close()}
}
