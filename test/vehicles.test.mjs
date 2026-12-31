import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { vehicles } from '../src/models/vehicles.js';

const kinds = ['scooter', 'motor', 'golfkar', 'golfkar-lang', 'taxi', 'auto', 'suv', 'bus', 'pickup'];
test('wagenpark: stoelen, LOD, budget, lege volgende frame', async () => {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  const fleet = await vehicles({ scene, camera, THREE }, 15);
  assert.equal(fleet.seats('golfkar-lang').length, 6);
  assert.equal(fleet.seats('scooter')[0].clip, 'ride');
  let last = Infinity;
  for (const z of [0, 45, 120]) {
    for (let i = 0; i < 16; i++)
      fleet.add({ kind: kinds[i % kinds.length], x: 0, y: 0, z, yaw: 0, speed: 4, steer: 0.2 });
    fleet.flush(0.016);
    const live = scene.children.filter((m) => m.count);
    assert.ok(live.length <= 16 && live.every((m) => m.isInstancedMesh));
    assert.equal(
      live.reduce((n, m) => n + m.count, 0),
      15,
    );
    const tris = live.map((m) => m.geometry.attributes.position.count / 3);
    console.log(z, tris);
    assert.ok(Math.max(...tris) < last && Math.max(...tris) <= 5000);
    if (!z) assert.ok(Math.min(...tris) >= 2000);
    last = Math.max(...tris);
  }
  fleet.flush(0.016);
  assert.ok(scene.children.every((m) => !m.count));
});

test('speler blijft gedetailleerd; wielhoek, stuur, rem en nacht per instantie', () => {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  const fleet = vehicles({ scene, camera }, 2);
  const player = { id: 8, player: true, x: 0, y: 0, z: 140, kind: 'scooter', speed: 6, steer: 0.28, night: true };
  const parked = { ...player, id: 9, speed: 0, steer: 0, night: false };
  fleet.add(player);
  fleet.add(parked);
  fleet.flush(0.02);
  const { state, position, joint } = scene.children[0].geometry.attributes;
  assert.ok(position.count >= 6000 && state.getX(0) > 0);
  assert.deepEqual(new Set(Array.from({ length: joint.count }, (_, i) => joint.getW(i))), new Set([0, 1, 2, 3]));
  assert.ok(Math.abs(state.getY(0) - 0.28) < 0.001);
  assert.equal(state.getZ(0), 1);
  assert.equal(state.getW(0), 0);
  fleet.add(parked);
  fleet.add({ ...player, speed: 3 });
  fleet.flush(0.02);
  assert.equal(state.getX(0), 0);
  assert.equal(state.getW(0), 0);
  assert.ok(state.getW(1) > 0);
});
