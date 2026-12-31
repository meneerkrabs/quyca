import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { open } from './browser.mjs';
const dir = 'dist/schermen/props';
await mkdir(dir, { recursive: true });
const { page, close, errors } = await open({ query: 'test&kwaliteit=laag' });
try {
  const stats = await page.evaluate(() => {
    const {
      ctx,
      modules: { props },
      errors,
    } = quyca;
    ctx.renderer.setAnimationLoop(null);
    ctx.paused = true;
    const { items, lamps, placementMs } = props;
    return {
      errors,
      placementMs,
      count: items.length,
      lamps: lamps.length,
      clash: items.some((p) => p.kind === 'pole' && lamps.some((l) => Math.hypot(p.x - l.x, p.z - l.z) < 3)),
      start: Math.min(...items.map((p) => Math.hypot(p.x - ctx.player.x, p.z - ctx.player.z) - p.r)),
    };
  });
  console.log(stats);
  assert.deepEqual(stats.errors, []);
  assert.ok(stats.placementMs < 400, `plaatsing: ${stats.placementMs} ms`);
  assert.ok(stats.start > 2 && stats.lamps && !stats.clash);
  for (const shot of [
    ['centro', 1894, -4758, 'fruit'],
    ['stroom', -200, -2500, 'pole'],
    ['strand', 1930, -5100, 'shade'],
    ['haven', 2607, -4466, 'pier'],
    ['san-luis', 691, 1050, 'laundry'],
    ['la-loma', -200, -2500, 'hammock'],
    ['centro-punt', 1894, -4758, 'fruit'],
    ['haven-punt', 2607, -4466, 'pier'],
    ['san-luis-punt', 691, 1050, 'laundry'],
    ['la-loma-punt', -152, -2475, 'hammock'],
  ]) {
    const { data, ...info } = await page.evaluate(([name, x, z, kind]) => {
      const { ctx, modules, step } = quyca,
        { camera, renderer, scene, world } = ctx,
        { props } = modules;
      const dist = (p) => Math.hypot(p.x - x, p.z - z);
      const p = props.items
        .filter((p) => p.kind === kind && (kind !== 'pole' || p.to))
        .sort((a, b) => dist(a) - dist(b))[0];
      const d = kind === 'pole' ? -10 : kind === 'pier' ? -6 : kind === 'shade' ? 7 : 5,
        side = kind === 'pole' ? -5 : kind === 'pier' ? 2 : kind === 'shade' ? -1 : kind === 'hammock' ? -1 : 2;
      const a = name.endsWith('-punt') ? x : p.x + d * Math.sin(p.yaw) + side * Math.cos(p.yaw),
        b = name.endsWith('-punt') ? z : p.z + d * Math.cos(p.yaw) - side * Math.sin(p.yaw);
      Object.assign(ctx.player, { x: a, z: b, y: world.height(a, b) });
      step(0);
      camera.position.set(a, world.height(a, b) + 1.62, b);
      camera.lookAt(p.x, p.y + (kind === 'pole' ? 4.9 : kind === 'pier' ? 0.3 : 0.98), p.z);
      props.update();
      renderer.render(scene, camera);
      const data = renderer.domElement.toDataURL('image/jpeg', 0.91).split(',')[1];
      const meshes = props.group.children.filter((m) => m.visible);
      return {
        data,
        name,
        a,
        b,
        calls: meshes.length,
        triangles: meshes.reduce((n, m) => n + (m.count * m.geometry.index.count) / 3, 0),
        errors: quyca.errors,
      };
    }, shot);
    console.log(info);
    assert.ok(info.calls > 0 && info.calls <= 14 && info.triangles <= 50000);
    assert.deepEqual(info.errors, []);
    await writeFile(`${dir}/${shot[0]}.jpg`, Buffer.from(data, 'base64'));
  }
  assert.deepEqual(errors, []);
} finally {
  await close();
}
