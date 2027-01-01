// Dos clientes por turno y un repartidor. Solo el descubrimiento se queda en memoria.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {serve} from '../scripts/serve.mjs';
import {restaurant} from '../src/interiors/rules.js';

await mkdir('dist/schermen',{recursive:true});
const sockets=new Map(), errors=[];
function relay(ws) {
  const subscriptions=new Map();
  sockets.set(ws,subscriptions);
  ws.onClose(()=>sockets.delete(ws));
  ws.onMessage(raw=>{
    const [kind,id,filter]=JSON.parse(raw);
    if(kind==='REQ') {
      subscriptions.set(id,filter['#x']);ws.send(JSON.stringify(['EOSE',id]));
    } else if(kind==='CLOSE') subscriptions.delete(id);
    else if(kind==='EVENT') {
      ws.send(JSON.stringify(['OK',id.id,true,'']));
      for(const [target,subs] of sockets) if(target.url()===ws.url()) {
        for(const [sub,topics] of subs) if(topics.includes(id.tags[0][1])) target.send(JSON.stringify(['EVENT',sub,id]));
      }
    }
  });
}
const stop=[2000,-4940,0];
const place=(p,where)=>p.evaluate(([x,z,yaw])=>{
  const {ctx}=quyca;
  ctx.bus.emit('vehicle',{vehicle:'voet'});
  ctx.bus.emit('teleport',{x:x+2*Math.sin(yaw),z:z+2*Math.cos(yaw),yaw});
},where);
async function enter(p,name,where) {
  await p.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});
  // Dispositivo sintético para que Chrome reúna candidatos locales sin STUN.
  await p.evaluate(async()=>{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    stream.getTracks().forEach(track=>track.stop());
  });
  if(where==='carro') await p.evaluate(([x,z])=>{
    const {drive,bus}=quyca.ctx;
    bus.emit('teleport',drive.space.nearest({x,z,vehicle:'golfkar'}));
  },restaurant.puerta);
  else await place(p,where);
  await p.locator('.game-net').click();
  await p.getByLabel('Nombre',{exact:true}).fill(name);
  await p.getByText('Conectar',{exact:true}).click();
  await p.waitForFunction(()=>quyca.ctx.net.id!=='ik');
  await p.locator('.net-panel button:visible').first().click();
}
async function phone(p) {
  await p.locator('.game-menu').click();
  await p.getByText('Celular · Domi Azul',{exact:true}).click();
}
const click=(p,id)=>p.locator(`[data-domi=${id}]`).click({timeout:30000});
const state=p=>p.evaluate(()=>{
  const {delivery,cash,ledger}=JSON.parse(localStorage.getItem('quyca.test.game'));
  return [delivery?.phase??null,cash,ledger.filter(k=>k.startsWith('domi:')).map(k=>k.split(':')[1])];
});
const wait=(p,phase)=>p.waitForFunction(expected=>(quyca.ctx.inventory.delivery?.phase??null)===expected,phase);
const pending=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('quyca.test.game')).pendingDeliveries);
const delivery=p=>p.evaluate(()=>quyca.ctx.inventory.delivery);
const server=await serve(0,'/quyca/');
const browsers=[];
try {
  const url=server.url+'?test&net=1&taal=es';
  async function profile() {
    const browser=await chromium.launch({channel:'chrome',args:[
      '--use-mock-keychain','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
      '--enable-unsafe-swiftshader',...(process.env.SWIFT?['--use-angle=swiftshader']:[]),
    ]});
    browsers.push(browser);
    const c=await browser.newContext(process.env.SWIFT?
      {viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:720}});
    await c.routeWebSocket(/.*/,relay);
    await c.addInitScript(()=>{
      const RTC=RTCPeerConnection;
      window.RTCPeerConnection=class extends RTC {
        constructor(opts){super({...opts,iceServers:[]});(window.connections??=[]).push(this);}
      };
    });
    c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    return c;
  }
  const client=await profile(), courier=await profile();
  let a=await client.newPage();const b=await courier.newPage();
  await a.goto(url);await enter(a,'Sol',stop);
  const room=a.url();await b.goto(room);await enter(b,'Mar',restaurant.puerta);
  const mesh=(other=a)=>Promise.all([other,b].map(p=>p.waitForFunction(()=>quyca.ctx.peers.size===1,null,{timeout:60000})));
  await mesh();console.log('WebRTC conectado');
  for(const p of [a,b]) assert.ok(await p.evaluate(()=>connections.some(c=>c.connectionState==='connected')));
  await phone(a);await click(a,'order');await phone(b);await click(b,'accept');
  await click(b,'pick');await wait(b,'carrying');
  await click(b,'route');
  assert.equal(await b.evaluate(()=>quyca.modules.game.target().name),'Puesto Nube');
  await b.reload();await a.waitForFunction(()=>!quyca.ctx.peers.size);
  assert.deepEqual(await state(a),['transit',69000,['hold']]);
  await enter(b,'Mar',[2004,-4956,0]);await mesh();await phone(b);
  assert.deepEqual(await state(b),['carrying',85000,[]]);
  await click(b,'arrive');await wait(a,'outside');
  await a.locator('[data-domi=confirm]').waitFor();
  assert.match(await a.locator('.game-stats').innerText(),/69\.000/);
  await a.screenshot({path:'dist/schermen/domi-entrega.png'});
  await a.evaluate(()=>{
    const net=quyca.ctx.net, direct=net.direct;
    window.lost=0;
    net.direct=(id,type,m)=>{
      if(type==='domi1' && m.phase==='yes'){window.lost++;return false;}
      return direct(id,type,m);
    };
  });
  await click(a,'confirm');await a.waitForFunction(()=>window.lost>0);
  const crash=a.waitForEvent('crash'), session=await client.newCDPSession(a);
  session.send('Page.crash').catch(()=>{});await crash;
  await b.waitForFunction(()=>!quyca.ctx.peers.size);
  assert.deepEqual(await state(b),['arrived',85000,[]]);
  const first=await delivery(b);
  await click(b,'cancel');await click(b,'sure');
  assert.deepEqual(await state(b),[null,85000,[]]);
  await b.reload();await enter(b,'Mar',process.env.ROUTE?'carro':restaurant.puerta);await phone(b);
  const archived=[{...first,phase:'return'}];
  assert.deepEqual(await pending(b),archived);
  await b.locator('.game-panel').getByText(/Pendientes: 1/).waitFor();
  await b.screenshot({path:'dist/schermen/domi-pendiente.png'});
  const second=await profile(), c=await second.newPage();
  await c.goto(room);await enter(c,'Luz',process.env.ROUTE?[1999,-4955,0]:stop);await mesh(c);
  await phone(c);await click(c,'order');await click(b,'accept');await click(b,'pick');await wait(b,'carrying');
  if(process.env.ROUTE) {
    await click(b,'route');
    await b.evaluate(()=>{
      const {ctx,modules}=quyca;
      window.ride={meters:0,jump:0,teleports:0};
      ctx.bus.on('teleport',()=>ride.teleports++);
      let prev={...ctx.player};
      function sample(){
        const {x,z}=ctx.player, step=Math.hypot(x-prev.x,z-prev.z);
        ride.meters+=step;ride.jump=Math.max(ride.jump,step);prev={x,z};
        if(ctx.drive.auto.active)requestAnimationFrame(sample);
      }
      if(!ctx.drive.auto.start(modules.game.target())) throw Error('Sin ruta');
      sample();
    });
    await b.waitForFunction(()=>!quyca.ctx.drive.auto.active,null,{timeout:210000});
    const ride=await b.evaluate(()=>({...window.ride,x:quyca.ctx.player.x,z:quyca.ctx.player.z}));
    console.log(ride);assert.ok(ride.meters>400 && ride.jump<5 && !ride.teleports);
    await b.screenshot({path:'dist/schermen/domi-llegada.png'});
  } else {
    await b.reload();await c.waitForFunction(()=>!quyca.ctx.peers.size);
    await enter(b,'Mar',[2004,-4956,0]);await mesh(c);
  }
  await phone(b);
  await click(b,'arrive');await click(c,'confirm');await wait(b,null);
  assert.deepEqual(await state(c),[null,69000,['hold','yes']]);
  assert.deepEqual(await state(b),[null,89000,['paid']]);assert.deepEqual(await pending(b),archived);
  // Mantener un tercer pedido abierto al conciliar el primero.
  await click(b,'done');await click(c,'done');await click(c,'order');await click(b,'accept');await wait(b,'waiting');
  const active=await delivery(b);
  await c.close();await b.waitForFunction(()=>!quyca.ctx.peers.size);
  await b.evaluate(id=>{
    const write=Storage.prototype.setItem, {bus}=quyca.ctx, emit=bus.emit;
    window.failed=window.replies=0;
    Storage.prototype.setItem=function(k,v){
      if(k==='quyca.test.game' && JSON.parse(v).ledger.some(r=>r.startsWith('domi:paid:') && r.endsWith(id))) {
        window.failed++;throw new DOMException('Sin espacio','QuotaExceededError');
      }
      return write.call(this,k,v);
    };
    window.retry=()=>{Storage.prototype.setItem=write;};
    bus.emit=(event,m)=>{
      if(event==='net:msg' && m.type==='domi1' && m.data.id===id && m.data.phase==='yes') window.replies++;
      emit(event,m);
    };
  },first.id);
  a=await client.newPage();await a.goto(room);await enter(a,'Sol',stop);await mesh();
  await b.waitForFunction(()=>window.failed>=2);
  assert.deepEqual(await state(b),['waiting',89000,['paid']]);assert.deepEqual(await pending(b),archived);
  assert.deepEqual(await delivery(b),active);
  await a.evaluate(id=>{
    const {net,peers}=quyca.ctx;
    window.repeat=()=>net.direct([...peers.keys()][0],'domi1',{id,phase:'yes'});
  },first.id);
  await b.evaluate(()=>retry());await b.waitForFunction(()=>quyca.ctx.inventory.pendingDeliveries.length===0);
  const replies=await b.evaluate(()=>window.replies);
  await a.evaluate(()=>{repeat();repeat();});await b.waitForFunction(n=>window.replies>=n+2,replies);
  assert.deepEqual(await delivery(b),active);assert.deepEqual(await pending(b),[]);
  await b.locator('.game-panel').getByText(/Reparto anterior · Ganaste/).waitFor();
  assert.doesNotMatch(await b.locator('.game-toast').innerText(),/No se pudo guardar/);
  await b.screenshot({path:'dist/schermen/domi-conciliado.png'});
  for(const p of [a,b]) {
    await p.reload();await p.waitForFunction(()=>window.quyca?.frames>2);
    const saved=await state(p);
    assert.deepEqual(saved,p===a?[null,69000,['hold','yes']]:['waiting',93000,['paid','paid']]);
    if(p===b) {
      assert.deepEqual(await delivery(p),active);assert.deepEqual(await pending(p),[]);
      assert.equal(await b.evaluate(id=>JSON.parse(localStorage.getItem('quyca.test.game')).ledger.filter(k=>k.endsWith(id)).length,first.id),1);
    }
    assert.equal(await p.evaluate(()=>quyca.ctx.inventory.cash),saved[1]);
    console.log('Tras recarga',saved);
  }
  assert.deepEqual(errors,[]);
} finally {await Promise.all(browsers.map(b=>b.close()));server.close();}
