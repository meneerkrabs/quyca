import { open } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const dir = 'dist/natuur';
await mkdir(dir,{recursive:true});
for (const mobile of [true,false]) {
  const { page, close, errors } = await open({mobile});
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  try {
    console.log(await page.evaluate(() => {
      const {ctx, modules, errors} = window.quyca;
      if (errors.length) throw Error(errors.join());
      ctx.renderer.setAnimationLoop(null);
      const n = modules.nature;
      n.setTime('fixed',12);
      n.setWeather('clear');
      n.update(30);
      ctx.net.host = false;
      ctx.clock.hours = 3;
      n.setTime('real'); n.update(1);
      if (ctx.clock.hours !== 3) throw Error('host');
      ctx.net.host = true;
      const {scene, player, sea} = ctx;
      for (const o of scene.children) if (o.isMesh && !o.isInstancedMesh && !o.name && !o.material.isShaderMaterial) o.visible=false;
      if (modules.roads.mesh) modules.roads.mesh.visible=false;
      const {fog,background} = scene;
      ctx.camera.position.set(1400,-1.5,-2430);
      ctx.camera.lookAt(1401,1,-2430);
      player.underwater = 1;
      scene.fog = null; sea.floor.visible = false;
      scene.background = null;
      modules.terrain.update(1); n.update(1);
      if (scene.fog || scene.background || sea.floor.visible || scene.children.some(o=>o.isLight && o.visible && o.intensity>0)) throw Error('duiken');
      if (modules.terrain.sea.material.side !== ctx.THREE.DoubleSide) throw Error('onderkant');
      ctx.renderer.render(scene,ctx.camera);
      player.underwater = 0; n.update(1);
      if (scene.fog !== fog || scene.background !== background) throw Error('mist');
      sea.floor.visible = true;
      const g = modules.terrain.sea.geometry, pos = g.attributes.position;
      for (let i=0; i<g.index.count; i+=111) {
        let x=0,y=0,z=0;
        for(let j=0;j<3;j++) {
          const k=g.index.getX(i+j);
          x+=pos.getX(k)/3; y+=pos.getY(k)/3; z+=pos.getZ(k)/3;
        }
        if (Math.abs(n.seaHeight(x,z)-y)>0.0001 || sea.height !== n.seaHeight) throw Error('golf');
      }
      return [ctx.quality,n.trunks.length];
    }));
    for (const [view,h] of [['ochtend',6.9],['middag',12.4],['zonsondergang',18.11],['nacht',21],['bui',14],['bos',11],['strand',15],['mist',9]]) {
      const info = await page.evaluate(([view,h]) => {
        const {ctx, modules} = window.quyca;
        const {player,camera,renderer,scene} = ctx;
        const n = modules.nature;
        n.setTime('fixed',h); n.setWeather(view==='bui'?'storm':view==='mist'?'fog':'clear');
        const [x,y,z,tx,ty,tz] = {
          ochtend:[1380,20,-2430,1550,5,-2370], middag:[1380,155,-2430,1550,10,-2370],
          zonsondergang:[-1588,6,2500,-1750,5,2560], nacht:[182,6,1980,285,99,2040],
          bui:[217,12,1980,138,4,2270], bos:[-1220,95,-2100,-1450,39,-1890],
          strand:[151,6,2090,120,6,2260], mist:[151,6,2090,120,6,2260],
        }[view];
        camera.position.set(x,y,z); camera.lookAt(tx,ty,tz);
        Object.assign(player,{x,y:ctx.world.height(x,z),z});
        modules.terrain.update(30); n.update(30);
        renderer.info.autoReset=false; renderer.info.reset();
        renderer.render(scene,camera);
        const logs = renderer.info.programs.flatMap(p => p.diagnostics?.runnable===false ? [p.diagnostics.fragmentShader.log,p.diagnostics.vertexShader.log] : []);
        return {...window.quyca.info, errors:[...window.quyca.errors,...logs], wet:ctx.weather.wet};
      },[view,h]);
      console.log(view,info);
      // De hele wereld is zichtbaar, dus geldt het budget van het hele spel.
      if (mobile) assert.ok(info.calls<=120 && info.triangles<=600000);
      if (view==='bui') assert.ok(info.wet>0.8);
      assert.deepEqual([...errors,...info.errors],[]);
      await page.screenshot({path:`${dir}/${mobile?'laag':'hoog'}-${view}.png`});
    }
  } finally { await close(); }
}
