import { open } from './browser.mjs';
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { page, errors, close } = await open({ query: 'test&kwaliteit=laag' });
try {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const bundle = await build({
    entryPoints: ['src/models/people.js'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'library',
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await mkdir('dist/schermen', { recursive: true });
  const stats = await page.evaluate(async () => {
    const { ctx, modules } = window.quyca,
      { scene, camera, renderer, player } = ctx;
    renderer.setAnimationLoop(null);
    Object.assign(player, { x: 1894, z: -4758, mode: 'voet', vehicle: 'voet' });
    for (let i = 0; i < 8; i++) window.quyca.step(0.05);
    for (const m of scene.children) if (m.name === 'people') m.visible = false;
    const group = new ctx.THREE.Group();
    scene.add(group);
    const crowd = await library.people({ ...ctx, scene: group }, 80);
    window.cast = crowd;
    const actors = Array.from({ length: 80 }, (_, id) => ({
      id,
      x: 1894 + (id % 8),
      y: 1,
      z: -4758 + id / 2,
      look: id,
      clip: 'walk',
      speed: 1.4,
      helmet: id % 3 === 0,
    }));
    camera.position.set(1894, 2, -4758);
    const start = performance.now();
    for (let i = 0; i < 300; i++) {
      for (const p of actors) crowd.add(p);
      crowd.flush(0.016);
    }
    const ms = (performance.now() - start) / 300;
    const active = group.children.filter((m) => m.visible);
    const testScene = new ctx.THREE.Scene();
    testScene.add(group);
    renderer.render(testScene, camera);
    const rendered = renderer.info.render;
    scene.add(group);
    return {
      ms,
      calls: rendered.calls,
      triangles: rendered.triangles,
      detailed: active.some((m) => m.geometry.index.count >= 4500),
      errors: window.quyca.errors,
    };
  });
  console.log(stats);
  assert.ok(
    stats.detailed &&
      stats.calls > 0 &&
      stats.calls <= 14 &&
      stats.triangles > 0 &&
      stats.triangles <= 90000 &&
      stats.ms < 1.5,
  );
  assert.deepEqual(stats.errors, []);
  for (const name of ['gezicht', 'lopend', 'zittend', 'centro', 'strand', 'scooter']) {
    const url = await page.evaluate((name) => {
      const { ctx, modules } = window.quyca,
        { camera, world, renderer, scene } = ctx;
      const beach = name === 'strand',
        group = beach || name === 'centro',
        face = name === 'gezicht';
      let x = beach ? 1800 : 1894,
        z = beach ? -5191 : -4758;
      const y = world.height(x, z) + 0.06;
      if (name === 'scooter') {
        cast.flush(0.01);
        const a = modules.life.near(x, z, 350, 'scooter').find((a) => a.helmet);
        if (!a) throw Error('scooter');

        const h = world.height(a.x, a.z);
        camera.position.set(a.x + 2.5 * a.dz + 1.6 * a.dx, h + 1.45, a.z - 2.5 * a.dx + 1.6 * a.dz);
        camera.lookAt(a.x, h + 1, a.z);
        modules.life.update(0.001);
      } else {
        if (name === 'centro') x -= 0.45;
        camera.position.set(x, y + 1, z + 3);
        const count = group ? (beach ? 8 : 4) : face ? 1 : 3;
        for (let i = 0; i < count; i++) {
          const u = x + (i - (count - 1) / 2) * 0.82,
            v = z + (group ? 0.38 * Math.sin(i * 3) : 0);
          cast.add({
            id: i,
            x: u,
            y: world.height(u, v) + 0.06,
            z: v,
            yaw: group ? 0.34 * Math.cos(i) : 0.18,
            beach,
            look: face
              ? library.LINA
              : group
                ? beach
                  ? [12, 17, 20, 25, 28, 33, 36, 41][i]
                  : i + 12
                : [0, 1, 3][i],
            speed: 1.4,
            phase: i * 2,
            clip: name === 'zittend' ? 'sit' : name === 'lopend' ? 'walk' : group && i === 2 ? 'wave' : 'idle',
          });
        }
        cast.flush(0.21);
        if (name === 'zittend') {
          const T = ctx.THREE,
            bench = new T.Mesh(new T.BoxGeometry(2.5, 0.37, 0.43), new T.MeshLambertMaterial({ color: 0x906042 }));
          bench.position.set(x, y + 0.17, z);
          scene.add(bench);
          window.bench = bench;
        } else if (window.bench) scene.remove(window.bench);
        camera.position.set(
          x + (face ? 0.18 : group ? 0 : 0.6),
          y + (face ? 1.56 : group ? 1.42 : 1.1),
          z + (face ? 0.62 : group ? (beach ? 4.4 : 3.35) : 2.35),
        );
        camera.lookAt(x, y + (face ? 1.53 : name === 'zittend' ? 0.72 : 0.91), z);
      }
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL();
    }, name);
    await writeFile(`dist/schermen/mensen-${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }
  assert.deepEqual(errors, []);
} finally {
  await close();
}
