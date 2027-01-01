import { models } from '../life/models.js';
import { traffic } from '../life/traffic.js';
import { wildlife } from '../life/wildlife.js';
import { barrio } from '../life/barrio.js';

export function create(ctx,seed=ctx.seed??715) {
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const v=new ctx.THREE.Vector3();
  function visible(p) {
    v.set(p.x,ctx.world.height(p.x,p.z)+1,p.z).project(ctx.camera);
    return v.z<1 && v.z>0 && Math.abs(v.x)<1.2 && Math.abs(v.y)<1.3;
  }
  const render=models(ctx);
  const fleet=traffic(ctx,rand,visible,seed), fauna=wildlife(ctx,rand,visible);
  const street=barrio(ctx,fleet.district);
  function update(dt) {
    if(!(dt>0)) return;
    ctx.camera.updateMatrixWorld();
    fauna.update(dt,fleet.cars);
    fleet.update(dt,fauna.actors);
    const neighbors=street.update(dt,fleet.cars,fauna.actors);
    render(dt,fleet.cars,fauna.actors.concat(fleet.drivers,neighbors),street);
  }
  function near(x,z,r,kind) {
    return [...ctx.dynamic.values()].filter(a=>(!kind||a.kind===kind)&&(a.x-x)**2+(a.z-z)**2<=r*r);
  }
  return {take:fleet.take,update,near,startCrabs:fauna.startCrabs,snapshot:fleet.snapshot,apply:fleet.apply,next:fleet.next,
    damage:street.damage,sources:street.sources,
    ...(ctx.test?{line:fleet.line,district:fleet.district,street}: {})};
}
