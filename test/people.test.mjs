import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { people, PLAYER, LINA, dances } from '../src/models/people.js';

test('personen zonder netwerk, afstand en lege volgende frame', async () => {
  const scene = new THREE.Scene();
  const crowd = await people({ THREE, scene, camera: new THREE.PerspectiveCamera() }, 3);
  assert.notEqual(PLAYER, LINA);
  for (const z of [2, 55, 225]) crowd.add({ x: 0, y: 0, z, look: LINA, clip: 'walk', speed: 1 });
  crowd.flush(0.016);
  assert.equal(scene.children.filter((m) => m.count && !m.material.transparent).length, 2);
  crowd.flush(0.016);
  assert.ok(scene.children.every((m) => !m.count));
});
test('mensen.bin: cliprijen, beide detailniveaus, botten en indexgrenzen', () => {
  const file = readFileSync(new URL('../data/modellen/mensen.bin', import.meta.url));
  assert.ok(file.length <= 2500000);
  const data = gunzipSync(file),
    size = data.readUInt32LE(0);
  const { frames, count, models } = JSON.parse(data.toString('utf8', 4, 4 + size));
  const CLIPS = 8 + dances.length;
  assert.equal(count, models.length * CLIPS * frames * 31 * 12);
  let cursor = 4 + size + (size % 2);
  const row = 31 * 12 * 2;
  const pose = (model, clip, frame) => data.subarray(cursor + ((model * CLIPS + clip) * frames + frame) * row, cursor + ((model * CLIPS + clip) * frames + frame + 1) * row);
  for (let model = 0; model < models.length; model++) {
    const clips = new Set();
    for (let clip = 0; clip < CLIPS; clip++) {
      const first = pose(model, clip, 0);
      clips.add(first.toString('hex'));
      assert.ok(!first.equals(pose(model, clip, 6)));
    }
    assert.equal(clips.size, CLIPS);
    // Los bailes se apoyan en la caminada pero cambian brazos y torso.
    for (const [d, name] of dances.entries()) {
      assert.notEqual(pose(model, 8 + d, 3).toString('hex'), pose(model, 1, 3).toString('hex'), name);
      assert.notEqual(pose(model, 8 + d, 3).toString('hex'), pose(model, 8 + ((d + 1) % dances.length), 3).toString('hex'), name);
    }
  }
  cursor += count * 2;
  for (const { levels } of models) {
    assert.equal(levels.length, 2);
    for (const [lod, [v, i]] of levels.entries()) {
      assert.ok(lod ? i / 3 <= 320 : i / 3 >= 1500 && i / 3 <= 2500);
      for (let j = 0; j < v; j += 7) {
        for (const k of [3, 4]) assert.ok(data.readUInt16LE(cursor + (j + k) * 2) < 31);
      }
      cursor += 2 * v;
      for (let j = 0; j < i; j++) assert.ok(data.readUInt16LE(cursor + j * 2) < v / 7);
      cursor += 2 * i;
    }
  }
  assert.equal(cursor, data.length);
});
