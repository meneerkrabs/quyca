import { open } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

await mkdir('dist/schermen/isla', {recursive:true});
for (const mobile of [false,true]) {
  const {page,close,errors}=await open({mobile});
  try {
    for (const kind of ['lobito','anolis']) {
      const result=await page.evaluate(({kind,mobile})=>{
        const {ctx,step}=quyca, {renderer,scene,camera,player,life}=ctx;
        renderer.setAnimationLoop(null);
        const pose={x:1800,z:-5191,yaw:0};
        Object.assign(player,pose);
        ctx.bus.emit('teleport',pose);
        step(.03);
        const list=life.near(player.x,player.z,55,kind);
        const a=list[0];
        if (!a) throw Error(kind+' ausente');
        const perch=!!a.perch;
        const y=perch ? ctx.world.height(a.x,a.z)+a.perch : ctx.drive.space.ground(a.x,a.z)+.015;
        const d=mobile ? (perch ? .34 : .52) : .28;
        camera.position.set(a.x+d*(a.dz-(perch?.56:-.3)*a.dx),y+(perch?.02:d*.45),a.z+d*(-a.dx-(perch?.56:-.3)*a.dz));
        camera.lookAt(a.x-(perch?0:.049*a.dx),y-(perch?.047:0),a.z-(perch?0:.049*a.dz));
        life.update(.001);
        renderer.render(scene,camera);
        const meshes=scene.children.filter(o=>/^(life|people|vehicles|animals)/.test(o.name) && o.visible && o.count);
        return {kind,mobile,count:scene.getObjectByName('animals:'+kind).count,
          calls:meshes.length,triangles:meshes.reduce((n,o)=>n+o.count*(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0),
          total:renderer.info.render.calls,totalTri:renderer.info.render.triangles};
      },{kind,mobile});
      console.log(result);
      assert.ok(result.count>0);
      if (mobile) assert.ok(result.calls<=45 && result.triangles<=250000);
      await page.screenshot({path:`dist/schermen/isla/${kind}-${mobile?'movil':'escritorio'}.png`});
    }
    assert.deepEqual(errors,[]);
  } finally { await close(); }
}
