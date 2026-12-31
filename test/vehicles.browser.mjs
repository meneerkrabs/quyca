import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { open } from './browser.mjs';
const dir = 'dist/schermen/vehicles';
await mkdir(dir, { recursive: true });
const { page, errors, close } = await open({ query: 'test&kwaliteit=laag' });
try {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const bundle = await build({
    entryPoints: ['src/models/vehicles.js'],
    bundle: true,
    write: false,
    globalName: 'garage',
    format: 'iife',
    plugins: [
      {
        name: 'three',
        setup(b) {
          b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'ctx' }));
          b.onLoad({ filter: /.*/, namespace: 'ctx' }, () => ({
            contents: 'module.exports=window.quyca.ctx.THREE',
          }));
        },
      },
    ],
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const metrics = await page.evaluate(() => {
    const { THREE: T, renderer, player, world, camera, scene } = quyca.ctx;
    renderer.setAnimationLoop(null);
    Object.assign(player, { x: 1894, z: -4758 });
    for (let i = 0; i < 60; i++) quyca.step(0.05);

    const traffic = quyca.modules.life.near(1894, -4758, 250).filter((c) => c.end);
    const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const score = (a) => traffic.filter((b) => dist(a, b) < 19).length - dist(a, player) / 30;
    const car = traffic.sort((a, b) => score(b) - score(a))[0];
    camera.position.set(
      car.x + car.dx * 6 + car.dz * 1.75,
      world.height(car.x, car.z) + 2.2,
      car.z + car.dz * 6 - car.dx * 1.75,
    );
    camera.lookAt(car.x, world.height(car.x, car.z) + 1, car.z);
    window.roadPose = { x: car.x - car.dx * 6, z: car.z - car.dz * 6, yaw: Math.atan2(-car.dx, -car.dz) };
    quyca.modules.life.update(0.016);
    renderer.render(scene, camera);
    const table = new T.Scene(),
      cam = new T.PerspectiveCamera(31, 1.6, 0.05, 100),
      light = new T.HemisphereLight(0xfffaff, 0xd7d1ca, 1.8),
      sun = new T.DirectionalLight(0xfff6df, 2.3);
    sun.position.set(3, 5, 3);
    table.add(light, sun);
    const fleet = garage.vehicles({ scene: table, camera: cam }, 40);
    const kinds = ['scooter', 'motor', 'golfkar', 'golfkar-lang', 'taxi', 'auto', 'suv', 'bus', 'pickup'];
    const sheet = document.createElement('canvas');
    sheet.width = 960;
    sheet.height = 1800;
    window.sheet = sheet;
    window.photo = (k, i, night) => {
      const kind = kinds[k],
        d = [3.58, 3.72, 5.1, 5.8, 6.1, 6.1, 6.1, 10.25, 6.1][k],
        h = k === 7 ? 1.36 : k === 2 || k === 3 ? 1 : 0.72;
      const a = [0.56, 1.57, 3.54][i];
      cam.position.set(Math.sin(a) * d, h + d * 0.208, Math.cos(a) * d);
      cam.lookAt(0, h, 0);
      light.intensity = night ? 0.23 : 1.8;
      sun.intensity = night ? 0.19 : 2.3;
      table.background = new T.Color(night ? 0x172638 : 0xbecbd0);
      fleet.add({ kind, x: 0, y: 0, z: 0, night, steer: 0.12, brake: night });
      fleet.flush(0);
      renderer.render(table, cam);
      if (!night) sheet.getContext('2d').drawImage(renderer.domElement, 320 * i, 200 * k, 320, 200);
      return [kind, renderer.domElement.toDataURL()];
    };
    window.measure = (n) => {
      cam.position.set(0, 2, 15);
      cam.lookAt(0, 1, 0);
      function update() {
        for (let i = 0; i < n; i++)
          fleet.add({ kind: kinds[i % 9], x: (i % 5) - 2, y: 0, z: -Math.floor(i / 5), speed: i, steer: 0.3 });
        fleet.flush(1 / 60);
      }
      for (let i = 0; i < 100; i++) update();
      const start = performance.now();
      for (let i = 0; i < 500; i++) update();
      const ms = (performance.now() - start) / 500;
      renderer.render(table, cam);
      const { calls, triangles } = renderer.info.render;
      return { n, ms, calls, triangles };
    };
    return scene.children.filter((m) => m.name.startsWith('vehicles:')).reduce((n, m) => n + m.count, 0);
  });
  console.log('Centro', metrics);
  await page.screenshot({ path: `${dir}/centro.png` });
  await page.evaluate(() => quyca.ctx.renderer.setSize(960, 600));
  const save = (name, url) => writeFile(`${dir}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  for (let k = 0; k < 9; k++)
    for (let i = 0; i < 3; i++) {
      const [kind, url] = await page.evaluate(([k, i]) => photo(k, i, false), [k, i]);
      await save(kind + '-' + ['voor', 'zij', 'achter'][i], url);
    }
  await save('overzicht', await page.evaluate(() => sheet.toDataURL()));
  for (const i of [0, 2]) await save('avond' + i, await page.evaluate((i) => photo(0, i, true)[1], i));
  for (const n of [15, 40]) {
    const m = await page.evaluate((n) => measure(n), n);
    console.log(m);
    assert.ok(m.calls <= 16 && (n > 15 || m.triangles <= 100000));
  }
  await page.keyboard.press('c');
  await page.evaluate(() => {
    const { ctx, modules } = quyca;
    ctx.renderer.setSize(innerWidth, innerHeight);
    Object.assign(ctx.player, window.roadPose, { vehicle: 'scooter' });
    modules.drive.update(0.016);
    ctx.renderer.render(ctx.scene, ctx.camera);
  });
  await page.screenshot({ path: `${dir}/eerste.png` });
  assert.deepEqual(await page.evaluate(() => quyca.errors), []);
  assert.deepEqual(errors, []);
} finally {
  await close();
}
