import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { transform } from '../src/compact.js';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/world.js';
import { makeSpace } from '../src/drive/space.js';
import { serve } from '../scripts/serve.mjs';
import { readSpot, spotURL, invitation, locate } from '../src/game/plek.js';
test('kompas, meters en gescheiden links', () => {
  const base = 'https://quyca.world/quyca/?test&plek=0,0&stand=taxi&kijk=40#wereld=a&sleutel=b';
  const p = { x: 2238.1, z: -4890.4, yaw: -Math.PI / 2, mode: 'voet' };
  const link = spotURL(p, base);
  assert.match(link, /quyca\/\?plek=12.58421,-81.69441&kijk=90&stand=voet$/);
  const q = readSpot(new URL(link).searchParams);
  assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 1);
  assert.equal(q.yaw, p.yaw);
  assert.equal(invitation(base, '#wereld=a&sleutel=b'), 'https://quyca.world/quyca/?test=#wereld=a&sleutel=b');
  for (const plek of ['1', 'abc,xyz', 'Infinity,0', '0,', '1,2,3'])
    assert.ok(readSpot(new URLSearchParams({ plek })).invalid);
});
test('verliesvrije delta en kleinere overdracht', async () => {
  for (const file of ['osm', 'gebouwen']) {
    const data = await readFile(`data/san-andres/${file}.json`);
    const packed = JSON.stringify(transform(JSON.parse(data), true));
    assert.ok(gzipSync(packed).length < gzipSync(data).length);
    assert.deepEqual(transform(JSON.parse(packed), false), JSON.parse(data));
  }
});
test('Pages 404 houdt basispad, taal en uitnodiging intact', async () => {
  const script = (await readFile('dist/404.html', 'utf8')).match(/<script>([^]*?)<\/script>/)[1];
  for (const prefix of ['/', '/quyca/']) {
    const base = 'https://quyca.world' + prefix;
    const location = new URL(base + 'san-andres/12.58420,-81.69440?taal=es#wereld=a&sleutel=b');
    let result;
    location.replace = (url) => {
      result = url;
    };
    runInNewContext(script, { URL, location });
    assert.equal(result, base + '?taal=es&plek=12.58420,-81.69440#wereld=a&sleutel=b');
  }
});
test('start op vrije weg, niet in bebouwing of zee; vervang de URL pas na 10 m én 3 s', async (t) => {
  const site = await serve();
  t.after(site.close);
  const world = await loadWorld(site.url + 'data/san-andres/');
  const space = makeSpace(world, new Map());
  const changes = [];
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  globalThis.location = new URL(site.url);
  globalThis.history = { replaceState: (state, title, url) => changes.push(url) };
  t.after(() => {
    delete globalThis.history;
    delete globalThis.location;
  });
  const player = { x: 1900, z: -4700, vehicle: 'voet', mode: 'voet', yaw: 0 };
  const ctx = {
    world,
    player,
    bus: {
      emit(name, v) {
        Object.assign(player, v);
      },
    },
  };
  for (const plek of ['onbekend', '0,0', '12.54000,-81.66900', '12.58420,-81.69440']) {
    locate(ctx, space, new URLSearchParams({ plek, kijk: '90', stand: 'voet' }));
    assert.ok(ctx.spot.invalid, plek);
    assert.ok(space.free(player) && space.at(player.x, player.z), plek);
    assert.equal(player.yaw, -Math.PI / 2);
  }
  const update = locate(ctx, space, new URLSearchParams('test&taal=es'));
  now = 3000;
  player.x += 9;
  update();
  assert.equal(changes.length, 0);
  player.x += 2;
  update();
  assert.equal(changes.length, 1);
  assert.ok(changes[0].includes('&taal=es'));
  player.x += 20;
  now = 5999;
  update();
  assert.equal(changes.length, 1);
  now = 6000;
  update();
  assert.equal(changes.length, 2);
  location.hash = 'wereld=a&sleutel=b';
  player.x += 20;
  now = 9000;
  update();
  assert.equal(changes.length, 2);
});
test('browser, testmodus en taalkeuze vóór de eerste paint', async () => {
  const html = await readFile('dist/index.html', 'utf8');
  const boot = html.match(/<script id="taal">([^]*?)<\/script>/)[1];
  for (const [language, search, expected] of [
    ['en-US', '', 'es'],
    ['nl-BE', '', 'nl'],
    ['nl-NL', '?taal=es', 'es'],
    ['es-CO', '?test', 'nl'],
    ['es', '?taal=nl', 'nl'],
    ['nl', '?test&taal=es', 'es'],
  ]) {
    const document = { documentElement: {}, querySelector: () => ({}) };
    runInNewContext(boot, { document, location: { search }, navigator: { language }, URLSearchParams });
    assert.equal(document.documentElement.lang, expected);
  }
});
