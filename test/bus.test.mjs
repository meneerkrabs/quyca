import test from 'node:test';
import assert from 'node:assert/strict';
import { walk, inside, nearestSeat, toWorld, heading, SEATS, DOOR } from '../src/bus/model.js';
import { line, stopAhead } from '../src/life/traffic.js';
import { valid } from '../src/net/protocol.js';

const ring = { id: 'w1', kind: 'trunk', width: 9, name: 'Vía Circunvalar', oneway: 0, bridge: false, surface: '',
  line: Array.from({ length: 51 }, (_, i) => [i * 100, 0]) };

test('el pasillo limita el movimiento y desliza por las paredes', () => {
  assert.ok(inside({ x: 0, z: 0 }));
  assert.ok(inside({ x: -0.95, z: 1.5 }) && !inside(DOOR));
  assert.ok(!inside({ x: 0.9, z: 0 }));
  assert.ok(!inside({ x: -0.5, z: 0.5 }));
  const a = walk({ x: 0, z: 0 }, 0, -5);
  assert.equal(a.z, -3.4);
  const b = walk({ x: -0.49, z: 1.2 }, 0, -0.5);
  assert.deepEqual(b, { x: -0.49, z: 1 }, 'el vestíbulo termina donde empieza el pasillo');
  assert.deepEqual(walk({ x: -0.49, z: 1 }, 0.3, -0.3), { x: -0.19, z: 0.7 });
  assert.deepEqual(walk({ x: 0.1, z: 0.2 }, 0.6, 0), { x: 0.33, z: 0.2 }, 'se desliza a lo largo de los asientos');
  assert.equal(nearestSeat({ x: 0.2, z: 1.5 }).z, 1.48);
  assert.equal(nearestSeat({ x: -0.2, z: 1.5 }), undefined);
  assert.ok(!SEATS.some((s) => s.x < 0 && s.z === 1.48));
  assert.equal(SEATS.length, 12);
});

test('coordenadas del bus al mundo en los dos sentidos', () => {
  const north = { x: 10, z: 20, dx: 0, dz: -1 };
  const a = toWorld(north, { x: 0.5, z: 2 });
  assert.deepEqual([a.x, a.z], [9.5, 18]);
  assert.equal(a.yaw, 0);
  const south = { x: 10, z: 20, dx: 0, dz: 1 };
  const b = toWorld(south, { x: 0.5, z: 2 }, Math.PI);
  assert.deepEqual([Math.round(b.x * 10) / 10, Math.round(b.z * 10) / 10], [10.5, 22]);
  assert.ok(Math.abs(Math.sin(b.yaw)) < 1e-9 && Math.cos(b.yaw) === 1);
  const west = heading(Math.PI / 2);
  assert.ok(Math.abs(west.x + 1) < 1e-12 && Math.abs(west.z) < 1e-12);
});

test('las paradas se sirven a la derecha del sentido y se rellenan huecos largos con estimadas', () => {
  const world = { roads: [ring], stops: [{ id: 'a', x: 500, z: 6 }, { id: 'b', x: 700, z: -7 }] };
  const l = line(world);
  assert.equal(l.length, 5000);
  assert.deepEqual(l.served[1].filter((s) => !s.estimated).map((s) => s.id), ['a']);
  assert.deepEqual(l.served[-1].filter((s) => !s.estimated).map((s) => s.id), ['b']);
  assert.ok(l.served[1].length > 2 && l.served[1].every((s) => s.estimated || s.id === 'a'));
  const east = stopAhead(l, { x: 450, z: 0, dx: 1, dz: 0 });
  assert.equal(east.stop.id, 'a');
  assert.equal(Math.round(east.d), 50);
  const west = stopAhead(l, { x: 4500, z: 0, dx: -1, dz: 0 });
  assert.ok(west.d === 800 && west.stop.estimated, JSON.stringify(west));
  assert.equal(stopAhead(l, { x: 450, z: 0, dx: -1, dz: 0 }), null);
  assert.equal(stopAhead(l, { x: 4999, z: 0, dx: 1, dz: 0 }), null);
});

test('un pasajero del bus viaja por la red como posición normal', () => {
  const pose = ['p', [12.3, 0.6, -40, 3.1], 0, 'bus', 'buszit', 'Ana', 5];
  assert.ok(valid(pose));
  assert.ok(valid([...pose.slice(0, 4), 'bus', 'Ana', 5]));
  assert.ok(!valid(['p', [12.3, 0.6, -40, 3.1], 0, 'bus', 'voertuig', 'Ana', 5]));
  assert.ok(!valid(['p', [12.3, 0.6, -40, 3.1], 0, 'voet', 'buszit', 'Ana', 5]));
});
