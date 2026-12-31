import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { loadWorld } from '../src/world.js';
import { plantList } from '../src/nature/forest.js';
import { place } from '../src/props/place.js';

// Comparar los dos perfiles con la colocación original, incluidas las colisiones.
for (const mobile of [true, false]) {
  const { page, errors, close } = await open({ mobile });
  try {
    const world = await loadWorld(new URL('data/san-andres/', page.url()).href);
    const trunks = plantList(world).filter((p) => p.r).map(({ x, z, r }) => ({ x, z, r }));
    const { lamps, items, collisions } = await page.evaluate(() => {
      const { modules: { props }, ctx } = quyca;
      return { lamps: props.lamps, items: props.items.map(({ kind, x, z }) => [kind, x, z]),
        collisions: ctx.trunks.map(({ x, z, r }) => [x, z, r]) };
    });
    const expected = place(world, trunks, lamps);
    assert.deepEqual(items, expected.map(({ kind, x, z }) => [kind, x, z]));
    for (const { x, z, solid } of expected) if (solid) trunks.push({ x, z, r: solid });
    assert.deepEqual(collisions, trunks.map(({ x, z, r }) => [x, z, r]));
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
}
