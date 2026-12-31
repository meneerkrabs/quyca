import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkpoint,
  createControl,
  step,
  settle,
  signal,
  verdict,
  shoulder,
  RADIUS,
  NEAR,
  STOP_TIME,
  STILL_TIME,
  COOLDOWN,
} from '../src/police/model.js';

// La isla real, en el formato de src/world.js.
const osm = JSON.parse(readFileSync(new URL('../data/san-andres/osm.json', import.meta.url), 'utf8'));
const pairs = (flat) => {
  const r = [];
  for (let i = 0; i < flat.length; i += 2) r.push([flat[i], flat[i + 1]]);
  return r;
};
const world = {
  roads: osm.wegen.map((r) => ({ id: r.id, kind: r.k, width: r.w, line: pairs(r.p) })),
  places: osm.plekken.map((p) => ({ id: p.id, kind: p.k, name: p.n, x: p.x, z: p.z })),
};
const cp = checkpoint(world);
const pose = (over = {}) => ({ x: cp.x, z: cp.z, speed: 10, vehicle: 'scooter', mode: 'voertuig', busy: false, ...over });
// Corre el control hasta que no queden eventos y devuelve todos los que ocurrieron.
function run(c, p, helmet, seconds, dt = 0.1) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) events.push(...step(c, p, helmet, cp, dt));
  return events;
}

test('puesto en la Vía Circunvalar junto al cuartel más cercano', () => {
  assert.equal(cp.road.id, 'w335813813');
  assert.equal(cp.place.kind, 'amenity=police');
  assert.ok(Math.hypot(cp.place.x - cp.x, cp.place.z - cp.z) < 10);
  // El punto está en la vía y el agente en el hombrillo derecho, a un metro y medio del asfalto.
  const line = cp.road.line;
  let onRoad = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const u = b[0] - a[0],
      v = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((cp.x - a[0]) * u + (cp.z - a[1]) * v) / (u * u + v * v)));
    onRoad = Math.min(onRoad, Math.hypot(cp.x - a[0] - t * u, cp.z - a[1] - t * v));
  }
  assert.ok(onRoad < 0.01);
  const right = { x: Math.cos(cp.yaw), z: -Math.sin(cp.yaw) };
  const dx = cp.officer.x - cp.x,
    dz = cp.officer.z - cp.z;
  assert.ok(Math.hypot(dx, dz) > cp.road.width / 2 && Math.hypot(dx, dz) < cp.road.width / 2 + 2.5);
  assert.ok(dx * right.x + dz * right.z > 0);
});

test('hombrillo derecho según el rumbo de la vía', () => {
  assert.deepEqual(shoulder(100, 50, 0, 5), { x: 105, z: 50 });
  // Rumbo oeste (yaw 90°): la derecha es el norte.
  const s = shoulder(0, 0, Math.PI / 2, 5);
  assert.ok(Math.abs(s.x) < 1e-9 && Math.abs(s.z + 5) < 1e-9);
});

test('veredicto: con casco todo en orden, la primera vez advertencia, después multa', () => {
  assert.equal(verdict(true, 0), 'ok');
  assert.equal(verdict(true, 5), 'ok');
  assert.equal(verdict(false, 0), 'warning');
  assert.equal(verdict(false, 1), 'fine');
  assert.equal(verdict(false, 40), 'fine');
});

test('a pie, en carrito, carro, taxi o con casco no hay control', () => {
  for (const vehicle of ['golfkar', 'auto', 'taxi', 'voet'])
    assert.deepEqual(run(createControl(), pose({ vehicle }), false, 3), [], vehicle);
  assert.deepEqual(run(createControl(), pose({ mode: 'voet' }), false, 3), []);
  assert.deepEqual(run(createControl(), pose({ busy: 'water' }), false, 3), []);
  assert.deepEqual(run(createControl(), pose(), true, 3), []);
});

test('pasar sin casco: señal, y al detenerse se abre el control', () => {
  const c = createControl();
  assert.deepEqual(run(c, pose({ x: cp.x + RADIUS + 1 }), false, 1), []);
  assert.deepEqual(run(c, pose({ speed: 2 }), false, 1), []);
  assert.deepEqual(step(c, pose(), false, cp, 0.1), ['signal']);
  assert.equal(c.phase, 'signal');
  assert.ok(c.wave > 0);
  assert.deepEqual(step(c, pose({ speed: 0.4 }), false, cp, 0.1), ['talk']);
  assert.equal(c.phase, 'talk');
  assert.equal(c.wave, 0);
  settle(c);
  assert.equal(c.cooldown, COOLDOWN);
});

test('pasar sin parar: multa por correo después de seis segundos y enfriamiento', () => {
  const c = createControl();
  step(c, pose(), false, cp, 0.1);
  assert.deepEqual(run(c, pose(), false, STOP_TIME - 0.5), []);
  assert.deepEqual(run(c, pose(), false, 1.5), ['escape']);
  assert.equal(c.phase, 'idle');
  assert.ok(c.cooldown > COOLDOWN - 2);
  // Durante el enfriamiento no hay un segundo control; después sí.
  assert.deepEqual(run(c, pose(), false, c.cooldown - 0.5), []);
  assert.deepEqual(run(c, pose(), false, 1), ['signal']);
});

test('irse sin mostrar los papeles también es multa; irse después del resultado no', () => {
  const c = createControl();
  signal(c, pose());
  step(c, pose({ speed: 0 }), false, cp, 0.1);
  assert.equal(c.phase, 'talk');
  assert.deepEqual(step(c, pose(), false, cp, 0.1), ['escape']);
  signal(c, pose());
  step(c, pose({ speed: 0 }), false, cp, 0.1);
  c.phase = 'result';
  assert.deepEqual(step(c, pose(), false, cp, 0.1), ['end']);
  assert.deepEqual(step(c, pose({ x: cp.x + 200, speed: 0 }), false, cp, 0.1), []);
});

test('con casco, parado cerca: saludo amistoso y nunca señal', () => {
  const c = createControl();
  assert.deepEqual(run(c, pose(), true, 5), []);
  const still = pose({ x: cp.x + NEAR - 1, speed: 0 });
  assert.deepEqual(run(c, still, true, STILL_TIME - 0.2), []);
  assert.deepEqual(step(c, still, true, cp, 0.3), ['greet']);
  assert.equal(c.phase, 'result');
  assert.ok(c.wave > 0);
  // Lejos del puesto no hay saludo.
  const d = createControl();
  assert.deepEqual(run(d, pose({ x: cp.x + NEAR + 2, speed: 0 }), true, 5), []);
});

test('control a petición solo en dos ruedas sin casco', () => {
  const c = createControl();
  assert.equal(signal(c, pose({ vehicle: 'golfkar' })), false);
  assert.equal(signal(c, pose({ mode: 'voet' })), false);
  assert.equal(signal(c, pose()), true);
  assert.equal(c.phase, 'signal');
  assert.equal(signal(c, pose()), false);
});
