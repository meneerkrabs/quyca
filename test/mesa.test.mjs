import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, restore } from '../src/game/state.js';
import { order, advance, settle, total, validMeal } from '../src/interiors/mesa.js';
import { shift, group } from '../src/interiors/service.js';

function client(id,s=fresh()) {
  return group({get mesa(){return s.mesa;},change:fn=>fn(s)},()=>id);
}

for (const n of [1,2,6]) test(`Mesa de ${n}: reparto fijo y un recibo por persona`,()=>{
  const id=crypto.randomUUID(), seats=Array.from({length:n},()=>crypto.randomUUID()), owners=seats.map((_,i)=>'p'+i);
  let sum=0;
  for(const [i,seat] of seats.entries()) {
    const s=fresh();
    s.mesa={phase:'reserva',id,seats,seat,owners};
    const room=client(owners[i],s);
    owners.forEach((from,k)=>room.receive(from,{...room.packet(),seat:seats[k]}));
    if(n>1) {
      assert.ok(!order(s,room,0));
      assert.ok(room.accept());
      owners.forEach((from,k)=>room.receive(from,{...room.packet(),seat:seats[k]}));
    }
    assert.ok(order(s,room,0));
    assert.ok(!settle(s,id,false));
    for(const phase of ['pedido','servido','comido']) assert.ok(advance(s,id,phase));
    const saved=restore(structuredClone(s));
    sum+=total(saved.mesa,false);
    assert.ok(settle(saved,id,i===1));
    const paid=restore(structuredClone(saved));
    assert.ok(!settle(paid,id,false));
    assert.equal(paid.cash,85000-9000-6000/n-(i===1?1000:0));
    assert.equal(paid.energy,100);
    assert.equal(paid.ledger.length,1);
    assert.ok(!order(paid,room,1));
  }
  assert.equal(sum,n*9000+6000);
});

test('Turno: corregir la comanda, cobrar, limpiar y recibir un solo pago',()=>{
  const s=fresh(), job=shift(1), change=fn=>fn(s);
  assert.ok(!job.step('clean',change));
  assert.ok(job.step('take',change));
  assert.ok(!job.step('0',change));
  for(const key of ['1','deliver','bill','clean']) assert.ok(job.step(key,change));
  assert.ok(!job.step('wage',()=>false));
  assert.equal(s.cash,85000);
  assert.ok(job.step('wage',change));
  assert.ok(!job.step('wage',change));
  assert.equal(s.cash,93000);
});

for(const n of [2,6,7]) test(`Seis puestos como máximo, se conserva la cuota sin anfitrión (${n})`,()=>{
  const clients=Array.from({length:n},(_,i)=>client(i?'p'+(i-1):'host'));
  const [host,...others]=clients;
  host.create();
  for(const [i,c] of others.entries()) {
    c.receive('host',host.packet());
    c.join('host');
    host.receive('p'+i,c.packet());
  }
  host.start();
  for(const c of others) c.receive('host',host.packet());
  const seated=clients.filter(c=>c.table);
  assert.equal(seated.length,Math.min(6,n));
  for(const c of seated.slice(1)) {
    c.remove('host');
    assert.deepEqual(c.table.seats,host.table.seats);
    c.receive('host',{...host.packet(),seats:[c.seat]});
    assert.deepEqual(c.table.seats,host.table.seats);
  }
});

test('Sin saldo, fichas repetidas, pedido inválido y recibo ausente',()=>{
  const id=crypto.randomUUID(), seat=crypto.randomUUID(), s=fresh();
  delete s.mesa;
  assert.equal(restore(s).mesa,null);
  assert.ok(!validMeal({phase:'reserva',id,seats:[seat,seat],seat,owners:['a','b']},[]));
  s.mesa={phase:'reserva',id,seats:[seat],seat,owners:['a']};
  const room=client('a',s);
  assert.ok(!order(s,room,8));
  s.cash=14999;
  assert.ok(!order(s,room,0));
  s.cash=15000;
  assert.ok(order(s,room,0));
  assert.throws(()=>restore({...s,mesa:{...s.mesa,phase:'pagado'}}));
  for(const phase of ['pedido','servido','comido']) assert.ok(advance(s,id,phase));
  assert.ok(!settle(s,id,true));
  assert.equal(s.cash,15000);
  assert.ok(settle(s,id,false));
  assert.equal(s.cash,0);
});

test('Un tercero no puede suplantar al organizador ni cambiar de ficha',()=>{
  const a=client('a'),b=client('b');
  a.create();b.receive('a',a.packet());b.join('a');a.receive('b',b.packet());a.start();
  b.receive('c',a.packet());
  assert.ok(!b.table);
  const fake=crypto.randomUUID();
  b.receive('a',{...a.packet(),seat:fake,seats:[fake,b.seat]});
  b.receive('a',{...a.packet(),seat:fake,seats:[fake,b.seat]});
  assert.ok(!b.table);
  b.receive('a',a.packet());
  assert.deepEqual(b.table.seats,a.table.seats);
  assert.deepEqual(b.table.owners,a.table.owners);
});
