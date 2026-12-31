import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { open } from './browser.mjs';

const dir = process.env.LAND_DIR || 'dist/terreno';
await mkdir(dir, { recursive: true });
const { page, errors, close, loadMs } = await open({ mobile: true });
try {
  const digest = await page.evaluate(async () => {
    const { ctx, modules } = quyca;
    ctx.renderer.setAnimationLoop(null);
    modules.nature.setTime('fixed', 12);
    modules.nature.setWeather('clear');
    const samples = new Float64Array(24000);
    const coast = ctx.world.land.flat();
    for (let i = 0; i < 12000; i++) {
      const [a,b] = coast[i % coast.length];
      const x = i < 6000 ? a + i % 19 - 9 : i * 73 % 3000 - 1500.25;
      const z = i < 6000 ? b + i % 13 - 6 : i * 353 % 9000 - 4500.75;
      samples[2*i] = ctx.sea.bed(x,z);
      samples[2*i+1] = ctx.drive.space.ground(x,z);
    }
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',samples)))
      .map(n => n.toString(16).padStart(2,'0')).join('');
  });
  console.log({ loadMs, digest });
  const results = [];
  for (const pose of [['centro',2021.1,-4943.1], ['norte',1894,-4758], ['luis',691,1050],
    ['loma',-125.6,-2587.3], ['playa',151,2090], ['mar',1200,1050],
    ...[0,1,2,3].map(i => ['isla'+i, -125.6,-2587.3,i])]) {
    const { image, ...stats } = await page.evaluate(([name,x,z,i]) => {
      const { ctx, modules, step } = quyca;
      const { renderer, camera, scene, player } = ctx;
      if (name !== 'mar') {
        const p = { x,z,yaw:0 };
        Object.assign(player,p,{speed:0});
        ctx.bus.emit('teleport',p);
        for (let j=0; j<60; j++) step(1/60);
      }
      const land = modules.terrain.land;
      let triangles = 0, calls = 0;
      if (i !== undefined) {
        camera.position.set(4000*Math.sin(i*Math.PI/2),26000,4000*Math.cos(i*Math.PI/2));
        camera.lookAt(0,0,0);
        camera.near = 10; camera.updateProjectionMatrix();
      } else if (name === 'mar') {
        camera.position.set(x,2,z); camera.lookAt(600,3,z);
      } else if (name === 'playa') {
        camera.position.set(x,ctx.drive.space.ground(x,z+3)+1.7,z+3); camera.lookAt(120,2,2260);
      }
      modules.terrain.update(0);
      modules.nature.update(0);
      if (i !== undefined) scene.fog = null;
      renderer.render(scene,camera);
      land.traverseVisible(o => {
        if (!o.isMesh) return;
        triangles += Math.min(o.geometry.index.count,o.geometry.drawRange.count)/3;
        calls++;
      });
      const stats = {name, triangles, calls, total:quyca.info.calls};
      if (['centro','luis','loma'].includes(name)) {
        // Mirar por la vía más cercana, no desde dentro de una casa o vehículo.
        const space = ctx.drive.space;
        const score = s => Math.hypot(s.a[0]-x,s.a[1]-z);
        const {a,b} = space.segments.filter(s => s.length>15 && s.road.width>=4)
          .reduce((l,r) => score(l)<score(r) ? l : r);
        camera.position.set(a[0],space.ground(...a)+1.7,a[1]);
        camera.lookAt(b[0],space.ground(...b)+1.3,b[1]);
        renderer.render(scene,camera);
      }
      return { ...stats, image:renderer.domElement.toDataURL() };
    },pose);
    results.push(stats);
    await writeFile(`${dir}/${pose[0]}.png`,Buffer.from(image.split(',')[1],'base64'));
  }
  console.table(results);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  console.log(await cdp.send('Runtime.getHeapUsage'));
  assert.deepEqual([...errors,...await page.evaluate(() => quyca.errors)], []);
  assert.ok(await page.evaluate(() => quyca.modules.terrain.land.children.every(({geometry:g}) =>
    g.userData.static && [g.index,...Object.values(g.attributes)].every(a => a.array===null))));
  // 12 000 pares (makeBed, ground), sin redondear. Igual con y sin GPU, en macOS y en Linux:
  // la costa se dibuja en la CPU para que todos los jugadores tengan la misma altura.
  assert.equal(digest, 'f53a85ab13d3631191403ae5a80f36517e196bc49495d4dd03a385a82ea4ecf8');
  for (const row of results.slice(0,3)) {
    assert.ok(row.triangles > 0 && row.triangles <= 50903);
    assert.ok(row.calls <= 9);
  }
  assert.ok(results.every(row => row.total < 120));
} finally { await close(); }