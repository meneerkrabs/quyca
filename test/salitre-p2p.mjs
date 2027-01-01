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
  await esperar(pages,()=>quyca.ctx.salitre.viaje?.ids.length===3&&quyca.ctx.salitre.viaje.listos===3);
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
for(const modo of process.argv.length>2?process.argv.slice(2):['--prueba','--recibo','--renuncia','--fin'])try {
  runs.length=0;hash='';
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
  if(modo!=='--fin'){
    // Retener solo un campo de B a C. Los votos y demás mensajes siguen por WebRTC.
    const recibo=modo!=='--prueba';
    await b.evaluate(({destino,campo})=>{
      const {net,peers}=quyca.ctx, enviar=net.send;
      net.send=(tipo,d)=>{
        if(tipo!=='salitre:bus'||!d[campo])return enviar(tipo,d);
        for(const id of peers.keys())net.direct(id,tipo,id===destino?{...d,[campo]:false}:d);
      };
    },{destino:await c.evaluate(()=>quyca.ctx.net.id),campo:recibo?'guardado':'prueba'});
    await juntos(pages,p=>click(p,'Dormir'));
    await esperar(pages,()=>quyca.ctx.salitre.viaje.votos===3);
    await esperar([a,b],()=>!!JSON.parse(localStorage.getItem('quyca.test.game')).pasaje.prueba);
    if(recibo){
      await esperar([a,b],()=>!!JSON.parse(localStorage.getItem('quyca.test.game')).pasaje.prueba.acta);
      await c.evaluate(()=>{
        const {net}=quyca.ctx,enviar=net.send;
        net.send=(t,d)=>t==='salitre:consulta'?false:enviar(t,d);
      });
    }
    const leer=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')).pasaje);
    const antes=await juntos(pages,leer);
    assert.equal(!!antes[2].prueba,recibo);assert.ok(!antes[2].prueba?.acta);
    console.log('Antes de la caída',antes.map(x=>x.estado));
    await caer(a);
    const vivos=[b,c];
    await esperar(vivos,()=>quyca.ctx.peers.size===1&&(quyca.ctx.salitre.viaje.pausa||quyca.ctx.salitre.viaje.fin));
    const finales=await juntos(vivos,p=>p.evaluate(()=>quyca.ctx.salitre.viaje.fin));
    await juntos(vivos,async (p,i)=>{
      await p.reload();await p.waitForFunction(()=>window.quyca?.frames>2);
      await unir(p,i?'Luna':'Mar');
    });
    await esperar(vivos,()=>quyca.ctx.peers.size===1);
    if(recibo)await b.evaluate(()=>{
      const {net}=quyca.ctx, enviar=net.direct;
      window.reenvios=0;
      net.direct=(id,t,d)=>{
        if(t==='salitre:acta'){
          window.reenvios++;
          window.entregar=()=>enviar(id,t,d);return false;
        }
        return enviar(id,t,d);
      };
    });
    await juntos(vivos,abrir);
    if(recibo){
      const buscar=()=>click(c,'Buscar de nuevo');
      const pendiente=async()=>{
        await c.getByRole('button',{name:'Buscar de nuevo',exact:true}).waitFor();
        assert.deepEqual(await leer(c),antes[2]);assert.equal(await saldo(c),36000);
        assert.ok(await c.evaluate(()=>!quyca.ctx.salitre.viaje));
        assert.deepEqual(await c.locator('.salitre button').allInnerTexts(),['Buscar de nuevo','Renunciar al viaje','Volver a la isla']);
      };
      const detener=()=>c.evaluate(()=>{
        const digest=crypto.subtle.digest.bind(crypto.subtle);
        const barrera=new Promise(resolve=>window.soltar=resolve);
        crypto.subtle.digest=async(...args)=>{window.verificando=true;await barrera;return digest(...args);};
      });
      await b.waitForFunction(()=>window.reenvios>=2);
      await c.waitForTimeout(3500);await buscar();await pendiente();
      await c.screenshot({path:'dist/schermen/salitre-buscar.png'});
      await click(c,'Volver a la isla');await abrir(c);await pendiente();
      if(modo==='--renuncia'){
        await detener();await b.evaluate(()=>window.entregar());await c.waitForFunction(()=>window.verificando);
        await click(c,'Renunciar al viaje');await click(c,'Confirmar renuncia');
        assert.equal(await saldo(c),85000);assert.equal(await leer(c),null);
        await click(c,'Ir a la taquilla');await click(c,'Comprar tiquete');
        const nuevo=await leer(c);assert.notEqual(nuevo.id,antes[2].id);
        await c.evaluate(()=>{
          window.tardias=0;quyca.ctx.bus.on('net:msg',m=>{if(m.type==='salitre:acta')window.tardias++;});
          window.soltar();
        });
        await b.evaluate(()=>window.entregar());await c.waitForFunction(()=>window.tardias>0);
        await c.reload();await c.waitForFunction(()=>window.quyca?.frames>2);
        assert.deepEqual(await leer(c),nuevo);assert.equal(await saldo(c),36000);
        assert.equal(await c.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')).terminal),'salitre');
        console.log('Renuncia durante la verificación: el acta tardía no modifica la nueva compra');
        continue;
      }
      for(const recargar of [true,false]){
        await detener();await buscar();
        await b.waitForFunction(()=>!!window.entregar);
        await b.evaluate(()=>window.entregar());await c.waitForFunction(()=>window.verificando);
        await buscar();await pendiente();
        if(recargar){
          await c.reload();await c.waitForFunction(()=>window.quyca?.frames>2);
          await unir(c,'Luna');await esperar(vivos,()=>quyca.ctx.peers.size===1);
          await b.evaluate(()=>window.entregar=null);
          await abrir(c);await pendiente();
        }else{
          await click(c,'Renunciar al viaje');
          await c.evaluate(()=>{window.anterior=[...document.querySelectorAll('.salitre button')].find(x=>x.textContent==='Confirmar renuncia');window.soltar();});
        }
      }
      await c.getByRole('button',{name:'Bajar',exact:true}).waitFor();
      await c.evaluate(()=>window.anterior.click());assert.equal(await saldo(c),36000);
      await c.screenshot({path:'dist/schermen/salitre-acta.png'});
      console.log('Tras buscar con el acta retrasada:',(await leer(c)).estado,await c.locator('.salitre button').allInnerTexts());
      assert.deepEqual((await leer(c)).prueba?.acta,antes[1].prueba.acta);
    }
    await esperar(vivos,()=>document.querySelectorAll('.salitre button').length>=2);
    const botones=await juntos(vivos,p=>p.locator('.salitre button').first().innerText());
    console.log('Llegadas al caer y botones al recargar',finales,botones);
    if(recibo){
      assert.deepEqual(finales,[true,false]);
      assert.deepEqual(botones,['Bajar','Bajar']);
      assert.deepEqual((await leer(b)).prueba.acta,(await leer(c)).prueba.acta);
      await click(b,'Bajar');await click(c,'Bajar');
      assert.ok(await b.evaluate(()=>window.reenvios>=2));
      for(const p of vivos){assert.equal(await saldo(p),36000);assert.equal(await leer(p),null);}
      console.log('Acta recuperada tras perder el primer reenvío');
      continue;
    }
    assert.deepEqual(finales,[false,false]);
    assert.deepEqual(botones,['Buscar de nuevo','Retomar viaje']);
    await click(b,'Buscar de nuevo');await b.waitForTimeout(3500);
    await juntos(vivos,async(p,i)=>{
      assert.equal((await leer(p)).id,antes[i+1].id);assert.equal(await saldo(p),36000);
      await p.screenshot({path:`dist/schermen/salitre-pendiente-${i}.png`});
      assert.deepEqual(await leer(p),antes[i+1]);
      assert.ok(await p.evaluate(()=>!quyca.ctx.salitre.viaje));
    });
    console.log('Sin acta no se pierde el recibo ni se abre otra salida al buscar');
    await click(b,'Renunciar al viaje');await click(b,'Confirmar renuncia');
    assert.equal(await saldo(b),85000);assert.equal(await leer(b),null);
    assert.equal(await saldo(c),36000);
  } else {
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
  }
} finally {await Promise.all(runs.map(r=>r.close()));}
