import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { serve } from '../scripts/serve.mjs';
import { inside, loadWorld, packet, unpackWorld } from '../src/world.js';
import { plantList, randomSource } from '../src/nature/forest.js';

test('la distribución conserva todas las plantas y colisiones sin redondear', async (t) => {
  const html = await readFile('dist/index.html', 'utf8');
  const file = html.match(/bosque-[a-f0-9]{16}\.bin/)?.[0];
  assert.ok(file);
  const server = await serve(0, '/quyca/');
  t.after(server.close);
  const world = await loadWorld(server.url + 'data/san-andres/');
  const { decodePlants } = await import('../src/plantas.js');
  const bytes = await readFile('dist/' + file);
  assert.deepEqual(decodePlants(bytes, world, randomSource()), plantList(world));
});

test('las franjas conservan el resultado del rayo en los bordes y en su interior', async () => {
  const world = await loadWorld(undefined, {}, undefined, async (file) => new Response(await readFile(file)));
  const copy = unpackWorld(packet(world, true));
  assert.deepEqual(copy.buildings, world.buildings);
  assert.deepEqual(copy.raw, world.raw);
  assert.equal(packet(world), undefined);
  let tested = 0;
  for (const { ring } of copy.areas) {
    if (ring.length <= 32) continue;
    const original = ring.slice();
    for (let i = 0; i < ring.length; i += 7) {
      const [x, z] = ring[i];
      for (const dz of [0, 0.001, -0.001, Math.floor(z / 16) * 16 - z]) {
        assert.equal(inside(x, z + dz, ring), inside(x, z + dz, original));
        tested++;
      }
    }
  }
  assert.ok(tested > 0);
});
