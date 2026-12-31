import test from 'node:test';
import assert from 'node:assert/strict';
import { solar, observation, climate } from '../src/nature/climate.js';

test('San Andrés: zon bij lokale doorgang en opkomst (UTC-5)', () => {
  for (const [day, noon, altitude, sunrise, north] of [
    [80, 12.57, 77.5, 6.57, false], [172, 12.48, 79.1, 6.1, true], [355, 12.42, 54, 6.79, false],
  ]) {
    const sun = solar(day, noon);
    assert.ok(Math.abs(Math.asin(sun.y) * 180 / Math.PI - altitude) < 0.6);
    assert.equal(sun.z < 0, north);
    assert.ok(Math.abs(sun.x) < 0.02);
    const east = solar(day, sunrise);
    assert.ok(Math.abs(east.y) < 0.025 && east.x > 0.85);
  }
});

test('alleen recente, volledige waarnemingen', () => {
  const data = { time: 10000, weather_code: 95, cloud_cover: 100, precipitation: 8, wind_speed_10m: 9, wind_direction_10m: 81 };
  assert.equal(observation(data, 10001).storm, true);
  assert.equal(observation(data, 14000), null);
  assert.equal(observation(data, 5000), null);
  assert.equal(observation({ ...data, precipitation: null }, 10001), null);
});
import { readFile } from 'node:fs/promises';
import { loadWorld, inside } from '../src/world.js';
import { plantList } from '../src/nature/forest.js';

test('alle stammen en struiken buiten gebouwen, water, rijbanen en vliegveld', async t => {
  t.mock.method(globalThis, 'fetch', async path => new Response(await readFile(path)));
  const world = await loadWorld('data/san-andres/');
  const plants = plantList(world);
  assert.ok(plants.length > 10000);
  assert.equal(new Set(plants.map(p => p.kind)).size, 5);
  assert.deepEqual(plantList(world), plants);
  // Omgekeerde controle: loop over alle obstakels en zoek nabije planten.
  const rows = new Map();
  for (const p of plants) {
    const i = Math.floor(p.z / 20);
    if (!rows.has(i)) rows.set(i, []);
    rows.get(i).push(p);
    assert.ok(world.onLand(p.x, p.z));
  }
  function check(ring, margin, violates) {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    const lo = Math.min(...xs) - margin, hi = Math.max(...xs) + margin;
    for (let i = Math.floor((Math.min(...zs) - margin) / 20); i <= (Math.max(...zs) + margin) / 20; i++) {
      for (const p of rows.get(i) ?? []) if (lo <= p.x && p.x <= hi) assert.ok(!violates(p), JSON.stringify(p));
    }
  }
  for (const {ring} of [...world.buildings, ...world.areas.filter(a => ['natural=water','aeroway=aerodrome'].includes(a.kind))])
    check(ring, 0, p => inside(p.x, p.z, ring));
  for (const {line, width} of world.roads) for (let i = 1; i < line.length; i++) {
    const [x,z] = line[i-1], dx = line[i][0]-x, dz = line[i][1]-z;
    check([line[i-1], line[i]], width/2+1, p => {
      const u = Math.max(0, Math.min(1, ((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz || 1)));
      return Math.hypot(p.x-x-u*dx,p.z-z-u*dz) <= width/2+p.r;
    });
  }
  t.diagnostic(`${plants.length} planten`);
});

test('lokale klok, hostoverdracht en begrensd weerverkeer', async t => {
  const ctx = { clock:{}, weather:{rain:0,cloud:0,windDir:0,wind:0,wet:0}, net:{host:true} };
  let now = Date.UTC(2026,0,2,3,30);
  t.mock.method(Date,'now',()=>now);
  const requests = t.mock.method(globalThis,'fetch',async () => { throw Error('offline'); });
  const c = climate(ctx);
  c.setTime('real'); c.update(1);
  assert.deepEqual(ctx.clock,{day:1,hours:22.5,rate:1});
  assert.equal(ctx.weather.live,false);
  now+=899999; c.update(1);
  assert.equal(requests.mock.callCount(),1);
  now++; c.update(1);
  assert.equal(requests.mock.callCount(),2);
  ctx.net.host=false;
  ctx.clock.hours=16;
  now+=3600000; c.update(1);
  assert.equal(ctx.clock.hours,16);
  ctx.net.host=true;
  c.update(1);
  assert.equal(ctx.clock.hours,23.75);
  c.setTime('fast',5); c.update(1);
  assert.equal(ctx.clock.rate,24);
  c.setTime('fixed',6); c.update(1);
  assert.equal(ctx.clock.rate,0);
  const offline = climate({...ctx,test:true});
  offline.setWeather('live'); offline.update(1);
  assert.equal(requests.mock.callCount(),3);
});
