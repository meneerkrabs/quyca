import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { animals } from '../src/models/animals.js';
const kinds = 'hond kat kip haan leguaan krab fregatvogel pelikaan rog rifvis'.split(' ');
test('diermodellen, afstanden en trek zonder WebGL', async () => {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  const herd = await animals({ scene, camera, quality: 'laag' }, 512);
  const visible = () => scene.children.filter((m) => m.count);
  const tris = (m) => m.geometry.attributes.position.count / 3;
  for (const kind of kinds) {
    for (const z of [0, 25, 160, 500]) {
      herd.add({ kind, x: 0, y: 0, z, yaw: 0 });
      herd.flush(0.016);
      const air = ['pelikaan', 'fregatvogel'].includes(kind);
      assert.equal(visible().length, +(z < (air ? 350 : 150)), kind);
      for (const m of visible()) {
        assert.ok(m.isInstancedMesh && m.geometry.attributes.position.array.every(Number.isFinite));
        const n = tris(m);
        assert.ok(n <= (kind === 'krab' ? 300 : 2000), `${kind}: ${n}`);
        if (!z && kind !== 'krab') assert.ok(n >= 500, `${kind}: ${n}`);
        if (z) assert.ok(n < 200);
      }
    }
  }
  for (const kind of kinds) for (const z of [1, 40]) herd.add({ kind, x: 0, y: 0, z });
  for (let x = 0; x < 400; x++) herd.add({ kind: 'krab', x: x / 10, y: 0, z: 0 });
  herd.flush(0.016);
  assert.ok(visible().length <= 12 && visible().reduce((s, m) => s + tris(m) * m.count, 0) <= 50000);
  assert.equal(
    visible().reduce((s, m) => s + m.count, 0),
    420,
  );
  herd.flush(0.016);
  assert.equal(visible().length, 0);
});
test('krabben na teleport voordat de volgcamera meebeweegt', () => {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  const player = { x: -1507, z: 1825, y: 0 },
    herd = animals({ scene, camera, player }, 42);
  for (let i = 0; i < 42; i++) herd.add({ ...player, kind: 'krab', speed: 0.5 });
  herd.flush(0.05);
  assert.equal(scene.getObjectByName('animals:krab').count, 42);
});

test('stap volgt afgelegde afstand, pauze houdt fase vast', () => {
  const scene = new THREE.Scene(),
    herd = animals({ scene }, 4);
  const a = { kind: 'hond', x: 0, z: 0, speed: 0.4 };
  function stride(dt) {
    herd.add(a);
    herd.flush(dt);
    return scene.getObjectByName('animals:hond').geometry.attributes.motion.getX(0);
  }
  const first = stride(0.1);
  assert.ok(first > 0);
  a.speed = 0;
  assert.equal(stride(1), first);
  a.speed = 0.8;
  assert.ok(Math.abs(stride(0.05) - first * 2) < 1e-6);
});
