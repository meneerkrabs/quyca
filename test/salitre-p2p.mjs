import assert from 'node:assert/strict';
import {open} from './browser.mjs';
import {mkdir} from 'node:fs/promises';
const runs=[];
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click({timeout:15000});
const juntos=(pages,f)=>Promise.all(pages.map(f));
const esperar=(pages,f)=>juntos(pages,p=>p.waitForFunction(f,null,{timeout:60000}));
const conectado=()=>quyca.ctx.peers.size===2;
const viaja=()=>quyca.ctx.salitre.viaje?.avance>0;
const pausa=()=>quyca.ctx.salitre.viaje?.pausa;
const saldo=p=>p.evaluate(()=>quyca.ctx.inventory.cash);
let hash='';
async function unir(p,name){
  await p.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));
  await p.locator('.game-net').click();
  await p.getByLabel('Nombre',{exact:true}).fill(name);
  await click(p,'Conectar');
  await p.waitForFunction(()=>quyca.ctx.net.id!=='ik');
  hash=new URL(p.url()).hash;
  await p.locator('.net-panel button:visible').first().click();
}
async function abrir(p){await p.locator('.game-menu').click();await click(p,'Bogotá · Salitre');}
async function partir(pages,host){
  await esperar(pages,()=>quyca.ctx.salitre.viaje.ids.length===3&&quyca.ctx.salitre.viaje.listos===3);
  await click(host,'Partir');await esperar(pages,viaja);
}
async function caer(p){
  const session=await p.context().newCDPSession(p);
  const crash=p.waitForEvent('crash');
  session.send('Page.crash').catch(()=>{});await crash;
}
async function recuperar(p,storageState){
  const perfil=await p.context().browser().newContext({storageState});
  const nuevo=await perfil.newPage();
  await nuevo.goto(p.url());await nuevo.waitForFunction(()=>window.quyca?.frames>2);
  return nuevo;
}
try {
  await mkdir('dist/schermen',{recursive:true});
  for(const name of ['Sol','Mar','Luna']){
    const run=await open({mobile:name==='Luna',query:'test&net=1&taal=es&kwaliteit=laag'+hash});
    runs.push(run);await unir(run.page,name);
  }
  const pages=runs.map(r=>r.page),[a,b,c]=pages;
  await esperar(pages,conectado);
  assert.ok(await a.evaluate(()=>quyca.ctx.net.host));
  await juntos(pages,async p=>{
    assert.equal(await p.evaluate(()=>Object.values(quyca.modules.net.session.room.getPeers()).filter(x=>x.connection.connectionState==='connected').length),2);
    await abrir(p);await click(p,'Comprar tiquete');await click(p,'Buscar el bus');await click(p,'Abordar');
    assert.equal(await saldo(p),36000);
  });
  await partir(pages,a);
  await juntos([a,b],p=>click(p,'Dormir'));
  await esperar(pages,()=>quyca.ctx.salitre.viaje.votos===2 && !quyca.ctx.salitre.viaje.fin);
  assert.ok(await b.evaluate(()=>document.activeElement.matches('.salitre footer div')));
  await b.keyboard.press('Enter');
  const tarde=await open({query:'test&net=1&taal=es&kwaliteit=laag'+hash});
  runs.push(tarde); await unir(tarde.page,'Nube');
  await esperar([...pages,tarde.page],()=>quyca.ctx.peers.size===3);
  await esperar(pages,()=>quyca.ctx.salitre.viaje.ids.length===3&&!quyca.ctx.salitre.viaje.pausa&&quyca.ctx.salitre.viaje.votos===2);
  assert.equal(await saldo(tarde.page),85000);
  console.log('Un espectador tardío sin tiquete no interrumpe el viaje ni cambia los votos');
  await c.screenshot({path:'dist/schermen/salitre-grupo.png'});
  // Sin pagehide ni mensaje de salida. Copiar solo el estado persistido del perfil.
  const storageState=await a.context().storageState();
  await caer(a);
  await esperar([b,c],pausa);
  await esperar([b,c],conectado);
  for(const p of [b,c]){
    assert.deepEqual(await p.evaluate(()=>[quyca.ctx.salitre.viaje.votos,quyca.ctx.salitre.viaje.fin]),[0,false]);
    assert.equal(await saldo(p),36000);
  }
  console.log('Caída abrupta del anfitrión con dos votos: pausa y saldo intacto');
  const nuevo=await recuperar(a,storageState);
  await unir(nuevo,'Sol');
  const grupo=[nuevo,b,c];
  await esperar(grupo,()=>quyca.ctx.peers.size===3);
  await abrir(nuevo);await click(nuevo,'Retomar viaje');
  await juntos([b,c],p=>click(p,'Reunir de nuevo'));
  await partir(grupo,b);
  await esperar(grupo,()=>quyca.ctx.salitre.viaje.votos===0);
  // El nuevo conductor solo entrega fin a Luna. Los votos y acuses viajan sin filtro.
  await b.evaluate(id=>{
    const net=quyca.ctx.net, enviar=net.send;
    net.send=(type,d)=>type==='salitre:bus'&&d.fin?net.direct(id,type,d):enviar(type,d);
  },await c.evaluate(()=>quyca.ctx.net.id));
  await juntos(grupo,p=>click(p,'Dormir'));
  await esperar([b,c],()=>quyca.ctx.salitre.viaje.fin);
  assert.ok(await nuevo.evaluate(()=>!quyca.ctx.salitre.viaje.fin));
  const pruebas=await juntos(grupo,p=>p.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')).pasaje.prueba));
  for(const prueba of pruebas){
    assert.equal(prueba.motivo,'unanimidad');assert.equal(prueba.grupo.length,3);
    assert.deepEqual(prueba.grupo,pruebas[0].grupo);
  }
  const guardado=await b.context().storageState();await caer(b);
  await esperar([nuevo,c],conectado);
  await esperar([nuevo,c],()=>quyca.ctx.salitre.viaje.fin&&!quyca.ctx.salitre.viaje.pausa);
  await nuevo.screenshot({path:'dist/schermen/salitre-recuperado.png'});
  const regreso=await recuperar(b,guardado);
  await regreso.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));await abrir(regreso);
  await nuevo.reload();await nuevo.waitForFunction(()=>window.quyca?.frames>2);
  await nuevo.evaluate(()=>quyca.ctx.bus.emit('vehicle',{vehicle:'voet'}));await abrir(nuevo);
  await juntos([regreso,nuevo,c],async p=>{
    await click(p,'Bajar');assert.equal(await saldo(p),36000);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')).terminal),'villa');
    assert.deepEqual(await p.evaluate(()=>quyca.errors),[]);
  });
  console.log('Fin parcial, caída, recarga y recuperación: tres llegadas sin segundo cobro');
} finally {await Promise.all(runs.map(r=>r.close()));}
