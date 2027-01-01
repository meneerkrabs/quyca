import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {open} from './browser.mjs';
const runs=[],pages=[];
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click({timeout:30000});
const juntos=(ps,f)=>Promise.all(ps.map(f));
const esperar=(ps,f)=>juntos(ps,p=>p.waitForFunction(f,null,{timeout:60000}));
let hash='';
try{
  await mkdir('dist/schermen',{recursive:true});
  for(const name of ['Sol','Mar','Luna']){
    const run=await open({mobile:name==='Luna',query:'test&net=1&taal=es&kwaliteit=laag'+hash});
    const p=run.page;runs.push(run);pages.push(p);
    await p.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));
    await p.locator('.game-net').click();
    await p.getByLabel('Nombre',{exact:true}).fill(name);await click(p,'Conectar');
    await p.waitForFunction(()=>quyca.ctx.net.id!=='ik');hash=new URL(p.url()).hash;
    await p.locator('.net-panel button:visible').first().click();
  }
  await esperar(pages,()=>quyca.ctx.peers.size===2);
  const [a,b,c]=pages;
  assert.ok(await a.evaluate(()=>quyca.ctx.net.host));
  await juntos(pages,async p=>{
    assert.equal(await p.evaluate(()=>Object.values(quyca.modules.net.session.room.getPeers()).filter(x=>x.connection.connectionState==='connected').length),2);
    await p.locator('.game-menu').click({timeout:30000});
    for(const n of ['Bogotá · Salitre','Comprar tiquete','Buscar el bus','Abordar'])await click(p,n);
  });
  await esperar(pages,()=>quyca.ctx.salitre.viaje?.ids.length===3&&quyca.ctx.salitre.viaje.listos===3);
  await click(a,'Partir');
  await esperar(pages,()=>quyca.ctx.salitre.viaje?.avance>0);
  await juntos(pages,p=>click(p,'Dormir'));
  await esperar(pages,()=>quyca.ctx.salitre.viaje.fin);
  await juntos(pages,async p=>{
    for(const n of ['Bajar','Caminar a la plaza',...Array(5).fill('Avanzar'),'Taller de cometas','Cola larga','Hilo de 24 m','Lanzar'])await click(p,n);
    await p.keyboard.down('ArrowUp');
  });
  await esperar(pages,()=>quyca.ctx.salitre.cometa.hilo===24&&document.querySelector('.salitre output').textContent.includes('× 3'));
  await a.screenshot({path:'dist/schermen/cometa-tres.png'});
  const session=await a.context().newCDPSession(a),crash=a.waitForEvent('crash');
  session.send('Page.crash').catch(()=>{});await crash;
  const quedan=[b,c];
  await esperar(quedan,()=>quyca.ctx.peers.size===1&&document.querySelector('.salitre output').textContent.includes('× 2'));
  const ids=await juntos(quedan,p=>p.evaluate(()=>quyca.ctx.net.id));
  await juntos(quedan,async(p,i)=>{
    await p.keyboard.up('ArrowUp');await p.keyboard.down(ids[i]<ids[1-i]?'ArrowRight':'ArrowLeft');
  });
  await esperar(quedan,()=>Math.abs(quyca.ctx.salitre.cometa.giro)===1&&document.querySelector('.salitre output').textContent.includes('Hilos cruzados'));
  await c.waitForTimeout(1000);
  await esperar(quedan,()=>document.querySelector('.salitre output').textContent.includes('Hilos cruzados'));
  await c.screenshot({path:'dist/schermen/cometa-cruce.png'});
  // Guardar una posición real y repetirla por el mismo canal después de la retirada.
  await c.evaluate(()=>{
    const quitar=quyca.ctx.bus.on('net:msg',({type,data})=>{
      if(type==='villa:cometa'&&data.c){quitar();window.anterior=data;}
    });
  });
  await c.waitForFunction(()=>window.anterior,null,{timeout:5000});
  const anterior=await c.evaluate(()=>window.anterior);
  await click(b,'Volver a pie');
  await esperar([c],()=>document.querySelector('.salitre output').textContent.includes('× 1'));
  assert.equal(await c.evaluate(()=>quyca.ctx.peers.size),1);
  await click(c,'Volver a pie');
  for(const n of ['Taller de cometas','Cola corta','Hilo de 16 m','Lanzar'])await click(c,n);
  await c.evaluate(n=>{
    window.repetida=false;
    const quitar=quyca.ctx.bus.on('net:msg',({type,data})=>{
      if(type==='villa:cometa'&&data.n===n){quitar();window.repetida=true;}
    });
  },anterior.n);
  await b.evaluate(data=>{quyca.ctx.net.send('villa:cometa',data);},anterior);
  await c.waitForFunction(()=>window.repetida,null,{timeout:5000});
  assert.match(await c.evaluate(()=>{
    quyca.ctx.salitre.update(0);
    return document.querySelector('.salitre output').textContent;
  }),/× 1/);
  await c.screenshot({path:'dist/schermen/cometa-reapertura.png'});
  await click(c,'Volver a pie');
  for(const p of quedan)assert.deepEqual(await p.evaluate(()=>quyca.errors),[]);
  console.log('Partir con tres pilotos, caída del anfitrión, cruce y retirada; posición repetida descartada al reabrir por WebRTC');
}finally{await juntos(runs,r=>r.close());}
