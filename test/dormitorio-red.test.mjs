import test from 'node:test';
import assert from 'node:assert/strict';
import { shared } from '../src/interiors/shared.js';
import { score } from '../src/interiors/dormitory.js';
import { valid } from '../src/net/protocol.js';

function group() {
  const clients={}, log=[];
  let time=0;
  for(const id of ['a','b','c']) {
    const peers=new Map(['a','b','c'].filter(k=>k!==id).map(k=>[k,{}]));
    const net={id,send:()=>assert.fail('difusión pública'),direct(to,type,data) {
      assert.ok(valid(['m',type,data]));
      assert.ok(!['x','z','yaw','stay','key','choice','name','hotel','unit'].some(k=>k in data));
      log.push({from:id,to,type,data});
      clients[to].room.receive(log.at(-1));
    }};
    const client=clients[id]={peers,net,key:id!=='c'};
    client.room=shared(client,()=>client.key,()=>time);
  }
  return {...clients,log,tick(ms){time+=ms;for(const c of Object.values(clients)) c.room.update();}};
}
test('Dos admisiones, incorporación tardía y salida sin datos al tercero',()=>{
  const {a,b,c,tick,log}=group();
  a.room.start(123,'move'); tick(12800);
  a.room.invite('b');
  assert.ok(!b.room.run);
  assert.equal(log.length,1);
  b.room.join('a');
  assert.equal(b.room.elapsed(),12.8);
  assert.equal(b.room.due(),null,'No se repiten las bolsas al entrar tarde');
  const pending=room=>score(room.run.seed,room.run.effect).filter(e=>e.at>room.elapsed());
  assert.deepEqual(pending(a.room),pending(b.room));
  assert.ok(pending(b.room).every(e=>e.at>=16));
  const old=log.find(m=>m.data.op==='sync');
  tick(1000);
  b.room.receive({...old,data:{...old.data,ms:33000}});
  b.room.receive({...old,from:'c',data:{...old.data,ms:33000,rev:20}});
  assert.equal(b.room.elapsed(),13.8);
  tick(2500);
  assert.equal(b.room.due()?.at,16);
  b.key=false; tick(10);
  assert.equal(a.room.guests.size,0);
  const n=log.length;
  tick(2000); assert.equal(log.length,n);
  assert.ok(!log.some(m=>m.to==='c'));
  assert.ok(!c.room.run);
  a.room.receive(log[1]);
  assert.equal(a.room.guests.size,0);
});
test('Pérdida del organizador antes y después de recibir la primera función',()=>{
  for(const confirmed of [false,true]) {
    const {a,b,tick}=group();
    a.room.invite('b'); b.room.join('a');
    if(confirmed) a.room.start(45,'strips');
    b.peers.delete('a'); tick(5200);
    assert.ok(!b.room.host);
    if(!confirmed) b.room.start(12,'');
    assert.equal(b.room.run.seed,confirmed?45:12);
    assert.equal(b.room.elapsed(),confirmed?3.2:0);
  }
});
test('Silencio, otra sala, mensajes viejos y visita sin llave',()=>{
  const {a,b,c,log,tick}=group();
  a.room.invite('c'); c.room.join('a');
  assert.equal(log.length,1);
  a.room.invite('b'); tick(16000); b.room.join('a');
  assert.ok(!b.room.host);
  a.room.invite('b'); b.room.join('a');
  const old=log.find(m=>m.data.op==='sync');
  a.net.direct=()=>assert.fail('otra sala');
  tick(5000);
  assert.ok(!b.room.host && a.room.closed);
  b.room.receive({...old,data:{...old.data,rev:2,seed:1,effect:'',ms:30}});
  assert.ok(!b.room.run);
});

test('Entrada antes de las bolsas: compensar la primera respuesta aunque no llegue la segunda',()=>{
  let time=0;
  const queue=[];
  function client(id,other,offset) {
    const peers=new Map([[other,{}]]);
    const net={id,direct(to,type,data){queue.push({from:id,to,type,data});}};
    return shared({peers,net},()=>true,()=>time+offset);
  }
  const a=client('a','b',17000), b=client('b','a',60000);
  a.start(2,''); time=10640;
  a.invite('b'); time+=360; b.receive(queue.shift());
  b.join('a'); time+=90; a.receive(queue.shift());
  time+=360; b.receive(queue.shift());
  assert.equal(b.due(),null);
  // El desfase restante es la mitad de la asimetría, no toda la latencia de bajada.
  assert.equal(Math.round((a.elapsed()-b.elapsed())*1000),135);
  time=12080; a.close();
  time=12135; assert.equal(b.due()?.id,'2:12');
  time=16135; b.update(); assert.equal(b.due()?.id,'2:16');
});

test('Tres relojes: inicio futuro, salto de reloj, duplicados, orden inverso y caída',()=>{
  const queue=[], clocks={a:300,b:87000,c:23000}, rooms={};
  for(const id of Object.keys(clocks)) {
    const peers=new Map(Object.keys(clocks).filter(k=>k!==id).map(k=>[k,{}]));
    const net={id,direct(to,type,data){queue.push({from:id,to,type,data});}};
    rooms[id]=shared({peers,net},()=>true,()=>clocks[id]);
  }
  const deliver=()=>{for(const m of queue.splice(0).reverse()) rooms[m.to].receive(m);};
  const {a,b,c}=rooms;
  for(const id of ['b','c']) a.invite(id);
  deliver(); b.join('a'); c.join('a'); deliver(); deliver(); deliver();
  a.start(2,'');
  assert.ok(a.elapsed()<0);
  clocks.b+=1100; clocks.c+=700; deliver();
  assert.equal(b.due(),null);
  const heard={a:[],b:[],c:[]};
  function collect() {
    for(const id of Object.keys(rooms)) {
      const event=rooms[id].due();
      if(event) heard[id].push(event.id);
      assert.equal(rooms[id].due(),null);
    }
  }
  for(let n=0;n<49;n++) {
    for(const id in clocks) clocks[id]+=1000;
    if(n===10) clocks.a+=1900;
    if(n<15) { a.update(); if(n%2) { queue.push(...queue); deliver(); deliver(); } }
    b.update(); c.update(); collect();
  }
  const ids=score(2,'').map(e=>e.id);
  for(const events of Object.values(heard)) assert.deepEqual(events,ids);
  assert.ok(!b.host && !c.host);
});
