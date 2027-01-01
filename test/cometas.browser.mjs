import {open} from './browser.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]){
  const {page:p,close,errors}=await open({mobile,query:'test&taal=es&kwaliteit=laag'});
  try{
    const pulsar=b=>mobile?b.tap({timeout:30000}):b.click({timeout:30000});
    const boton=name=>p.getByRole('button',{name,exact:true});
    const ir=name=>pulsar(boton(name));
    const foto=async nombre=>{
      const margen=await p.evaluate(()=>{
        const box=s=>document.querySelector('.salitre '+s).getBoundingClientRect();
        const f=box('footer'),h=box('header'),c=box('.cometas');
        return Math.min(c.top-h.bottom,f.top-c.bottom,innerWidth-f.right,f.height+1-document.querySelector('.salitre footer').scrollHeight);
      });
      assert.ok(margen>=0,`margen ${margen}`);
      await p.screenshot({path:`dist/schermen/cometa-${mobile?'movil':'pc'}-${nombre}.png`});
    };
    await p.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));
    await pulsar(p.locator('.game-menu'));
    for(const n of ['Bogotá · Salitre','Comprar tiquete','Buscar el bus','Abordar','Dormir'])await ir(n);
    const taller=boton('Taller de cometas');
    assert.equal(await taller.count(),0);
    await ir('Bajar');await ir('Caminar a la plaza');
    for(let i=0;i<5;i++){assert.equal(await taller.count(),0);await ir('Avanzar');}
    assert.equal(await taller.count(),1);await pulsar(taller);
    await ir('Cola larga');await ir('Hilo de 24 m');await foto('taller');await ir('Lanzar');
    const estado=()=>p.evaluate(()=>quyca.ctx.salitre.cometa);
    assert.equal((await estado()).tope,24);assert.equal((await estado()).larga,true);
    const touch=await p.context().newCDPSession(p);
    async function mantener(tecla,nombre,condicion){
      if(mobile){
        const {x,y}=await boton(nombre).boundingBox();
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+16,y:y+16}]});
      }else await p.keyboard.down(tecla);
      await p.waitForFunction(condicion,null,{timeout:6000});
      if(mobile)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await p.keyboard.up(tecla);
    }
    await mantener('ArrowUp','↑ Soltar',()=>quyca.ctx.salitre.cometa.hilo>=19);
    await mantener('ArrowLeft','←',()=>quyca.ctx.salitre.cometa.giro<-.4);
    await foto('vuelo');
    await mantener('ArrowDown','↓ Recoger',()=>quyca.ctx.salitre.cometa.hilo<12);
    await p.evaluate(()=>{navigator.getGamepads=()=>[{axes:[1,-1],buttons:[]}];});
    await p.waitForFunction(()=>quyca.ctx.salitre.cometa.giro>.3&&quyca.ctx.salitre.cometa.hilo>13);
    await p.evaluate(()=>{quyca.ctx.weather.wind=0;});
    await p.waitForFunction(()=>quyca.ctx.salitre.cometa.altura<.01);
    assert.match(await p.locator('.salitre strong').innerText(),/Calma/);
    if(mobile)await ir('Volver a pie');else await p.keyboard.press('Escape');
    await taller.waitFor();assert.equal(await p.locator('.cometas').count(),0);
    await pulsar(taller);await ir('Cola corta');await ir('Hilo de 16 m');await ir('Lanzar');
    assert.equal((await estado()).tope,16);
    await p.evaluate(()=>{
      navigator.getGamepads=()=>[{axes:[1,-1],buttons:[{value:0},{pressed:true,value:1}]}];
    });
    await taller.waitFor({timeout:5000});assert.equal(await p.locator('.cometas').count(),0);
    assert.deepEqual(await p.evaluate(()=>[quyca.ctx.input.down,quyca.ctx.input.steer,quyca.ctx.input.throttle]),[false,0,0]);
    await ir('Volver a la terminal');await ir('Volver a la isla');
    await p.waitForTimeout(200);
    assert.deepEqual(await p.evaluate(()=>[quyca.ctx.input.steer,quyca.ctx.input.throttle,quyca.ctx.salitre]),[0,0,null]);
    assert.deepEqual(errors,[]);assert.deepEqual(await p.evaluate(()=>quyca.errors),[]);
    console.log('Cometa: taller, vuelo, calma y salida',mobile?'móvil':'escritorio');
  }finally{await close();}
}
