import { muro, ocupa } from '../drive/cuerpo.js';
// Distancias longitudinales sobre la recta; positivo hacia la izquierda.
export function patience(kind) {
  return kind==='motor'||kind==='scooter' ? .45 : kind==='bus' ? 6 : 2.8;
}
// La red sustituye la pose interpolada de cada par en cada fotograma.
export function sameObstacle(a,b) {
  return a===b || (!!a && !!b && a.mode==='voertuig' && b.mode===a.mode && b.vehicle===a.vehicle &&
    (a.x-b.x)**2+(a.z-b.z)**2<.25);
}
export function stationary(o) {
  if (o.dwell || o.reserved || o.busy || o.mode==='bus' || o.pass || o.vehicle==='bus') return false;
  if (o.fall) return true;
  if (o.edge || o.type!=null) return false; // Una fila normal no se adelanta.
  return (o.mode==='voertuig' || o.vehicle && o.vehicle!=='voet' || o.parked) && Math.abs(o.speed||0)<.25;
}
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export function lateral(plan,s) {
  const {start,initial,width,at,back,end}=plan;
  return (initial+(width-initial)*smooth((s-start)/Math.max(.1,at-start)))*(1-smooth((s-back)/(end-back)));
}
export function maneuver(e,s,r,end,o,initial=0) {
  const at=(o.x-e.a.x)*e.dx+(o.z-e.a.z)*e.dz;
  const back=at+end+(o.end??1.2)+1.7;
  return {start:s,initial,width:2*e.offset,at:Math.max(s+.2,at-end-1),back,end:back+7,obstacle:o};
}
export function clear(ctx,e,s,r,end,plan,self,walkers=[]) {
  if (e.offset<r+.32 || e.offset<1.25 || plan.end+end+r+2>e.length ||
      (e.a.degree>2 && s<end+4)) return false;
  const {dx,dz}=e, x=e.a.x+s*dx, z=e.a.z+s*dz;
  const distance=plan.end-s, time=distance/4+1.6;
  const target=plan.obstacle;
  if(Math.abs((target.x-x)*dz-(target.z-z)*dx-e.offset)<r+(target.r??1.1)+.2) return false;
  function conflict(o) {
    if (!o || o===self || o===plan.obstacle || o.air || o.water || o.small) return false;
    const a=o.x-x,b=o.z-z, along=a*dx+b*dz, side=a*dz-b*dx;
    const margin=(o.r??1.2)+(o.end??1.1)+r+end+.5;
    // Un seguidor del mismo carril frena antes del inicio reservado.
    if(o.edge===e && !o.pass && along< -margin-2 && self.edge===e) return false;
    const vx=o.vx??(-Math.sin(o.yaw||0)*(o.speed||0)), vz=o.vz??(-Math.cos(o.yaw||0)*(o.speed||0));
    const to=along+time*(vx*dx+vz*dz), across=side+time*(vx*dz-vz*dx);
    if (Math.min(along,to)>distance+margin || Math.max(along,to)<-margin) return false;
    const limit=e.offset+r+(o.r??1.2)+.25;
    return Math.min(side,across)<limit && Math.max(side,across)>-limit;
  }
  if (conflict(ctx.player) || conflict(ctx.drive?.parked)) return false;
  for (const o of ctx.peers.values()) if (conflict(o)) return false;
  for (const o of ctx.dynamic.values()) if (conflict(o)) return false;
  for (const o of walkers) if (conflict(o)) return false;
  const space=ctx.drive?.space;
  if(self.edge===e) {
    // La misma curva y la tangente de la carrocería, no dos carriles rectos.
    for(let i=0;i<=distance+.25;i+=.25) {
      const u=s+i, lado=lateral(plan,u)-e.offset;
      const k=(lateral(plan,u+.001)-lateral(plan,u-.001))/.002, norma=Math.hypot(1,k);
      const pose={x:x+i*dx+lado*dz,z:z+i*dz-lado*dx,dx:(dx+k*dz)/norma,dz:(dz-k*dx)/norma,r,end};
      if(muro(pose,space?.wall,.15) || !plan.movil && ocupa(pose,target)) return false;
    }
  } else if(space) for(let i=-end;i<=distance+end+.5;i+=.5) {
    const side=lateral(plan,s+i)-e.offset;
    if(space.wall(x+i*dx+side*dz,z+i*dz-side*dx,r+.3) ||
        space.wall(x+i*dx+e.offset*dz,z+i*dz-e.offset*dx,r+.3)) return false;
  }
  return true;
}
// Prioridad del carril ocupado; entre dos desvíos cede el de mayor identificador.
// Al sobrepasar el obstáculo conviene terminar la incorporación, no cruzarlo de nuevo.
export function reconsider(ctx,e,s,r,end,plan,self,walkers=[]) {
  const {dx,dz}=e;
  const actors=[ctx.player,ctx.drive?.parked,...ctx.peers.values(),...ctx.dynamic.values(),...walkers];
  let rear=true, danger=false;
  for(const o of actors) {
    if(!o || o===self || o.air || o.water || o.small || sameObstacle(o,plan.obstacle) && (stationary(o) || plan.movil)) continue;
    const x=o.x-self.x,z=o.z-self.z,d=x*dx+z*dz,side=x*dz-z*dx;
    const width=r+(o.r??1.1)+.25, margin=width+end+(o.end??1);
    const vx=o.vx??-Math.sin(o.yaw||0)*(o.speed||0),vz=o.vz??-Math.cos(o.yaw||0)*(o.speed||0);
    const v=vx*dx+vz*dz, drift=vx*dz-vz*dx;
    const a=side+lateral(plan,s)-lateral(plan,s+d);
    if(d<=0 && d>-margin-1.4 && Math.min(Math.abs(a),Math.abs(side))<width+.4) rear=false;
    if(d<=0 || d+Math.min(0,v)*3>plan.end-s+margin || o.pass && self.id<o.id) continue;
    const b=a+drift*1.5;
    if(Math.abs(side)<width || Math.abs(a)<width || a*b<=0 || Math.abs(b)<width ||
      v<0 && Math.abs(side+lateral(plan,s)-plan.width)<width) danger=true;
  }
  if(danger && s<plan.back) plan.retreat=true;
  return {rear,danger};
}