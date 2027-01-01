import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inside, pairs } from '../src/world.js';
import { step, profiles, DT } from '../src/drive/physics.js';

function accelerate(vehicle, seconds, env = {}) {
  const p = { vehicle, speed: 0, yaw: 0, steer: 0 };
  for (let i = 0; i < seconds / DT; i++) step(p, { throttle: 1 }, env);
  return p;
}

test('snelheden, helling, ondergrond, regen, handrem en bocht', () => {
  const cart = accelerate('golfkar', 20);
  assert.ok(Math.abs(cart.speed * 3.6 - 30) < 1);
  for (const type of ['motor', 'scooter', 'auto', 'taxi']) {
    assert.ok(accelerate(type, 20).speed > cart.speed);
  }
  for (const env of [{ grade: .15 }, { wet: 1 }, { surface: 'grass' }, { surface: 'sand' }]) {
    assert.ok(accelerate('auto', 2, env).speed < accelerate('auto', 2).speed);
  }
  for (let i = 0; i < 120; i++) step(cart, { handbrake: true, steer: 1 }, {});
  assert.ok(cart.yaw < 0);
  assert.equal(cart.speed, 0);
});
import { makeSpace } from '../src/drive/space.js';
const data = name => JSON.parse(readFileSync(new URL(`../data/san-andres/${name}.json`, import.meta.url)));
const buildings = data('gebouwen').gebouwen.map(([levels, ...xy], id) => ({ id, ring: pairs(xy) }));
const world = { buildings, onLand: () => true, roads: [], areas: [] };

test('600 aanrijdingen uit willekeurige richtingen op San Andrés', () => {
  assert.equal(buildings.length, 20595);
  const space = makeSpace(world, new Map());
  let seed = 31337;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32;
  let hits = 0;
  for (let i = 0; i < 5000 && hits < 600; i++) {
    const { ring } = buildings[Math.floor(rand() * buildings.length)];
    const yaw = rand() * 2 * Math.PI, dx = 22 * Math.sin(yaw), dz = 22 * Math.cos(yaw);
    const p = { x: ring[0][0] + dx / 2, z: ring[0][1] + dz / 2, vehicle: 'auto', yaw };
    if (!space.free(p)) continue;
    const hit = space.move(p, -dx, -dz);
    assert.equal(hit?.kind, 'building');
    assert.ok(space.free(p));
    assert.ok(!buildings.some(b => inside(p.x, p.z, b.ring)));
    hits++;
  }
  assert.equal(hits, 600);
});

test('langs muur glijden, achteruit loskomen en dynamisch obstakel', () => {
  const dynamic = new Map();
  const space = makeSpace({ ...world, buildings: [{ id: 42, ring: [[0,-8],[2,-8],[2,8],[0,8]] }] }, dynamic);
  const p = { vehicle: 'voet', x: -2, z: 0, yaw: 0 };
  assert.equal(space.move(p, 5, 4).id, 42);
  assert.ok(p.z > 3.9 && p.x < 0);
  dynamic.set(8, { x: -4, z: 4, r: 1, kind: 'bus' });
  assert.equal(space.move(p, -8, 0).id, 8);
  assert.ok(p.x < -2 && p.x > -3);
});

test('kust stopt de speler, brug en landingsbaan blijven toegankelijk', () => {
  const road = { kind: 'runway', width: 4, line: [[-7, 0], [6, 0]] };
  const space = makeSpace({ ...world, buildings: [], onLand: x => x < 0,
    roads: [road, { ...road, line: [[-7, 6], [7, 6]], kind: 'path', bridge: true }] }, new Map());
  const p = { vehicle: 'voet', x: -2, z: -5, yaw: 0 };
  assert.equal(space.move(p, 5, 0).kind, 'sea');
  assert.ok(p.x < 0);
  for (const z of [0, 6]) {
    Object.assign(p, { x: -2, z });
    space.move(p, 5, 0);
    assert.ok(p.x > 2.9);
  }
});
import { makeContext } from '../src/context.js';
import { controller } from '../src/drive/control.js';
function shore() {
  const ctx = makeContext({ ...world, buildings: [], height: () => 1, onLand: (x, z) => z > 0,
    roads: [{ kind: 'trunk', width: 6, line: [[0,10],[0,8],[0,6],[0,4]] }] });
  const drive = controller(ctx);
  ctx.bus.emit('vehicle', { vehicle: 'voet' });
  ctx.bus.emit('teleport', { x: 0, z: .1, yaw: 0 });
  ctx.input.throttle = 1;
  return { ctx, drive };
}

test('water neemt in dezelfde stap over, blokkeert wijzigingen en geeft te voet terug', () => {
  const { ctx, drive } = shore();
  ctx.bus.on('water:enter', ({ x, z }) => Object.assign(ctx.player, { busy: 'water', mode: 'zwem', x, z }));
  drive.update(.5);
  assert.equal(ctx.player.busy, 'water');
  assert.ok(ctx.player.z <= 0);
  const saved = structuredClone(ctx.player);
  ctx.bus.emit('teleport', { x: 4, z: 5, yaw: 1 });
  ctx.bus.emit('vehicle', { vehicle: 'motor' });
  drive.update(1);
  assert.deepEqual(ctx.player, saved);
  Object.assign(ctx.player, { busy: false, mode: 'voet', z: 5, speed: 0 });
  ctx.input.throttle = 0;
  drive.update(.1);
  assert.equal(ctx.player.z, 5);
  ctx.bus.emit('teleport', { x: 2, z: 3, yaw: 1 });
  assert.equal(ctx.player.z, 3);
});

test('zonder watermodule blijft een wandelaar op de kant', () => {
  const { ctx, drive } = shore();
  drive.update(.25);
  assert.ok(ctx.player.z > 0);
});
import { follow } from '../src/drive/camera.js';
test('camera trekt vóór een muur en blijft boven een talud', () => {
  const ctx = makeContext({ ...world, height: (x, z) => z > 4 ? 8 : 0,
    roads: [{ kind: 'trunk', line: [[0,1],[0,0],[0,-1],[0,-2]], width: 6 }],
    buildings: [{ id: 1, ring: [[-1,2],[1,2],[1,3],[-1,3]] }] });
  const space = makeSpace(ctx.world, ctx.dynamic), camera = follow(ctx, space);
  camera(.1);
  assert.ok(ctx.camera.position.z > 0 && ctx.camera.position.z < 2);
  ctx.player.x = 8;
  for (let i = 0; i < 120; i++) camera(1 / 60);
  assert.ok(ctx.camera.position.z > 3 && ctx.camera.position.z <= 4);
});

test('de camera stijgt voor een bus, nauwelijks voor een auto en niet voor een voetganger', () => {
  const angle = (kind, r) => {
    const ctx = makeContext({ ...world, height: () => 0, buildings: [], roads: [{ kind: 'trunk', line: [[0,1],[0,0],[0,-1],[0,-2]], width: 6 }] });
    const p = Object.assign(ctx.player, { x: 0, y: 0, z: 0, yaw: 0, vehicle: 'golfkar', mode: 'voertuig' });
    const camera = follow(ctx, makeSpace(ctx.world, new Map()));
    if (kind) ctx.dynamic.set('x', { kind, r, x: 0, z: 5 });
    for (let i = 0; i < 180; i++) camera(1 / 60);
    return Math.atan2(ctx.camera.position.y - 1, ctx.camera.position.z - p.z);
  };
  const free = angle();
  assert.equal(angle('mens', .34), free);
  assert.ok(angle('auto', .88) - free > .05 && angle('auto', .88) - free < .15);
  assert.ok(angle('bus', 1.06) - free > .38);
});

test('detrás de un vehículo lento se sigue a su velocidad; de frente se para', () => {
  const run = vz => {
    const ctx = makeContext({ ...world, height: () => 1, buildings: [], roads: [{ kind: 'trunk', line: [[0,200],[0,60],[0,-60],[0,-200]], width: 9 }] });
    const drive = controller(ctx), p = ctx.player;
    Object.assign(p, { x: 0, z: 0, yaw: 0, speed: 6, steer: 0, mode: 'voertuig', vehicle: 'golfkar' });
    const moto = { kind: 'scooter', x: 0, z: -6, vx: 0, vz, r: .4 };
    ctx.dynamic.set('m', moto);
    Object.assign(ctx.input, { throttle: 1, brake: 0, steer: 0 });
    let low = Infinity, touched = false;
    ctx.bus.on('hit', () => { touched = true; });
    for (let i = 0; i < 180; i++) { moto.z += vz / 60; drive.update(1 / 60); if (touched) low = Math.min(low, p.speed); }
    return { low, touched };
  };
  const behind = run(-1.5), front = run(1);
  assert.ok(behind.touched && behind.low > 1.2, JSON.stringify(behind));
  assert.ok(front.touched && front.low < .1, JSON.stringify(front));
});
test('aves y peces no frenan un vehículo', () => {
  for (const flag of ['air', 'water']) {
    const space = makeSpace({ ...world, buildings: [] }, new Map([['a', { kind: 'x', [flag]: true, x: 0, z: -2, r: .45 }]]));
    assert.equal(space.contact({ vehicle: 'auto', x: 0, z: 0, yaw: 0 }, 0, -2)?.kind, undefined);
  }
});
test('ningún edificio invade la calzada de San Andrés', () => {
  const osm = data('osm'), geb = data('gebouwen');
  const roads = osm.wegen.filter(r => !['footway','path','pedestrian','steps','track','runway','taxiway'].includes(r.k));
  const space = makeSpace({ roads: [], areas: [], onLand: () => true, height: () => 1,
    buildings: geb.gebouwen.map((b, id) => ({ id, ring: pairs(b.slice(1)) })) }, new Map());
  let bad = 0, total = 0;
  for (const r of roads) { const line = pairs(r.p);
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i-1], line[i]], n = Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1]) / 4);
      for (let k = 0; k < n; k++) { total++; if (space.wall(a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n, r.w / 2)) bad++; } } }
  assert.ok(total > 30000);
  assert.equal(bad, 0);
});

test('vaste stappen, geparkeerde wagen en rennen', () => {
  const a = shore(), b = shore();
  for (const { ctx } of [a, b]) {
    ctx.bus.emit('teleport', { x: 2, z: 20, yaw: 0 });
    ctx.input.run = true;
  }
  a.drive.update(1);
  for (let i = 0; i < 60; i++) b.drive.update(1 / 60);
  assert.deepEqual(a.ctx.player, b.ctx.player);
  assert.ok(a.ctx.player.z < 17);
  assert.equal(a.drive.parked.z, 8);
});

test('hit-event en loskomen na overlap met bewegend verkeer', () => {
  const { ctx, drive } = shore();
  ctx.bus.emit('teleport', { x: 1, z: 9, yaw: 0 });
  const hits = [];
  ctx.bus.on('hit', h => hits.push(h));
  ctx.dynamic.set('b', { kind: 'bus', x: 1, z: 7, r: 1 });
  drive.update(1);
  assert.equal(hits[0].id, 'b');
  assert.equal(hits[0].kind, 'bus');
  assert.ok(hits[0].speed > 0);
  ctx.dynamic.get('b').z = 7.3;
  Object.assign(ctx.input, { throttle: 0, brake: 1 });
  drive.update(1);
  assert.ok(ctx.player.z > 9);
});
test('start op rechterstrook van Circunvalar, vrije uitloop en wegdek', () => {
  const osm = data('osm');
  const roads = osm.wegen.map(r => ({ name: r.n, width: r.w, line: pairs(r.p), kind: r.k, surface: r.s, bridge: !!r.b, oneway: r.o }));
  const land = osm.land.map(pairs);
  const map = { ...world, roads, land, height: () => 0,
    areas: [{ kind: 'natural=beach', ring: [[6000,0],[6010,0],[6010,10],[6000,10]] }] };
  const space = makeSpace(map, new Map());
  const p = { vehicle: 'golfkar', x: 0, z: 0 };
  Object.assign(p, space.nearest(p, true));
  const road = space.at(p.x, p.z);
  assert.match(road.name, /Circunvalar/);
  assert.equal(space.surface(p.x, p.z), road.surface || 'asphalt');
  assert.equal(space.surface(6003, 3), 'sand');
  assert.equal(space.surface(6012, 3), 'grass');
  const center = space.nearest(p);
  assert.ok(Math.abs((p.x - center.x) * Math.cos(p.yaw) - (p.z - center.z) * Math.sin(p.yaw) - road.width / 4) < .01);
  assert.ok(land.some(r => inside(p.x, p.z, r)));
  assert.equal(space.move(p, -32 * Math.sin(p.yaw), -32 * Math.cos(p.yaw)), undefined);
});

test('een boomstam houdt het voertuig tegen', () => {
  const world = { roads: [], areas: [], buildings: [], height: () => 1, onLand: () => true };
  const space = makeSpace(world, new Map(), [{ x: 0, z: -10, r: .3 }]);
  const p = { x: 0, z: 0, yaw: 0, vehicle: 'golfkar' };
  assert.equal(space.move(p, 0, -20)?.kind, 'tree');
  assert.ok(p.z > -10);
  assert.ok(!space.wall(0, -10, .5));
});

test('wie klem zit krijgt één tip en geen herhaling', () => {
  let tips = 0;
  // Overal zee, dus geen enkele beweging lukt.
  const ctx = {
    world: { roads: [], areas: [], buildings: [], height: () => 1, onLand: () => false },
    dynamic: new Map(), weather: { wet: 0 }, input: { throttle: 1, brake: 0, steer: 0 }, t: a => a,
    player: { x: 0, y: 1, z: 0, yaw: 0, speed: 0, mode: 'voertuig', vehicle: 'golfkar', busy: false },
    bus: { on() {}, emit(type) { tips += type === 'notify'; } },
  };
  const drive = controller(ctx);
  for (let i = 0; i < 600; i++) { ctx.player.speed = 0; drive.update(1 / 60); }
  assert.equal(tips, 1);
});

test('je rijdt het ondiepe water in, de motor slaat af en lopend ga je zwemmen', () => {
  const events = [];
  const ring = [[-400, 0], [400, 0], [400, 400], [-400, 400]];
  const ctx = makeContext({ ...world, buildings: [], land: [ring], height: () => 1,
    onLand: (x, z) => z > 0 && z < 400 && Math.abs(x) < 400,
    roads: [{ kind: 'trunk', width: 6, line: [[0, 60], [0, 40], [0, 25], [0, 10]] }] });
  const emit = ctx.bus.emit.bind(ctx.bus);
  ctx.bus.emit = (type, e) => { events.push(type); return emit(type, e); };
  const drive = controller(ctx), p = ctx.player;
  Object.assign(p, { x: 0, z: 5, yaw: 0, speed: 0, vehicle: 'golfkar', mode: 'voertuig' });
  ctx.input.throttle = 1;
  for (let i = 0; i < 600 && p.mode === 'voertuig'; i++) drive.update(1 / 60);
  assert.equal(p.mode, 'voet');
  assert.ok(p.z < -2 && p.z > -8 && p.y < -.3, JSON.stringify(p));
  assert.ok(events.includes('exit') && !events.includes('water:enter'));
  assert.ok(drive.parked.z < 0);
  for (let i = 0; i < 900; i++) drive.update(1 / 60);
  assert.ok(events.includes('water:enter'));
  assert.ok(p.z >= -12.1);
  assert.ok(drive.parked.z > 0, 'voertuig staat weer op de weg');
});

test('una lagartija no detiene a nadie, un perro sí', () => {
  const space = makeSpace({ ...world, buildings: [] }, new Map([['a', { kind: 'lobito', small: true, x: 0, z: -2, r: .075 }]]));
  const p = { x: 0, z: 0, yaw: 0, vehicle: 'scooter' };
  assert.equal(space.move(p, 0, -3), undefined);
  assert.ok(Math.abs(p.z + 3) < 1e-9);
  const dog = makeSpace({ ...world, buildings: [] }, new Map([['a', { kind: 'hond', x: 0, z: -2, r: .26 }]]));
  assert.equal(dog.move({ x: 0, z: 0, yaw: 0, vehicle: 'scooter' }, 0, -3)?.kind, 'hond');
});
