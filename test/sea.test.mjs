import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waves } from '../src/nature/sea.js';

for (const quality of ['laag', 'hoog']) test(`Malla fija y fases periódicas: ${quality}`, () => {
  const position = { x: -9123.4, z: 6789.2 };
  const wave = waves({ quality, camera: { position }, weather: { wind: 21 } });
  const pos = wave.g.attributes.position, data = pos.array.slice(), version = pos.version;
  const sample = () => wave.height(-9122.74, 6788.46);
  wave.update(0);
  const start = sample();
  wave.update(40 * Math.PI * 1000000 - .00001);
  assert.ok(Math.abs(sample() - start) < .00002);
  wave.update(.00002);
  assert.ok(Math.abs(sample() - start) < .00002);
  wave.update(1);
  assert.ok(Math.abs(sample() - start) > .001);
  const before = sample();
  position.x += .8;
  wave.update(0);
  assert.equal(sample(), before);
  position.z += 2000;
  wave.update(0);
  assert.equal(sample(), 0);
  assert.equal(pos.version, version);
  assert.deepEqual(pos.array, data);
});

test('La malla local no cambia de altura al mover la cámara o cambiar de perfil', () => {
  const camera = { position: { x: 3210, z: -4567 } };
  const sample = quality => {
    const wave = waves({ quality, camera, weather: { wind: 20 } });
    wave.update(17);
    const h = () => wave.height(3210.7, -4567.25);
    const initial = h();
    wave.focus(3219, -4576);
    assert.ok(Math.abs(h() - initial) < 1e-12);
    return initial;
  };
  assert.equal(sample('laag'), sample('hoog'));
});
