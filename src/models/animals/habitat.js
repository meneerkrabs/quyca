import { inside } from '../../world.js';

// El eje local +Z apunta hacia arriba; la barriga queda hacia (dx,dz).
export function perchas({player,world,trunks}) {
  let tree, wall, dt=32, dw=32;
  for (const {x,z,r} of trunks ?? []) {
    if (r<.27 || r>.43) continue;
    const d=Math.hypot(x-player.x,z-player.z);
    if (d<1 || d>=dt) continue;
    dt=d;
    const dx=(x-player.x)/d, dz=(z-player.z)/d;
    // Sección hexagonal del tronco, más estrecha a un metro de altura.
    tree={x:x-dx*r*.85,z:z-dz*r*.85,dx,dz};
  }
  for (const {ring} of world.buildings ?? []) {
    if (Math.abs(ring[0][0]-player.x)>65 || Math.abs(ring[0][1]-player.z)>65) continue;
    let [u,v]=ring.at(-1);
    for (const [a,b] of ring) {
      const x=(u+a)/2,z=(v+b)/2, w=Math.hypot(a-u,b-v), d=Math.hypot(x-player.x,z-player.z);
      if (w>2 && d<dw && d>1) {
        let dx=(b-v)/w, dz=(u-a)/w;
        if (!inside(x+.01*dx,z+.01*dz,ring)) { dx=-dx; dz=-dz; }
        if ((x-player.x)*dx+(z-player.z)*dz>0) {
          dw=d;
          wall={x:x-.002*dx,z:z-.002*dz,dx,dz};
        }
      }
      u=a; v=b;
    }
  }
  return [tree,wall].filter(Boolean);
}

export function carrera(a,dt,t,range,threat,space) {
  if (range<2.8) {
    if (range>0) { a.dx=(a.x-threat.x)/range; a.dz=(a.z-threat.z)/range; }
    a.sprint=.36;
  }
  a.sprint=Math.max(0,(a.sprint||0)-dt);
  let speed=a.sprint ? 3.6 : 0;
  if (!speed && Math.sin(3*t)>.53) {
    const h=a.home, u=2*Math.sin(t*.87), x=h.x+h.dx*u-a.x, z=h.z+h.dz*u-a.z;
    const d=Math.hypot(x,z);
    if (d>.04) { a.dx=x/d; a.dz=z/d; speed=Math.min(1.65,d/dt); }
  }
  const x=a.x+a.dx*speed*dt, z=a.z+a.dz*speed*dt;
  if (space && speed && (space.shore(x,z) || space.wall(x,z,a.r))) speed=0;
  return speed;
}

export function suelo(space,a) {
  const road=space.at(a.x,a.z);
  const dirt=road && /^(unpaved|dirt|ground|sand|gravel|compacted)$/.test(road.surface);
  return space.ground(a.x,a.z)+(road ? dirt ? .048 : .062+road.width*.004 : .003);
}
