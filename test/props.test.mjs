import assert from 'node:assert/strict';
import test from 'node:test';
import { serve } from '../scripts/serve.mjs';
import { loadWorld } from '../src/world.js';
import { plantList } from '../src/nature/forest.js';
import { makeSpace } from '../src/drive/space.js';
import { place, clearance } from '../src/props/place.js';
import { model } from '../src/props/models.js';

test('Straatmeubilair: vaste ligging, vrije voetafdrukken en vrije overspanningen', async (t) => {
  const s = await serve(0);
  t.after(s.close);
  const world = await loadWorld(s.url + 'data/san-andres/');
  const trunks = plantList(world).filter((p) => p.r),
    before = performance.now(),
    items = place(world, trunks);
  t.diagnostic(`${items.length} groepen, plaatsing ${Math.round(performance.now() - before)} ms`);
  const coords = (list) => list.map(({ kind, x, z, yaw }) => [kind, x, z, yaw]);
  assert.deepEqual(coords(items), coords(place(world, trunks)));
  const { clear, reserve } = clearance(world, trunks),
    space = makeSpace(world, new Map(), trunks);
  const start = space.nearest({ x: 0, z: 0, vehicle: 'golfkar' }, true);
  const kinds = new Set();
  let spans = 0;
  for (const p of items) {
    const { x, z, r, kind, water } = p;
    kinds.add(kind);
    assert.ok(clear(x, z, r, water), `${kind}: ${x},${z}`);
    reserve(p);
    assert.ok(!space.at(x, z) && !space.wall(x, z, r));
    assert.ok(Math.hypot(start.x - x, start.z - z) > r + 2);
    if (water) assert.equal(kind, 'boat');
    if (kind.startsWith('sign')) assert.ok(p.estimated);
    if (kind === 'pier')
      assert.ok(
        p.moored.length &&
          world.places.some((m) => m.kind === 'leisure=marina' && Math.hypot(m.x - x, m.z - z) <= 85),
      );
    if (p.to) {
      spans++;
      for (let i = 0; i <= 100; i++)
        assert.ok(!space.wall(x + ((p.to.x - x) * i) / 100, z + ((p.to.z - z) * i) / 100, 0.64));
    }
  }
  assert.ok(spans > 10);
  for (const name of 'pier boat surf shade tent volley canoe towel pole laundry wall hammock fence fruit cart coco cafe pot board bench bin bike crate signstop signyield signspeed signschool signarrow'.split(
    ' ',
  ))
    assert.ok(kinds.has(name), name);
  for (const kind of kinds)
    for (const near of [true, false]) {
      const parts = model(kind, near, 0x123456);
      assert.ok(parts.length && parts.every((a) => a.matrix.elements.every(Number.isFinite)), kind);
    }
});
