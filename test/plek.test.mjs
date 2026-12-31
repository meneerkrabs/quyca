import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { transform } from '../src/compact.js';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readSpot, spotURL, invitation } from '../src/game/plek.js';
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
