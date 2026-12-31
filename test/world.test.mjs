import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../scripts/serve.mjs';
import { loadWorld } from '../src/world.js';

test('Pages: uitsluitend onder de projectmap, ook P2P en werelddata', async (t) => {
  const server = await serve(0, '/quyca/');
  t.after(server.close);
  assert.equal(new URL(server.url).pathname, '/quyca/');
  assert.equal((await fetch(new URL('/main.js', server.url))).status, 404);
  for (const path of ['', 'p2p/']) {
    const url = server.url + path;
    const html = await (await fetch(url)).text();
    assert.match(html, /src=".\/main.js"/);
    // Gewone links mogen naar buiten wijzen; alles wat de pagina laadt niet.
    for (const [, ref] of html.replace(/<a [^>]*>/g, '').matchAll(/(?:src|href)="([^"]+)"/g)) {
      assert.ok(ref.startsWith('./'), ref);
      assert.equal((await fetch(new URL(ref, url))).status, 200);
    }
  }
  const world = await loadWorld(server.url + 'data/san-andres/');
  assert.equal(world.raw.length, world.NX * world.NZ);
  assert.ok(world.land.length && world.roads.length && world.buildings.length > 15000);
});
