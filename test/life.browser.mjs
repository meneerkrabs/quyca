import { open } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const {page,errors,close}=await open({query:'test&kwaliteit=laag'});
try {
  await mkdir('dist/schermen',{recursive:true});
  for(const [name,x,z] of [['centro',2021,-4943],['strand',1800,-5191],['krabben',-1507,1825],['rijders',2021,-4943]]) {
    const result=await page.evaluate(({name,x,z})=>{
      const {ctx,modules,errors}=window.quyca, {camera,renderer,world,scene,player}=ctx;
      renderer.setAnimationLoop(null);
      Object.assign(player,{x,z});
      const life=modules.life;
      life.update(.05);
      if(name==='krabben') life.startCrabs();
      for(let i=0;i<(name==='krabben'?320:16);i++) life.update(.05);
      const kind={centro:'scooter',strand:'mens',krabben:'krab'}[name];
      const actors=life.near(x,z,140,kind).filter(o=>name!=='strand'||o.home.beach);
      if(name==='rijders') {
        actors.splice(0,actors.length,...life.near(x,z,400).filter(o=>o.helmet===false));
        actors.sort((a,b)=>b.passengers-a.passengers || +b.armHelmet-+a.armHelmet);
      }
      const a=name==='rijders'?actors[0]:actors.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
      const y=world.height(a.x,a.z), crab=name==='krabben';
      camera.position.set(a.x-a.dx*(crab?3:6)+a.dz*(crab?1:3),y+(crab?1.2:2.4),a.z-a.dz*(crab?3:6)-a.dx*(crab?1:3));
      if(name==='rijders') camera.position.set(a.x+2.35*a.dz+1.15*a.dx,y+1.45,a.z-2.35*a.dx+1.15*a.dz);
      if(name==='strand') camera.position.set(a.x-5,y+2.5,a.z+5);
      if(crab) camera.position.set(a.x+a.dz*4,y+1.4,a.z-a.dx*4);
      camera.lookAt(a.x,y+(crab?.12:.9),a.z);
      renderer.render(scene,camera);
      const meshes=scene.children.filter(o=>/^(life|people|vehicles|animals)/.test(o.name) && o.visible && o.count);
      return {errors,calls:meshes.length,triangles:meshes.reduce((n,o)=>n+o.count*(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0)};
    },{name,x,z});
    console.log(name,result);
    assert.deepEqual(result.errors,[]);
    assert.ok(result.calls>0 && result.calls<=45 && result.triangles>0 && result.triangles<=120000);
    await page.screenshot({path:`dist/schermen/life-${name}.png`});
  }
  assert.deepEqual(errors,[]);
} finally { await close(); }
