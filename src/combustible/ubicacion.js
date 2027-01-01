import { inside } from '../world.js';

function proyectar(x,z,[a,b],[c,d]) {
  const l = Math.hypot(c-a,d-b) || 1, u = (c-a)/l, v = (d-b)/l;
  const t = Math.min(l,Math.max(0,(x-a)*u+(z-b)*v));
  return { x:a+t*u,z:b+t*v,u,v,dist:Math.hypot(x-a-t*u,z-b-t*v) };
}
// Dos círculos conservadores: la bahía incluye el carro y el surtidor.
export function ubicar(l, mundo) {
  const tramos = [], zonas = [];
  for (const r of mundo.roads) {
    for (let i=1;i<r.line.length;i++) {
      const a=r.line[i-1], b=r.line[i], p=proyectar(l.x,l.z,a,b);
      if (p.dist < 185) tramos.push({ ...p,a,b,r });
    }
  }
  for (const f of [...mundo.buildings,...mundo.areas.filter(a=>/water|military|river|wetland|reservoir/.test(a.kind))]) {
    if (f.ring.some(([x,z])=>Math.abs(x-l.x)<200 && Math.abs(z-l.z)<200) || inside(l.x,l.z,f.ring) ||
        f.ring.some((a,i,r)=>proyectar(l.x,l.z,a,r[(i+1)%r.length]).dist<185)) zonas.push(f.ring);
  }
  function libre(x,z,radio,acceso=false) {
    if (!acceso && tramos.some(t=>proyectar(x,z,t.a,t.b).dist < radio+t.r.width/2)) return false;
    for (const i of [-1,0,1]) for (const j of [-1,0,1])
      if (!mundo.onLand(x+i*radio,z+j*radio)) return false;
    return !zonas.some(r=>inside(x,z,r) || r.some((a,i)=>proyectar(x,z,a,r[(i+1)%r.length]).dist<radio));
  }
  for (const p of tramos.sort((a,b)=>a.dist-b.dist)) {
    if (p.dist>150 || p.r.bridge || p.r.tunnel || /foot|path|cycle|steps|pedestrian|runway|taxiway/.test(p.r.kind)) continue;
    const {u,v}=p, lado = Math.sign((l.z-p.z)*u-(l.x-p.x)*v) || 1;
    for (const signo of [lado,-lado]) for (const grande of [true,false]) {
      const radio = grande ? 5 : 2.4, d=p.r.width/2+radio+.25;
      const x=p.x-v*d*signo, z=p.z+u*d*signo;
      if (!libre(x,z,radio) || !libre(x-v*signo*2.5,z+u*signo*2.5,1)) continue;
      let paso=true;
      for (let i=0;i<d;i++) if (!libre(p.x-v*i*signo,p.z+u*i*signo,1.3,true)) paso=false;
      if (paso) return {x,z,grande,dx:-v*signo,dz:u*signo,via:[p.x,p.z]};
    }
  }
  return null;
}
