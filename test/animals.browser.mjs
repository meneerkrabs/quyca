import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { open } from './browser.mjs';
const dir = 'dist/schermen/dieren';
await mkdir(dir, { recursive: true });
const { page, errors, close } = await open({ query: 'test&kwaliteit=laag' });
try {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.evaluate(() => quyca.ctx.renderer.setAnimationLoop(null));
  const bundle = await build({
    stdin: {
      contents: `import * as T from 'three';import {models} from './src/life/models.js';import {marine} from './src/models/animals/sea.js';import {animals} from './src/models/animals.js';window.gallery={T,models,animals,marine}`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const report = await page.evaluate(() => {
    const { T, models, animals, marine } = gallery;
    const renderer = new T.WebGLRenderer({ antialias: true }),
      camera = new T.PerspectiveCamera(31, 1.5, 0.01, 100);
    renderer.setSize(720, 480);
    const sheet = document.createElement('canvas');
    sheet.width = 1440;
    sheet.height = 1200;
    const pen = sheet.getContext('2d');
    const scene = new T.Scene(),
      ctx = { scene, camera, THREE: T, quality: 'laag', world: { height: () => 0 } };
    const draw = models(ctx);
    let elapsed = 0;
    const sun = new T.DirectionalLight(0xffefd7, 2.4);
    sun.position.set(4, 6, 2);
    scene.add(sun, new T.HemisphereLight(0xfffaff, 0xffdab3, 1.8));
    const ground = new T.Mesh(new T.PlaneGeometry(100, 100), new T.MeshLambertMaterial({ color: 0xc9b99b }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const names =
      'hond kat kip haan leguaan krab fregatvogel pelikaan parrot angel barracuda ray turtle shark eel lion scooter lobito anolis iguanaNegra'.split(
        ' ',
      );
    const images = {};
    for (const [i, name] of names.entries()) {
      const dive = i >= 8 && i < 16,
        air = i === 6 || i === 7,
        ride = i === 16;
      ground.visible = !dive && !air;
      scene.background = new T.Color(dive ? 0x318596 : 0x95cede);
      const dist = [2.14, 1.23, 1.06, 1.32, 1.86, 1.05, 3.32, 3.35, 1, 0.84, 1.78, 2, 1.47, 3.45, 2.05, 1.16, 4.1, .355, .255, 1.68][
        i
      ];
      let y = [0.42, 0.245, 0.245, 0.29, 0.14, 0.12, 14, 14, 0, 0, 0, 0, 0, 0, 0, 0, 0.65, .012, .012, .14][i];
      if (air) y += 6 * Math.sin((elapsed + 0.001) * 0.17);
      const target = new T.Vector3(0, y, i === 4 || i === 11 || i === 19 ? -0.2 : i===17 ? -.052 : i===18 ? -.038 : 0);
      camera.position
        .copy(target)
        .add(
          new T.Vector3(
            air ? 0.45 : 1,
            i === 11 || i === 12 || air ? 0.85 : i === 5 ? 0.85 : i===17 ? .54 : .24,
            i === 5 ? 1.5 : air ? 1 : i>=17 ? .34 : 0.61,
          ).setLength(dist),
        );
      camera.lookAt(target);
      const a = {
        kind: ride ? 'hond' : name,
        x: ride ? 0.63 : 0,
        z: ride ? 0.28 : 0,
        dx: 0,
        dz: 1,
        vx: 0,
        vz: 0,
        r: ride ? 0.33 : 0.18,
        variant: i === 2 || ride ? 0 : 2,
        phase: i===18 ? 2 : 0,
        air,
        clip: air ? 'glide' : 'idle',
      };
      if (i === 5) {
        a.dx = -1;
        a.dz = 0;
      }
      elapsed += 0.001;
      draw(
        0.001,
        ride
          ? [
              {
                id: 1,
                x: -0.45,
                z: -0.08,
                dx: 0,
                dz: 1,
                r: 0.32,
                end: 0.6,
                kind: 'scooter',
                speed: 0,
                passengers: -1,
              },
            ]
          : [],
        dive ? [] : [a],
      );
      const fish = dive
        ? new T.Mesh(
            marine(name),
            new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
          )
        : null;
      if (fish) scene.add(fish);
      renderer.render(scene, camera);
      images[name] = renderer.domElement.toDataURL();
      pen.drawImage(renderer.domElement, (i % 4) * 360, Math.floor(i / 4) * 240, 360, 240);
      if (fish) scene.remove(fish);
      if (i === 0 || i === 1 || i === 2 || i === 5 || i === 6) {
        a.clip = ['sniff', 'sit', 'peck', '', '', 'walk', 'flap'][i];
        elapsed += 0.15;
        draw(0.15, [], [a]);
        renderer.render(scene, camera);
        images[a.clip] = renderer.domElement.toDataURL();
        if (images[a.clip] === images[name]) throw Error('Stilstaand: ' + name);
      }
    }
    images.overzicht = sheet.toDataURL();
    const crowd = new T.Scene(),
      herd = animals({ ...ctx, scene: crowd }, 512);
    camera.position.set(0, 1, 3);
    camera.lookAt(0, 0, 0);
    const actors = Array.from({ length: 320 }, (_, i) => ({
      kind: i < 8 ? names[i] : 'krab',
      x: (i % 20) - 10,
      y: 0,
      z: -Math.floor(i / 20),
      speed: 0.7,
      phase: i,
    }));
    function frame() {
      for (const a of actors) herd.add(a);
      herd.flush(1 / 60);
    }
    for (let j = 0; j < 100; j++) frame();
    const start = performance.now();
    for (let j = 0; j < 500; j++) frame();
    const ms = (performance.now() - start) / 500;
    renderer.render(crowd, camera);
    const { calls, triangles } = renderer.info.render;
    renderer.dispose();
    return { images, calls, triangles, ms };
  });
  for (const [name, data] of Object.entries(report.images))
    await writeFile(`${dir}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
  delete report.images;
  console.log(report);
  assert.ok(report.calls > 0 && report.calls <= 12 && report.triangles <= 50000);
  assert.deepEqual(errors, []);
} finally {
  await close();
}
