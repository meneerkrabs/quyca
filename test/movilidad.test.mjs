import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles, step } from '../src/drive/physics.js';
import { valid } from '../src/net/protocol.js';

test('tres manejos distintos y poses de red válidas', () => {
  const speeds = new Set();
  for (const vehicle of ['suv', 'pickup', 'golfkar-lang']) {
    assert.ok(profiles[vehicle]);
    const p = { vehicle, speed: 0, steer: 0, yaw: 0 };
    for (let i = 0; i < 120; i++) step(p, { throttle: 1, steer: .5 }, {});
    assert.ok(p.yaw < 0 && p.speed > 0);
    speeds.add(p.speed);
    assert.ok(valid(['p', [0,0,0,0], p.speed, vehicle, 'voertuig', 'Ana', 1]));
  }
  assert.equal(speeds.size, 3);
});
import { traffic } from '../src/life/traffic.js';
import * as access from '../src/life/access.js';

test('dos solicitudes simultáneas, un conductor, sin duplicar al cambiar de anfitrión', () => {
  const events = {}, grants = [], messages = [], dynamic = new Map();
  const player = { x: 0, z: 0, mode: 'voet' };
  const ctx = { world: { roads: [] }, dynamic, player, drive: {space:{wall:()=>false}},
    net: { host: false, id: 'H', send(type,data) { messages.push({type,data}); if(type==='drive:offer') grants.push(data); } },
    peers: new Map([['A',player],['B',player]]),
    bus: { on: (k,f) => events[k]=f, emit() {} } };
  const fleet = traffic(ctx, Math.random, () => false, 7);
  const row = [3,7,100,0,0,0,0];
  fleet.apply([row]);
  ctx.net.host = true;
  for (const from of ['A','B']) events['net:msg']({from,type:'drive:reserve',data:{id:3,host:'H',token:1,to:from,taxi:false}});
  assert.deepEqual(messages.map(m=>m.type),['drive:hold','drive:deny']);
  for (const from of ['A','B']) events['net:msg']({from,type:'drive:ready',data:messages[0].data});
  assert.deepEqual(grants.map(v=>v.to), ['A']);
  assert.equal(grants[0].vehicle, 'pickup');
  assert.equal(grants[0].report, false);
  assert.equal(dynamic.size, 1);
  events['net:msg']({from:'B',type:'drive:confirm',data:grants[0]});
  assert.equal(dynamic.size, 1);
  events['net:msg']({from:'A',type:'drive:confirm',data:grants[0]});
  assert.equal(dynamic.size, 0);
  fleet.update(.1, []);
  assert.deepEqual(fleet.snapshot(), []);
});

test('solo un peatón cercano con línea de visión puede informar', () => {
  const p = {x:0,z:0}, a = {x:8,z:0,kind:'mens'};
  assert.ok(access.witness(p,[a],()=>false));
  assert.ok(!access.witness(p,[a],x=>x>4));
  assert.ok(!access.witness(p,[{...a,x:90},{...a,kind:'hond'}],()=>false));
  for (const c of [{type:9},{type:1,speed:3},{type:1,x:8}])
    assert.ok(!access.available({...p,speed:0,...c},{...p,mode:'voet'}));
});
import { fresh, restore } from '../src/game/state.js';

test('el alquiler no sustituye la moto y admite partidas anteriores', () => {
  const old = fresh();
  delete old.rental;
  assert.equal(restore(old).rental,'');
  assert.equal(restore({...old,ride:'motor',rental:'pickup'}).rental,'pickup');
  assert.throws(()=>restore({...old,rental:'bus'}));
});
test('dos clientes piden el mismo carro antes del recibo; el relevo conserva al resto', () => {
  const queue = [], group = new Map(), owners = [];
  function join(id) {
    const events = {}, p = {mode:'voet',x:1,z:1};
    const ctx = {player:p, world:{roads:[{kind:'residential',width:6,line:[[0,-40],[0,40]]}]},
      dynamic:new Map(), peers:new Map(), net:{id,host:false,hostId:'H',send(type,data){queue.push({from:id,type,data});}},
      drive:{space:{wall:()=>false},start(kind,car){owners.push([id,kind,car.vehicle]); return true;}},
      bus:{on(k,f){events[k]=f;},emit(){}}};
    const fleet = traffic(ctx,()=>.5,()=>false,1);
    fleet.apply([[21,7,150,100,0,0,314],[22,8,150,2300,0,0,314]]);
    group.set(id,{ctx,fleet,receive:events['net:msg']});
    return group.get(id);
  }
  const h = join('H'), a = join('A'), b = join('B');
  h.ctx.net.host=true;
  for (const client of [a,b]) {
    h.ctx.peers.set(client.ctx.net.id,client.ctx.player);
    client.fleet.take(client.fleet.cars[0]);
  }
  while (queue.length) {
    const msg = queue.shift();
    for (const [id,client] of group) if (id !== msg.from) client.receive(msg);
  }
  assert.deepEqual(owners,[['A','theft','suv']]);
  for (const {fleet} of group.values()) assert.deepEqual(fleet.cars.map(c=>c.id),[22]);
  group.delete('H');
  b.ctx.net.host=true;
  b.fleet.update(.05,[]);
  a.fleet.apply(b.fleet.snapshot());
  for (const {fleet} of group.values()) {
    assert.equal(fleet.cars.filter(c=>c.id===22).length,1);
    assert.ok(!fleet.cars.some(c=>c.id===21));
  }
});