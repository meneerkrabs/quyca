import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { open } from './browser.mjs';

const dir = process.env.SCREENS || 'dist/schermen';
await mkdir(dir,{ recursive:true });
let atlas;
for (const quality of ['laag','hoog']) {
  const { page, errors, close } = await open({ query:`test&kwaliteit=${quality}` });
  try {
    page.on('console',m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.evaluate(() => window.quyca.ctx.renderer.setAnimationLoop(null));
    await page.evaluate(async () => {
      const {ctx,modules} = window.quyca, casas = modules.buildings;
      const cerca = () => ctx.scene.children.filter(m=>m.name==='casas-cerca');
      for (let i=0;i<120 && casas.pending;i++) {
        await new Promise(requestAnimationFrame);
        casas.update();
      }
      if (!cerca().length || cerca().length>20) throw Error('Se cargaron barrios fuera de alcance');
      const anteriores = cerca();
      const publicados = new Set(anteriores);
      let bajas = 0;
      for (const m of anteriores) m.geometry.addEventListener('dispose',()=>bajas++);
      Object.assign(ctx.player,{x:1894,z:-4758});
      casas.update();
      if (!ctx.scene.children.some(m=>m.name==='casas-lejos' && m.visible && m.geometry.boundingSphere.center.z< -4200))
        throw Error('Falta el respaldo al viajar');
      for (let i=0;i<120 && (casas.pending || bajas<anteriores.length);i++) {
        await new Promise(requestAnimationFrame);
        const antes = bajas;
        casas.update();
        const nuevos = cerca().filter(m=>!publicados.has(m));
        if (nuevos.length>1 || bajas-antes>1) throw Error('Demasiados cambios en un cuadro');
        for (const m of nuevos) publicados.add(m);
      }
      if (bajas!==anteriores.length || !cerca().some(m=>m.visible)) throw Error('No cambió el barrio');
    });
    const actual = await page.evaluate(() => {
      const signs = quyca.ctx.scene.children.find(m=>m.material?.map?.image?.width===2048 &&
        m.material.map.image.height%48===0 && m.material.map.isCanvasTexture);
      return signs.material.map.image.toDataURL();
    });
    if (atlas) assert.ok(actual===atlas,'Mismo atlas para todos los perfiles');
    atlas = actual;
    let day;
    for (const [name,x,z,dx,dz] of [
      ['centro',1894,-4758,-1,.3], ['luis',691,1050,1,-.7], ['loma',-200,-2500,1,.4], ['sur',-1577.8,6573.8,-1,-.1],
      ['carrera',2021.1,-4943.1,.95,.34], ['blum',2107,-4855,.87,-.5], ['pista',1417,-5412,-.86,.5], ['hotel',0,0,0,0], ['barrack',-151,-2476.4,.46,-1], ['calle',710.3,1028.1,.58,.82], ['noche',-151,-2476.4,.46,-1],
    ]) {
      const result = await page.evaluate(async ({x,z,dx,dz,name}) => {
        const game = window.quyca, { ctx, modules } = game;
        const { world, camera, renderer, scene } = ctx;
        if (name === 'hotel') {
          const s = modules.buildings.styleOf(647), a = s.outline[s.front], b = s.outline[(s.front+1)%s.outline.length];
          const w = Math.hypot(a[0]-b[0],a[1]-b[1]);
          dx = (a[1]-b[1])/w; dz = (b[0]-a[0])/w;
          x = (a[0]+b[0])/2-11*dx; z = (a[1]+b[1])/2-11*dz;
        }
        Object.assign(ctx.player,{x:x-dx*45,z:z-dz*45}); ctx.clock.hours = name === 'noche' ? 21 : 10;
        game.step(0);
        Object.assign(ctx.player,{x,z}); modules.buildings.update(); modules.roads.update();
        for (let i=0;i<180 && modules.buildings.pending;i++) {
          await new Promise(requestAnimationFrame);
          modules.buildings.update();
        }
        if (modules.buildings.pending) throw Error('El detalle no llegó');
        const h = world.height(x,z)+1.85;
        camera.position.set(x,h,z); camera.lookAt(x+dx,h+.025,z+dz);
        renderer.render(scene,camera);
        if (!scene.children.some(m=>m.name==='casas-cerca' && m.visible && m.geometry.attributes.surface.array===null))
          throw Error('No se liberó la copia de CPU');
        let bytes = 0, textures = 0;
        // Reken met het type als de kopie in de browser al is vrijgegeven.
        const size = a => a.array?.byteLength ?? a.count*a.itemSize*(a.normalized ? 1 : 4);
        const seen = new Set();
        scene.traverse(o => {
          const map = o.material?.map;
          if (map && !seen.has(map)) {
            seen.add(map);
            textures += Math.ceil(map.image.width*map.image.height*4*(map.generateMipmaps ? 4/3 : 1));
          }
          bytes += o.instanceMatrix?.array.byteLength || 0;
          const g = o.geometry;
          if (!g || seen.has(g)) return;
          seen.add(g); bytes += g.index ? size(g.index) : 0;
          for (const a of Object.values(g.attributes)) bytes += size(a);
        });
        return { bytes,textures,...game.info, errors:game.errors, count:modules.buildings.heights.length,
          crossings:modules.roads.estimatedCrossings?.length, lamps:modules.roads.lamps?.count, image:renderer.domElement.toDataURL('image/jpeg',.91).split(',')[1] };
      },{ x,z,dx,dz,name });
      const { image, ...stats } = result;
      console.log(quality,name,stats.calls,stats.triangles,stats.lamps,stats.crossings,stats.bytes,stats.textures);
      if (name === 'barrack') day = image;
      if (name === 'noche') assert.notEqual(image,day);
      await writeFile(`${dir}/${quality}-${name}.jpg`,Buffer.from(image,'base64'));
      assert.deepEqual([...errors,...stats.errors],[]);
      assert.equal(stats.count,20595); assert.ok(stats.lamps>0); assert.ok(stats.crossings>0);
      if (quality === 'laag') assert.ok(stats.calls<=120 && stats.triangles<=600000 && stats.bytes+stats.textures<=250e6);
    }
  } finally { await close(); }
}
