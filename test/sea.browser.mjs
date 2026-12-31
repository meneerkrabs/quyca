import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const { page, close, errors } = await open({ mobile: true });
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
try {
  const results = await page.evaluate(() => {
    const {ctx, modules: {terrain}} = quyca, T = ctx.THREE;
    ctx.renderer.setAnimationLoop(null);
    const size = 64, span = 35, pixels = new Float32Array(size * size * 4);
    const scene = new T.Scene(), sea = terrain.sea;
    scene.add(sea);
    const view = new T.OrthographicCamera(-span, span, span, -span, .1, 100);
    view.up.set(0, 0, -1);
    const mat = sea.material, compile = mat.onBeforeCompile;
    mat.blending = T.NoBlending;
    // Conservar los vértices y la interpolación reales, cambiar solo la salida de color.
    mat.onBeforeCompile = shader => {
      compile(shader);
      const end = shader.fragmentShader.lastIndexOf('}');
      shader.fragmentShader = shader.fragmentShader.slice(0, end) + 'gl_FragColor=vec4(place,1.); }';
    };
    mat.needsUpdate = true;
    const results = [];
    for (const options of [{}, {logarithmicDepthBuffer:true}, {reversedDepthBuffer:true}]) {
      const renderer = new T.WebGLRenderer(options);
      const target = new T.WebGLRenderTarget(size, size, {type:T.FloatType});
      renderer.setRenderTarget(target);
      for (const water of [0,1,2,0]) {
        ctx.gfx.water = water;
        ctx.bus.emit('gfx', ctx.gfx);
        if (mat.defines.WATER !== water) throw Error('nivel');
        let max = 0, peak = 0, shift = 0;
        for (const [x,z,wind,dt] of [[-9154.51,8123.49,30,1e9], [1480.4,-2700.5,6,.03], [1,-1,0,91]]) {
          ctx.camera.position.set(x, 4, z);
          ctx.weather.wind = wind;
          terrain.update(dt);
          view.position.set(x, 25, z);
          view.lookAt(x, 0, z);
          renderer.render(scene, view);
          renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
          for (let j=0; j<size; j++) for (let i=0; i<size; i++) {
            const k = 4*(j*size+i);
            const px = x + span*((2*i+1)/size-1), pz = z - span*((2*j+1)/size-1);
            // Sin GPU, el rasterizador ajusta los vértices a una fracción de píxel:
            // comparar la altura en el punto que realmente dibujó.
            if (pixels[k+3] !== 1) throw Error('sin mar');
            shift = Math.max(shift, Math.abs(px-pixels[k]), Math.abs(pz-pixels[k+2]));
            max = Math.max(max, Math.abs(ctx.sea.height(pixels[k],pixels[k+2])-pixels[k+1]));
            peak = Math.max(peak, Math.abs(pixels[k+1]));
          }
        }
        results.push({water, reversed:renderer.capabilities.reversedDepthBuffer, max, peak, shift, pixel: 2*span/size});
      }
      target.dispose();
      renderer.dispose();
    }
    return results;
  });
  console.log(results);
  assert.deepEqual(errors, []);
  for (const {max, peak, shift, pixel} of results) assert.ok(max < .01 && peak > .3 && shift < pixel / 8);
} finally { await close(); }
