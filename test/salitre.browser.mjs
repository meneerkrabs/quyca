import {open} from './browser.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page:p,close,errors}=await open({mobile,query:'test&taal=es&kwaliteit=laag'});
  try {
    const click=async name=>{
      const b=p.getByRole('button',{name,exact:true});
      const timeout=name==='Bogotá · Salitre'?30000:8000;
      if(mobile)await b.tap({timeout});else await b.click({timeout});
    };
    const foto=async nombre=>{
      assert.ok(await p.evaluate(()=>{
        const box=s=>document.querySelector('.salitre '+s).getBoundingClientRect();
        return box('header').bottom<box('footer').top && box('footer').right<=innerWidth &&
          document.querySelector('.salitre footer').scrollHeight<=box('footer').height+1;
      }));
      await p.screenshot({path:`dist/schermen/salitre-${mobile?'movil':'pc'}-${nombre}.png`});
    };
    const entrar=async()=>{
      await p.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));
      const menu=p.locator('.game-menu');
      if(mobile)await menu.tap({timeout:30000});else await menu.click({timeout:30000});
      await click('Bogotá · Salitre');
    };
    const estado=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')));
    await p.evaluate(()=>quyca.ctx.bus.emit('earn',{id:'prueba58',amount:15000,reason:'Trabajo'}));
    await entrar(); await p.locator('.salitre').waitFor(); await foto('taquilla');
    await p.evaluate(()=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw Error('cuota');};
      try{document.querySelector('.salitre button').click();}finally{Storage.prototype.setItem=original;}
    });
    assert.equal(await p.evaluate(()=>quyca.ctx.inventory.cash),100000);
    await p.evaluate(()=>{const b=document.querySelector('.salitre button');b.click();b.click();});
    const s=await estado();assert.equal(s.cash,51000);
    await click('Dejar pasar el bus');await click('Cambiar sin costo');
    assert.equal((await estado()).pasaje.id,s.pasaje.id);
    await p.reload();await p.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});await entrar();
    await click('Buscar el bus');await foto('anden');await click('Abordar');await foto('viaje');await click('Dormir');await click('Bajar');
    assert.equal((await estado()).terminal,'villa');
    await click('Caminar a la plaza');
    for(let i=0;i<5;i++)await click('Avanzar');
    await foto('plaza');await click('Volver a la terminal');
    await click('Comprar tiquete');await click('Dejar pasar el bus');await click('Cambiar sin costo');
    await click('Dejar pasar el bus');
    assert.match(await p.locator('.salitre footer').innerText(),/día hábil 2 · 04:30/);
    await foto('cambio');await click('Cambiar sin costo');
    await click('Buscar el bus');await click('Abordar');await click('Dormir');
    await p.getByRole('button',{name:'Bajar',exact:true}).waitFor();
    await p.reload();await p.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});await entrar();
    await p.getByRole('button',{name:'Bajar',exact:true}).waitFor();
    assert.match(await p.locator('.salitre output').innerText(),/198\/198 min/);
    await foto('confirmacion');
    await click('Bajar');
    assert.equal((await estado()).terminal,'salitre');assert.equal((await estado()).cash,4000);
    await click('Volver a la isla');assert.equal(await p.locator('.salitre').count(),0);
    assert.deepEqual(errors,[]);assert.deepEqual(await p.evaluate(()=>quyca.errors),[]);
    console.log('Salitre, cambio, recarga, plaza y regreso:',mobile?'móvil':'escritorio');
  }finally{await close();}
}
