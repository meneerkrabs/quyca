import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pairs, makeHeight, inside } from '../src/world.js';
import { makeContext } from '../src/context.js';
import { graph, point } from '../src/life/graph.js';
import { create } from '../src/modules/life.js';

const data = f => readFileSync(new URL('../data/san-andres/' + f, import.meta.url));
const osm = JSON.parse(data('osm.json'));
const land = osm.land.map(pairs);
const world = {
  roads: osm.wegen.map(r => ({ kind:r.k, width:r.w, name:r.n, line:pairs(r.p), oneway:r.o, bridge:r.b })),
  land, height:makeHeight(new Int16Array(data('hoogte.bin'))), onLand:(x,z)=>land.some(r=>inside(x,z,r)),
  places:osm.plekken, areas:osm.vlakken.map(a=>({kind:a.k, ring:pairs(a.p)})),
};
test('kruising, rijrichting en verbonden hoofdnet', () => {
  const road = {kind:'trunk',width:9};
  const g = graph([{...road,line:[[0,0],[30,0]]},{...road,line:[[15,15],[15,-15]],oneway:1}]);
  assert.equal(g.length,6);
  assert.equal(g[0].b.out.length,3);
  assert.ok(point(g[0],7).z>0);
  const all = graph(world.roads), seen = new Set([all[0].a]);
  for(const node of seen) for(const edge of node.out) seen.add(edge.b);
  const fraction = all.filter(e=>seen.has(e.a)).length/all.length;
  console.log('bereikbaar', fraction);
  assert.ok(fraction>.85);
});

// Onafhankelijke projectietest van de georiënteerde voertuigrechthoeken.
function overlapBox(a,b) {
  const x=a.x-b.x,z=a.z-b.z;
  if(x*x+z*z>64) return false;
  const cos=Math.abs(a.dx*b.dx+a.dz*b.dz), sin=Math.abs(a.dx*b.dz-a.dz*b.dx);
  for(const [u,v] of [[a,b],[b,a]]) {
    if(Math.abs(u.dx*x+u.dz*z)>=u.end+u.r+cos*(v.end+v.r)+sin*v.r) return false;
    if(Math.abs(u.dz*x-u.dx*z)>=u.r+sin*(v.end+v.r)+cos*v.r) return false;
  }
  return true;
}

test('tien minuten El Centro, kust en regen',()=>{
  const ctx=makeContext(world), life=create(ctx), times=[];
  let overlap=0,count=0,travel=0;
  for(let i=0;i<12000;i++) {
    if(i===6000) Object.assign(ctx.player,{x:808,z:-3775});
    if(i===6010) { ctx.weather.rain=.8; life.startCrabs(); }
    const before=performance.now(); life.update(.05); times.push(performance.now()-before);
    const cars=[];
    for(const a of ctx.dynamic.values()) {
      assert.ok(Number.isFinite(a.x+a.z+a.r+a.vx+a.vz));
      if(!a.edge) continue;
      const {a:o,dx,dz,road,length}=a.edge, x=a.x-o.x,z=a.z-o.z;
      const along=Math.max(0,Math.min(length,x*dx+z*dz));
      assert.ok((x-dx*along)**2+(z-dz*along)**2<=(road.width/2)**2);
      if(cars.some(b=>overlapBox(a,b))) overlap++;
      travel+=a.speed; count++; cars.push(a);
    }
    if(i===6020) assert.ok(life.near(ctx.player.x,ctx.player.z,150,'krab').length>=30);
  }
  console.log({overlap,count,speed:travel/count,mean:times.reduce((a,b)=>a+b)/times.length,p99:times.sort((a,b)=>a-b)[11880],max:times.at(-1)});
  assert.ok(count>12000*30 && overlap/count<.01 && travel/count>2);
});

test('seed, mobiel budget en hostwissel',()=>{
  const a=makeContext(world,{quality:'laag'}), b=makeContext(world,{quality:'laag'});
  const l=create(a), r=create(b);
  l.update(.05); r.update(.05);
  assert.deepEqual(l.snapshot(),r.snapshot());
  assert.equal(l.snapshot().length,15);
  b.net.host=false;
  l.update(.05); r.apply(l.snapshot()); r.update(.1);
  assert.deepEqual(l.snapshot(),r.snapshot());
  for(const o of b.dynamic.values()) assert.ok(Number.isFinite(o.x+o.z));
  const last=r.snapshot(); r.update(.1); assert.deepEqual(r.snapshot(),last);
  b.net.host=true; r.update(.05);
  assert.ok([...b.dynamic.values()].some(a=>a.edge));
});


test('helmkeuze, passagiers, bagage en herstel na een val',()=>{
  const ctx=makeContext(world), life=create(ctx);
  life.update(.05);
  const bikes=[...ctx.dynamic.values()].filter(c=>['motor','scooter'].includes(c.kind));
  assert.ok(bikes.every(c=>typeof c.helmet==='boolean'));
  const bare=bikes.filter(c=>!c.helmet).length;
  console.log({bikes:bikes.length,bare});
  assert.ok(bare/bikes.length>.35 && bare/bikes.length<.65);
  for(const n of [0,1,2]) assert.ok(bikes.some(c=>c.passengers===n));
  assert.ok(bikes.some(c=>c.armHelmet && !c.helmet));
  assert.ok(bikes.some(c=>c.groceries));
  const c=bikes[0], id='life:v'+c.id;
  ctx.bus.emit('hit',{id,speed:8}); life.update(.05);
  assert.ok(c.fall>0 && c.speed===0);
  const peer=makeContext(world); peer.net.host=false;
  const remote=create(peer); remote.apply(life.snapshot()); remote.update(.05);
  assert.deepEqual(remote.snapshot(),life.snapshot());
  assert.equal(peer.dynamic.get(id).helmet,c.helmet);
  for(let i=0;i<65;i++) life.update(.05);
  assert.equal(c.fall,0);
  for(const rate of [0,1]) {
    const local=makeContext(world); local.helmetRate=rate; create(local).update(.05);
    for(const o of local.dynamic.values()) if(o.kind==='motor'||o.kind==='scooter') assert.equal(o.helmet,!!rate);
  }
});

test('seizoen, zee, drukte en remweg',()=>{
  const ctx=makeContext(world), life=create(ctx,42);
  Object.assign(ctx.player,{x:1800,z:-5191});
  life.update(.05);
  const nearby=kind=>life.near(ctx.player.x,ctx.player.z,200,kind);
  for(const kind of ['rog','rifvis','hond','kat','kip','leguaan','pelikaan','fregatvogel']) assert.ok(nearby(kind).length,kind);
  const visitors=nearby('mens').length;
  ctx.camera.position.set(1800,4,-5191); ctx.camera.updateMatrixWorld();
  ctx.clock.hours=23; ctx.weather.rain=1;
  for(let i=0;i<20;i++) life.update(.05);
  assert.ok(nearby('mens').length<visitors);
  Object.assign(ctx.player,{x:-1507,z:1825});
  Object.assign(ctx.clock,{hours:18,month:3});
  life.update(.05);
  assert.equal(nearby('krab').length,0);
  ctx.clock.month=4;
  for(let i=0;i<20;i++) life.update(.05);
  assert.ok(nearby('krab').length>=40);
  assert.equal(nearby('bus').length,1);
  const c=nearby('scooter').find(c=>c.edge.length-c.s>12);
  Object.assign(ctx.player,{x:c.x+7*c.dx,z:c.z+7*c.dz});
  for(let i=0;i<80;i++) life.update(.05);
  assert.ok(c.speed<.4 && Math.hypot(ctx.player.x-c.x,ctx.player.z-c.z)>2);
});
test('la persona que salta de la silla no se queda sentada en la vía',()=>{
  const ctx=makeContext(world), life=create(ctx,42);
  Object.assign(ctx.player,{x:1800,z:-5191});
  life.update(.05);
  const sentado=life.near(ctx.player.x,ctx.player.z,200,'mens').find(a=>a.sit);
  assert.ok(sentado);
  Object.assign(ctx.player,{x:sentado.x+1,z:sentado.z});
  life.update(.05);
  assert.ok(!sentado.sit && sentado.pace>0);
});
