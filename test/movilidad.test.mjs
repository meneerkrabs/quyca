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
  const events = {}, grants = [], dynamic = new Map();
  const player = { x: 0, z: 0, mode: 'voet' };
  const ctx = { world: { roads: [] }, dynamic, player, drive: {space:{wall:()=>false}},
    net: { host: false, id: 'H', send: (type, data) => grants.push(data) },
    peers: new Map([['A',player],['B',player]]),
    bus: { on: (k,f) => events[k]=f, emit() {} } };
  const fleet = traffic(ctx, Math.random, () => false, 7);
  const row = [3,7,100,0,0,0,0];
  fleet.apply([row]);
  ctx.net.host = true;
  for (const from of ['A','B']) events['net:msg']({from,type:'drive:take',data:{id:3,host:'H',token:1}});
  assert.deepEqual(grants.map(v=>v.to), ['A']);
  assert.equal(grants[0].vehicle, 'pickup');
  assert.equal(grants[0].report, false);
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
