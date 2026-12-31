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
  const pending=room=>score(room.run.seed,room.run.effect).filter(e=>e.at>room.elapsed());
  assert.deepEqual(pending(a.room),pending(b.room));
  assert.ok(pending(b.room).every(e=>e.at>=16));
  const old=log.find(m=>m.data.op==='sync');
  tick(1000);
  b.room.receive({...old,data:{...old.data,ms:33000}});
  b.room.receive({...old,from:'c',data:{...old.data,ms:33000,rev:20}});
  assert.equal(b.room.elapsed(),13.8);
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
    assert.equal(b.room.elapsed(),confirmed?5.2:0);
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
