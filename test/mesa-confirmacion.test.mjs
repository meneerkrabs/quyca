import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,restore} from '../src/game/state.js';
import {group} from '../src/interiors/service.js';
import {order,advance,settle} from '../src/interiors/mesa.js';

function client(id) {
  const c={s:fresh(),fail:false,change(fn){return !c.fail && fn(c.s);},get mesa(){return c.s.mesa;}};
  c.reload=()=>{c.s=restore(structuredClone(c.s));c.room=group(c,()=>id);};
  c.reload();
  return c;
}
function start() {
  const [a,b,c]=['a','b','c'].map(client);
  a.room.create();
  for(const [id,p] of [['b',b],['c',c]]) {
    p.room.receive('a',a.room.packet());p.room.join('a');a.room.receive(id,p.room.packet());
  }
  a.room.start();
  b.room.receive('a',a.room.packet());
  return [a,b,c];
}

test('Lista parcial: ni pedido ni cobro. Recarga conserva el puesto y permite cancelar',()=>{
  const [a,b,c]=start();
  const saved=structuredClone(b.mesa);
  assert.equal(saved.phase,'reserva');
  assert.equal(c.mesa.phase,'espera');
  assert.equal(saved.seats.length,3);
  assert.ok(!order(b.s,b.room,0));
  assert.ok(!settle(b.s,saved.id,false));
  b.room.remove('a');b.reload();c.reload();
  b.room.receive('c',c.room.packet());c.room.receive('b',b.room.packet());
  assert.deepEqual(b.mesa,saved);
  assert.ok(!order(b.s,b.room,0));
  for(const p of [a,b,c]) {
    p.fail=true;assert.ok(!p.room.cancel());assert.ok(p.mesa);
    p.fail=false;assert.ok(p.room.cancel());p.reload();
    assert.equal(p.mesa,null);assert.equal(p.s.cash,85000);assert.deepEqual(p.s.ledger,[]);
  }
});

test('Solo cuentan confirmaciones guardadas del remitente y de la lista exacta',()=>{
  const [a,b,c]=start();
  c.fail=true;c.room.receive('a',a.room.packet());
  assert.equal(c.room.packet().kind,'join');
  c.fail=false;c.room.receive('a',a.room.packet());
  const saved=structuredClone(b.mesa);b.reload();
  assert.deepEqual(b.mesa,saved);
  b.room.receive('a',a.room.packet());b.room.receive('intruso',c.room.packet());
  assert.ok(!order(b.s,b.room,0));
  b.room.receive('c',{...c.room.packet(),seats:[...saved.seats].reverse()});
  assert.ok(!order(b.s,b.room,0));
  b.room.receive('c',c.room.packet());
  assert.ok(b.room.visible(b.mesa));
  assert.ok(!order(b.s,b.room,0));
  assert.ok(b.room.accept());
  assert.ok(!b.room.cancel());
  assert.equal(b.s.cash,85000);
});

test('Una cuenta compartida anterior sin prueba se puede cerrar, pero no pagar',()=>{
  const [,b]=start();
  const {id,seat,seats}=b.mesa;
  b.s.mesa={id,seat,seats,phase:'cuenta',dish:1,tip:false};
  b.reload();
  assert.ok(!settle(b.s,id,true));
  assert.ok(b.room.cancel());
  assert.equal(b.s.cash,85000);
  assert.deepEqual(b.s.ledger,[]);
});

test('Una reserva cancelada no renace por un anuncio retrasado ni por recarga',()=>{
  const [a,b,c]=start();
  const old=a.room.packet();
  c.room.receive('a',old);
  b.room.receive('c',c.room.packet());
  assert.ok(b.room.visible(b.mesa));
  assert.ok(c.room.cancel());
  assert.ok(!order(b.s,b.room,0),'No pedir con una reserva cancelada aunque el aviso siga en tránsito');
  assert.ok(b.room.accept());
  assert.ok(!order(b.s,b.room,0));
  b.room.receive('c',null);
  assert.ok(!order(b.s,b.room,0));
  b.reload();
  assert.ok(!order(b.s,b.room,0));
  assert.ok(b.room.decline());
  assert.equal(b.s.cash,85000);
  assert.deepEqual(b.s.ledger,[]);
  c.reload();c.room.receive('a',old);
  assert.equal(c.mesa,null);
  assert.ok(!order(c.s,c.room,1));
});

test('Acuerdos persistentes: nadie paga la porción de quien sale sin pedir',()=>{
  const [a,b,c]=start();
  c.room.receive('a',a.room.packet());
  const clients={a,b,c};
  function sync() {
    for (const [from,p] of Object.entries(clients)) for (const other of Object.values(clients))
      if (p!==other) other.room.receive(from,p.room.packet());
  }
  sync();
  a.fail=true;assert.ok(!a.room.accept());assert.equal(a.room.packet().phase,'reserva');a.fail=false;
  assert.ok(a.room.accept());assert.ok(b.room.accept());sync();
  assert.equal(b.mesa.accepted.length,2);
  assert.ok(!order(b.s,b.room,1));
  assert.ok(c.room.accept());
  b.fail=true;sync();assert.ok(!order(b.s,b.room,1));b.fail=false;sync();
  assert.equal(b.mesa.accepted.length,3);
  assert.ok(!c.room.cancel());
  assert.ok(c.room.decline());
  b.reload();
  assert.ok(order(b.s,b.room,0));
  assert.ok(!b.room.decline());
  for (const phase of ['pedido','servido','comido']) assert.ok(advance(b.s,b.mesa.id,phase));
  assert.ok(settle(b.s,b.mesa.id,false));
  assert.equal(b.s.cash,74000);
  assert.equal(c.s.cash,85000);assert.deepEqual(c.s.ledger,[]);
  assert.equal(a.s.cash,85000);assert.deepEqual(a.s.ledger,[]);
});
