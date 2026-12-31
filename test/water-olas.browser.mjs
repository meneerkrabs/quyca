import assert from 'node:assert/strict';
import { open } from './browser.mjs';

for (const mobile of [true, false]) {
  const { page, errors, close } = await open({ mobile });
  try {
    await page.evaluate(() => {
      quyca.ctx.renderer.setAnimationLoop(null);
      document.querySelector('#water-menu').click();
    });
    await page.waitForSelector('#water-rent');
    const results = await page.evaluate(() => {
      const { ctx, modules: { terrain, water } } = quyca;
      const { THREE: T, renderer, player, camera, scene } = ctx;
      const click = id => document.querySelector('#water-' + id).click();
      const prev = new Set(scene.children);
      click('rent');
      const boat = scene.children.find(o => !prev.has(o));
      // Leer el fragmento situado justo en la línea de flotación del modelo.
      const probe = new T.Scene(), sea = terrain.sea;
      const mat = sea.material.clone();
      mat.blending = T.NoBlending;
      mat.onBeforeCompile = shader => {
        sea.material.onBeforeCompile(shader);
        shader.fragmentShader = shader.fragmentShader.slice(0, shader.fragmentShader.lastIndexOf('}')) +
          'gl_FragColor=vec4(place,1.); }';
      };
      probe.add(new T.Mesh(sea.geometry, mat));
      const view = new T.OrthographicCamera(-.05, .05, .05, -.05, .1, 50);
      view.up.set(0, 0, -1);
      const target = new T.WebGLRenderTarget(1, 1, { type: T.FloatType });
      const pixel = new Float32Array(4), results = [];
      renderer.setRenderTarget(target);
      ctx.weather.wind = 20;
      for (const level of [0, 1, 2]) {
        ctx.gfx.water = level;
        ctx.bus.emit('gfx', ctx.gfx);
        mat.defines = { ...sea.material.defines };
        mat.needsUpdate = true;
        let hull = 0, swimmer = 0, peak = 0, tilt = 0;
        function sample(dt) {
          terrain.update(dt);
          water.update(dt);
          const sailing = player.mode === 'boot';
          const { x, y, z } = sailing ? boat.position : player;
          view.position.set(x, 10, z);
          view.lookAt(x, 0, z);
          renderer.render(probe, view);
          renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
          if (pixel[3] !== 1 || Math.hypot(pixel[0]-x, pixel[2]-z) > .01) // SwiftShader redondea la posición horizontal unos milímetros
            throw Error('Sin cobertura');
          peak = Math.max(peak, Math.abs(pixel[1]));
          const gap = Math.abs(pixel[1] - y - (player.underwater ?? 0));
          if (sailing) {
            hull = Math.max(hull, gap);
            const u = Math.sin(player.yaw), v = Math.cos(player.yaw);
            const h = (a, b) => ctx.sea.height(x + a*u + b*v, z + a*v - b*u);
            tilt = Math.max(tilt, Math.abs(boat.rotation.x - Math.atan((h(-2,0)-h(2,0))/4)),
              Math.abs(boat.rotation.z - Math.atan((h(0,1)-h(0,-1))/2)));
          } else {
            if (player.mode !== 'zwem') throw Error('Fuera del agua');
            swimmer = Math.max(swimmer, gap);
            if (!player.underwater && camera.position.y < pixel[1] + .5) throw Error('Cámara sumergida');
          }
        }
        sample(0);
        water.control.gas = 1;
        for (let i = 0; i < 12; i++) sample(.1);
        click('swim');
        sample(0);
        water.control.up = true;
        for (let i = 0; i < 8; i++) sample(.1);
        click('return');
        sample(0);
        results.push({ level, hull, swimmer, peak, tilt });
      }
      renderer.setRenderTarget(null);
      target.dispose();
      mat.dispose();
      return results;
    });
    console.log({ mobile, results });
    assert.deepEqual(errors, []);
    for (const row of results) assert.ok(row.hull < .002 && row.swimmer < .002 && row.peak > .02 && row.tilt < .0001);
  } finally { await close(); }
}
