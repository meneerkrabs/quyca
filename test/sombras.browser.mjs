import assert from 'node:assert/strict';
import { open } from './browser.mjs';

{
  const { page, errors, close } = await open({ mobile: true, query: 'test&nivel=alto' });
  try {
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const result = await page.evaluate(() => {
      const { ctx, step } = quyca;
      ctx.renderer.setAnimationLoop(null);
      const pose = { x: 2021, z: -4943, yaw: 0, vehicle: 'golfkar' };
      Object.assign(ctx.player, pose);
      ctx.bus.emit('teleport', pose);
      for (let i = 0; i < 45; i++) step(1 / 60);
      ctx.draw();
      const road = ctx.scene.getObjectByName('wegen').children.find(m => !m.isInstancedMesh);
      const canvas = road.material.userData.contact?.image;
      const mask = canvas?.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return { contact: mask?.some(v => v > 0), shadows: ctx.renderer.shadowMap.enabled, errors: quyca.errors };
    });
    assert.deepEqual([...errors, ...result.errors], []);
    assert.equal(result.shadows, false);
    assert.equal(result.contact, true);
  } finally { await close(); }
}

for (const depth of ['log', 'gewoon', 'omgekeerd']) {
  const { page, errors, close } = await open({ query: `test&nivel=escritorio&diepte=${depth}` });
  try {
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const result = await page.evaluate(async () => {
      const { ctx, modules, step } = quyca;
      const { renderer, scene, player, camera } = ctx;
      renderer.setAnimationLoop(null);
      modules.nature.setTime('fixed', 8);
      const pose = { x: 2021, z: -4943, yaw: 0, vehicle: 'golfkar' };
      Object.assign(player, pose, { speed: 0 });
      ctx.bus.emit('teleport', pose);
      for (let i = 0; i < 45; i++) step(1 / 60);
      // Los pasos sincrónicos no permiten que llegue la respuesta del barrio.
      for (let i=0;i<180 && modules.buildings.pending;i++) {
        await new Promise(requestAnimationFrame);
        modules.buildings.update();
      }
      if (modules.buildings.pending) throw Error('No llegaron las fachadas para la sombra');
      const casters = new Set();
      scene.traverse(m => {
        if (!m.castShadow || !m.receiveShadow) return;
        m.onBeforeShadow = () => {
          if (m.geometry.attributes.surface && !m.isInstancedMesh) casters.add('edificios');
          if (m.customDepthMaterial && m.name.startsWith('vehicles:')) casters.add('vehículos');
          if (m.customDepthMaterial && m.name === 'people') casters.add('personas');
        };
      });
      const gl = renderer.getContext();
      function pixels() {
        ctx.draw();
        const data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return data;
      }
      const lit = pixels();
      const blobs = scene.children.filter(m => m.visible && m.name === 'people' && !m.castShadow);
      for (const blob of blobs) blob.visible = false;
      const clean = pixels();
      for (const blob of blobs) blob.visible = true;
      if (lit.some((v, i) => v !== clean[i])) throw Error('Contacto duplicado bajo las personas');
      const sun = scene.children.find(o => o.isDirectionalLight && o.castShadow);
      const before = renderer.info.programs.length;
      const seen = [...casters];
      casters.clear();
      player.underwater = 1;
      modules.nature.update(0);
      ctx.draw();
      if (casters.size) throw Error('Sombras bajo el agua');
      player.underwater = 0;
      modules.nature.update(0);
      ctx.draw();
      if (!casters.size || !seen.length || renderer.info.programs.length !== before)
        throw Error('Cambio de programas al bucear: '+before+' / '+renderer.info.programs.length);
      const matrix = sun.shadow.matrix.clone();
      camera.rotateY(.2);
      player.x += .17;
      modules.nature.update(0);
      ctx.draw();
      // La traslación en el plano de la luz debe ser un número entero de texeles.
      const shift = [12, 13].map(i => (sun.shadow.matrix.elements[i] - matrix.elements[i]) * sun.shadow.mapSize.x);
      player.x -= .17;
      camera.rotateY(-.2);
      const programs = renderer.info.programs.length;
      ctx.gfx.shadows = false;
      ctx.bus.emit('gfx', ctx.gfx);
      modules.nature.update(0);
      const off = pixels();
      let darker = 0;
      for (let i = 0; i < lit.length; i += 4) if (off[i] - lit[i] > 25) darker++;
      return { compiled: renderer.info.programs.length - programs, casters: [...casters].sort(), shift, darker, depth: ctx.gfx.depth, active: sun.castShadow, errors: quyca.errors };
    });
    console.log(result);
    assert.deepEqual([...errors, ...result.errors], []);
    assert.deepEqual(result.casters, ['edificios', 'personas', 'vehículos']);
    assert.ok(result.shift.every(x => Math.abs(x - Math.round(x)) < .001));
    assert.equal(result.active, false);
    assert.equal(result.compiled, 0);
    assert.ok(result.darker > 5000);
  } finally { await close(); }
}
