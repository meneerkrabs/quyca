import test from 'node:test';
import assert from 'node:assert/strict';
import { sharing } from '../src/game/sharing.js';

for (const lost of ['accept','end']) test('vence el préstamo sin ride:'+lost+' aunque sigan las poses', t => {
  let now = 0;
  t.mock.method(performance,'now',()=>now);
  const player = {mode:'voertuig',vehicle:'auto',x:1,z:0,speed:0};
  const events = {}, buttons = {};
  const ctx = {player, t:(nl,es)=>es, peers:new Map([['B',{...player,mode:'voet'}]]),
    net:{id:'A',send:()=>true}, drive:{toggle(){player.mode='voet';}}, bus:{on(k,f){events[k]=f;}}};
  const ride = sharing(ctx,{show(){},close(){},button(k,f){buttons[k]=f;}});
  const msg = type => events['net:msg']({from:'B',type,data:{to:'A',kind:'loan',vehicle:'auto',token:1}});
  msg('ride:request'); buttons.Aceptar();
  assert.ok(ctx.lent);
  if (lost==='end') {
    for (now=1000; now<=12000; now+=1000) { msg('ride:alive'); ride.update(); assert.ok(ctx.lent); }
  }
  now+=10000;
  ride.update();
  assert.equal(ctx.lent,false);
});

import { access } from '../src/life/access.js';
import { controller } from '../src/drive/control.js';
import { mobility } from '../src/game/mobility.js';

function sala() {
  const queue = [], drivers = [];
  function join(id) {
    const cars = [1,2].map(id=>({id,kind:id===1?'auto':'taxi',type:id===1?7:8,x:id,z:0,dx:1,dz:0,speed:0}));
    const events = {}, player = {x:0,z:0,mode:'voet',vehicle:'voet',yaw:0};
    const ctx = {player,dynamic:new Map(),peers:new Map(),bus:{on(k,f){events[k]=f;},emit(){}},
      net:{id,hostId:'H',host:id==='H',send(type,data){queue.push({from:id,type,data});return true;}},
      drive:{space:{wall:()=>false},start(){drivers.push(id);return true;}}};
    const fleet = access(ctx,cars,i=>cars.splice(i,1));
    return {ctx,cars,...fleet,receive:events['net:msg']};
  }
  const h=join('H'), a=join('A'), b=join('B');
  let group=[h,a,b];
  function link() {
    for (const c of group) for (const o of group) if (o!==c) c.ctx.peers.set(o.ctx.net.id,o.ctx.player);
  }
  link();
  function elect() {
    group=[a,b];
    for (const c of group) {
      c.ctx.peers.delete('H'); c.ctx.net.hostId='B'; c.ctx.net.host=c===b;
      c.walk(.05);
    }
  }
  function deliver(msg) { for (const c of group) if (c.ctx.net.id!==msg.from) c.receive(msg); }
  function flush() { for (let i=0;queue.length;i++) { assert.ok(i<100); deliver(queue.shift()); } }
  return {h,a,b,queue,drivers,elect,deliver,flush};
}

test('una solicitud a la vez y plazo ante un anfitrión antiguo', t=>{
  let now=0; t.mock.method(performance,'now',()=>now);
  const {a,queue}=sala();
  a.take(a.cars[0]); a.take(a.cars[1]);
  assert.equal(queue.length,1);
  now=12000; a.walk(.1); a.take(a.cars[1]);
  assert.deepEqual(queue.map(m=>m.type),['drive:reserve','drive:cancel','drive:reserve']);
});
for (const taxi of [false,true]) test('no retirar si falla '+(taxi?'el pago':'la entrada'),()=>{
  const {a,h,b,flush}=sala();
  a.ctx.drive.start=()=>false;
  a.take(a.cars[+taxi],taxi?()=>false:undefined);
  flush();
  for (const c of [a,h,b]) assert.equal(c.cars.length,2);
});
for (const after of [false,true]) test('relevo '+(after?'tras subir, sin confirmación':'antes de recibir la oferta'),()=>{
  const {a,h,b,queue,drivers,deliver,elect,flush}=sala();
  a.take(a.cars[0]); deliver(queue.shift());
  if (after) {
    while (!drivers.length && queue.length) deliver(queue.shift());
    assert.deepEqual(drivers,['A']);
    queue.length=0;
  } else assert.equal(h.cars.length,2);
  elect(); b.take(b.cars[0]); flush();
  if (after) {
    assert.deepEqual(drivers,['A']);
    assert.deepEqual(b.cars.map(c=>c.id),[2]);
  } else {
    assert.ok(!drivers.includes('A'));
    assert.equal(b.cars.length+drivers.length,2);
  }
});

test('duplicados no repiten el pago ni la entrega',()=>{
  const {a,h,b,queue,deliver}=sala();
  let charges=0;
  a.take(a.cars[1],()=>{charges++;return true;});
  for(let i=0;queue.length;i++) {
    assert.ok(i<100);
    const msg=queue.shift(); deliver(msg); deliver(msg);
  }
  assert.equal(charges,1);
  for(const c of [a,h,b]) assert.equal(c.cars.length,1);
});

function calle() {
  const player={x:0,z:0,yaw:0,mode:'voet',vehicle:'voet'};
  const ctx={player,world:{roads:[{line:[[0,0],[50,0]],width:6}],buildings:[],areas:[],height:()=>1,onLand:x=>x>=0},
    dynamic:new Map(),bus:{on(){},emit(){}},t:(nl,es)=>es,peers:new Map(),net:{}};
  ctx.drive=controller(ctx);
  return ctx;
}
test('el taxi no cobra si no se puede subir',()=>{
  const ctx=calle(), buttons={};
  let charges=0;
  ctx.inventory={cash:10000,change(){charges++;return true;}};
  ctx.drive.taxi=()=>false;
  const m=mobility(ctx,{show(){},text(){},close(){},money:String,destinations:[{x:50,z:0,name:'Sur'}],
    button(k,f){buttons[k.split(' ')[0]]=f;return {dataset:{},classList:{add(){}}};}});
  m.menu(); buttons.Taxi(); buttons.Sur();
  assert.equal(charges,0);
});
test('entrada despejada y salida en tierra aunque no haya vía libre',()=>{
  const {drive,player:p,dynamic}=calle();
  const path=[{x:0,z:0},{x:50,z:0}];
  dynamic.set('muro',{x:0,z:0,r:3});
  assert.equal(drive.taxi(path),false);
  dynamic.clear();
  assert.equal(drive.taxi(path),false); // La parte trasera quedaría en el agua.
  path[0].x=2;
  assert.ok(drive.taxi(path));
  dynamic.set('muro',{x:0,z:0,r:3});
  drive.toggle();
  assert.equal(p.mode,'voet'); assert.ok(drive.space.dry(p));
});

test('reenvía la confirmación perdida sin volver a subir', t=>{
  let now=0; t.mock.method(performance,'now',()=>now);
  const {a,h,b,queue,drivers,deliver,flush}=sala();
  a.take(a.cars[0]);
  while (!drivers.length && queue.length) deliver(queue.shift());
  queue.length=0;
  now=1500; a.walk(.05); flush();
  assert.deepEqual(drivers,['A']);
  for (const c of [h,b]) assert.deepEqual(c.cars.map(o=>o.id),[2]);
});
test('oferta perdida: la reserva caduca y no sirve el mensaje atrasado', t=>{
  let now=0; t.mock.method(performance,'now',()=>now);
  const {a,h,b,queue,drivers,deliver,flush}=sala();
  a.take(a.cars[0]);
  while(queue.length && queue[0].type!=='drive:offer') deliver(queue.shift());
  const late=queue.shift();
  assert.ok(late && h.cars[0].reserved);
  // Quien pidió cancela a los 4 s, antes de que venza la reserva del anfitrión.
  now=4100;
  for (const c of [a,h,b]) c.walk(.05);
  flush();
  assert.ok(!h.cars[0].reserved);
  b.take(b.cars[0]); deliver(late); flush();
  assert.deepEqual(drivers,['B']);
});

test('taxi de calle: saldo insuficiente, reintento y doble clic en la tarifa',()=>{
  const ctx=calle(), buttons={};
  ctx.net={host:true,id:'H',send(){}};
  ctx.player.x=16;
  const car={id:8,kind:'taxi',type:8,x:16,z:0,speed:0,r:.88,dx:1,dz:0};
  ctx.dynamic.set('taxi',car);
  const cars=[car];
  ctx.life={...access(ctx,cars,i=>{ cars.splice(i,1); ctx.dynamic.delete('taxi'); }),near:()=>cars};
  const account={cash:0,ledger:[]};
  ctx.inventory={cash:10000,change:apply=>apply(account)};
  const m=mobility(ctx,{show(){},text(){},close(){},money:String,destinations:[{x:50,z:0,name:'Sur'}],
    button(k,f){buttons[k.split(' ')[0]]=f;return {dataset:{},classList:{add(){}}};}});
  function request() {
    assert.ok(m.open()); buttons.Viajar(); buttons.Sur(); buttons.Sur();
  }
  request();
  assert.equal(ctx.drive.source,null); assert.equal(cars.length,1); assert.equal(account.ledger.length,0);
  account.cash=10000;
  request();
  assert.equal(ctx.drive.source,'taxi'); assert.equal(cars.length,0);
  assert.deepEqual(account,{cash:6500,ledger:['taxi:0']});
});

for (const relevo of [false,true]) test('confirmación después del plazo: nadie recibe el mismo vehículo '+(relevo?'tras el relevo':'del mismo anfitrión'),t=>{
  let now=0; t.mock.method(performance,'now',()=>now);
  const {a,h,b,queue,drivers,deliver,elect,flush}=sala();
  a.take(a.cars[0]);
  while (!drivers.length && queue.length) deliver(queue.shift());
  assert.deepEqual(drivers,['A']);
  const late=queue.splice(0);
  if (relevo) { elect(); queue.length=0; }
  const host=relevo?b:h;
  now=7000; host.walk(.05); b.walk(.05);
  assert.deepEqual(host.cars.map(c=>c.id),[2]);
  if (b.cars[0].id===1) b.take(b.cars[0]);
  for (const msg of late) deliver(msg);
  flush();
  assert.deepEqual(drivers,['A']);
  for (const c of [a,host,b]) assert.deepEqual(c.cars.map(o=>o.id),[2]);
});
test('una reserva sin oferta vuelve al tráfico',t=>{
  let now=0; t.mock.method(performance,'now',()=>now);
  const {a,h,queue,deliver}=sala();
  a.take(a.cars[0]); deliver(queue.shift()); queue.length=0;
  assert.ok(h.cars[0].reserved);
  now=7000; h.walk(.05);
  assert.equal(h.cars.length,2);
  assert.equal(h.cars[0].reserved,false);
});
test('un préstamo vencido durante una caída termina al levantarse',t=>{
  let now=0; t.mock.method(performance,'now',()=>now);
  const player={mode:'voet',vehicle:'voet',x:1,z:0,speed:0,fall:0}, events={}, buttons={};
  const drive={source:null,start(kind){drive.source=kind;player.mode='voertuig';return true;},
    toggle(){if(player.fall>0)return;drive.source=null;player.mode='voet';events.exit({source:'loan'});}};
  const ctx={player,drive,t:(nl,es)=>es,peers:new Map([['B',{x:1,z:0,speed:0,mode:'voertuig',vehicle:'scooter',name:'Luz'}]]),
    net:{id:'A',send:()=>true},bus:{on(k,f){events[k]=f;}}};
  let token; ctx.net.send=(type,d)=>{if(type==='ride:request')token=d.token;return true;};
  const ride=sharing(ctx,{show(){},close(){},button(k,f){buttons[k]=f;return {classList:{add(){}}};}});
  ride.menu(); buttons['Pedir prestado · Luz']();
  events['net:msg']({from:'B',type:'ride:accept',data:{to:'A',kind:'loan',vehicle:'scooter',token}});
  assert.equal(drive.source,'loan');
  player.fall=2.5; now=5000; ride.update();
  assert.equal(drive.source,'loan');
  player.fall=0; ride.update();
  assert.equal(drive.source,null);
  assert.equal(player.mode,'voet');
});
import { makeContext } from '../src/context.js';

test('Sin permiso ni salida, el controlador inmoviliza la moto aunque se mantenga el acelerador', t => {
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const ctx=makeContext({buildings:[],areas:[],height:()=>1,onLand:()=>true,
    roads:[{kind:'trunk',width:6,line:[[0,10],[0,8],[0,6],[0,4]]}]});
  const drive=ctx.drive=controller(ctx), p=ctx.player, buttons={};
  ctx.setLang('es');
  ctx.bus.emit('vehicle',{vehicle:'voet'});
  ctx.peers.set('B',{...p,mode:'voertuig',vehicle:'scooter',name:'Luz'});
  let token;
  ctx.net.send=(type,d)=>{if(type==='ride:request')token=d.token;return true;};
  const ride=sharing(ctx,{show(){},close(){},button(k,f){buttons[k]=f;return {classList:{add(){}}};}});
  ride.menu(); buttons['Pedir prestado · Luz']();
  ctx.bus.emit('net:msg',{from:'B',type:'ride:accept',data:{to:ctx.net.id,kind:'loan',vehicle:'scooter',token}});
  assert.equal(drive.source,'loan');
  ctx.input.throttle=1;
  drive.update(.05);
  assert.ok(p.speed>0);
  const {x,z}=p, dry=drive.space.dry;
  drive.space.dry=()=>false;
  drive.space.nearest=()=>null;
  p.fall=.06; now=4000;
  drive.update(.05); ride.update();
  for (let i=0;i<10;i++) { drive.update(.05); ride.update(); }
  assert.equal(drive.source,'loan');
  assert.deepEqual([p.speed,p.x,p.z],[0,x,z]);
  drive.space.dry=dry; ride.update();
  assert.equal(p.mode,'voet');
  assert.equal(drive.source,null);
});