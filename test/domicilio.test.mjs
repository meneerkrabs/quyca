import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,restore} from '../src/game/state.js';
import {service} from '../src/game/domicilio.js';

function pair() {
  const a=fresh(), b=fresh(), point={x:0,z:0}, stall={x:300,z:0};
  let now=0;
  function client(self,s,peer) {
    const ctx={net:{id:self,direct:(_,type,data)=>ctx.send({from:self,type,data})},peers:new Map([[peer,point]]),player:point,
      bus:{on:(_,fn)=>ctx.receive=fn},inventory:{get delivery(){return s.delivery;},has:k=>s.ledger.includes(k),
        get pendingDeliveries(){return s.pendingDeliveries;},
        change(fn){const next=structuredClone(s);if(!fn(next)||ctx.fail)return false; Object.assign(s,restore(next));return true;}}};
    const api=service(ctx,{x:0,z:0},stall,()=>now);
    return {ctx,api};
  }
  const x=client('sol',a,'mar'),y=client('mar',b,'sol');
  x.ctx.send=m=>y.ctx.receive(m);y.ctx.send=m=>x.ctx.receive(m);
  function sync(){now+=1000;x.api.tick();y.api.tick();}
  function order(){assert.ok(x.api.order('mar'));sync();assert.ok(y.api.accept());for(let i=0;i<8;i++)sync();}
  function arrive(){order();assert.ok(y.api.pick());sync();sync();assert.equal(x.api.cancel(),false);assert.equal(y.api.arrive(),false);point.x=300;assert.ok(y.api.arrive());sync();}
  return {a,b,x,y,sync,order,arrive};
}
test('una oferta sin renovar vence aunque el cliente siga conectado',()=>{
  const {x,y,b,sync}=pair();
  assert.ok(x.api.order('mar'));sync();
  const offer=y.api.offers.get('sol');assert.ok(offer);
  x.ctx.send=()=>{};
  for(let i=0;i<4;i++) sync();
  assert.equal(y.api.offers.get('sol'),offer);
  sync();assert.ok(y.ctx.peers.has('sol'));assert.equal(y.api.offers.size,0);
  assert.equal(y.api.accept(offer),false);assert.equal(b.delivery,null);
});
test('reserva, anulación y oferta retrasada',()=>{
  const {a,b,x,y,sync,order}=pair();
  a.cash=0;assert.equal(x.api.order('mar'),false);a.cash=85000;
  order();assert.equal(x.api.order('mar'),false);assert.equal(y.api.accept(),false);
  assert.ok(y.api.pick());assert.ok(x.api.cancel());assert.equal(x.api.cancel(),false);
  sync();sync();assert.equal(a.cash,85000);assert.equal(b.cash,85000);assert.equal(b.delivery,null);
});
test('la decisión guardada sobrevive a fallos, duplicados y otro pedido',()=>{
  const {a,b,x,y,sync,arrive}=pair();arrive();
  x.ctx.fail=true;assert.equal(x.api.confirm(),false);sync();assert.equal(b.cash,85000);
  x.ctx.fail=false;assert.ok(x.api.confirm());assert.equal(x.api.confirm(),false);
  assert.ok(x.api.order('mar'));assert.ok(x.api.cancel());
  y.ctx.fail=true;sync();assert.equal(b.cash,85000);
  y.ctx.fail=false;sync();sync();assert.equal(a.cash,69000);assert.equal(b.cash,89000);assert.equal(b.delivery,null);
  assert.throws(()=>restore({...a,delivery:{phase:'paid'}}));
});
test('retiro sin conexión y devolución al volver, incluso con recogida en curso',()=>{
  const {a,b,y,order,sync}=pair();order();
  assert.ok(y.api.pick());assert.ok(y.api.withdraw());
  assert.equal(b.delivery,null);assert.equal(a.cash,69000);
  sync();sync();assert.equal(a.cash,85000);assert.equal(b.cash,85000);
});
test('una solicitud de devolución no revoca la entrega ya confirmada',()=>{
  const {a,b,x,y,sync,arrive}=pair();arrive();
  y.ctx.peers.set('otro',{});
  y.ctx.receive({type:'domi1',from:'otro',data:{id:b.delivery.id,phase:'yes'}});
  assert.equal(b.cash,85000);
  assert.ok(y.api.withdraw());assert.ok(x.api.confirm());sync();sync();
  assert.equal(a.cash,69000);assert.equal(b.cash,89000);
});
test('sin respuesta, recargar y repartir otra vez sin decidir el cobro anterior',()=>{
  const {x,y,b,arrive,sync}=pair();arrive();
  const old={...b.delivery,phase:'return'};
  assert.ok(x.api.confirm());y.ctx.peers.clear();
  y.ctx.fail=true;assert.equal(y.api.withdraw(),false);assert.equal(b.delivery.phase,'arrived');
  y.ctx.fail=false;assert.ok(y.api.withdraw());
  Object.assign(b,restore(JSON.parse(JSON.stringify(b))));
  for(let i=0;i<30;i++)sync();
  assert.equal(b.delivery,null);assert.deepEqual(b.pendingDeliveries,[old]);assert.equal(b.cash,85000);
  y.ctx.peers.set('sol',{});
  const msg=phase=>y.ctx.receive({from:'sol',type:'domi1',data:{phase,id:old.id}});
  msg('offer');assert.equal(y.api.accept(),false);
  assert.ok(y.api.order('sol'));const active=structuredClone(b.delivery);
  y.ctx.fail=true;sync();assert.equal(b.cash,69000);assert.deepEqual(b.pendingDeliveries,[old]);
  y.ctx.fail=false;sync();msg('yes');msg('no');
  assert.deepEqual(b.delivery,active);assert.deepEqual(b.pendingDeliveries,[]);assert.equal(b.cash,73000);
});
test('migrar return de la versión anterior y cerrar sin pago solo al recibir la decisión',()=>{
  const {x,y,b,arrive,sync}=pair();arrive();
  b.delivery.phase='return';delete b.pendingDeliveries;
  Object.assign(b,restore(b));assert.equal(b.delivery,null);assert.equal(b.pendingDeliveries.length,1);
  assert.throws(()=>restore({...b,pendingDeliveries:[...b.pendingDeliveries,...b.pendingDeliveries]}));
  assert.ok(x.api.failed());sync();sync();assert.deepEqual(b.pendingDeliveries,[]);assert.equal(b.cash,85000);
  assert.equal(y.api.withdraw(),false);
});
