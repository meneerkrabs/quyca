import { inside } from '../world.js';

function proyectar(x,z,[a,b],[c,d]) {
  const l = Math.hypot(c-a,d-b) || 1, u = (c-a)/l, v = (d-b)/l;
  const t = Math.min(l,Math.max(0,(x-a)*u+(z-b)*v));
  return { x:a+t*u,z:b+t*v,u,v,dist:Math.hypot(x-a-t*u,z-b-t*v) };
}
// Las dos marchas usan la misma pendiente absoluta. La cota anterior importa
// en cruces a distinto nivel, por eso se recorre también en sentido contrario.
export function medir(p,ground) {
  const [a,b]=p.via, largo=Math.hypot(p.x-a,p.z-b), n=Math.ceil(largo/.2);
  let salto=0, pendiente=0, desnivel=0;
  for (const sentido of [1,-1]) {
    let previo, inicial, nivel;
    for (let i=0;i<=n;i++) {
      const f=sentido>0 ? i/n : 1-i/n;
      const x=a+(p.x-a)*f,z=b+(p.z-b)*f;
      const y=ground(x,z,nivel,p);
      // El salto se mide en el suelo, pero el selector recibe la Y del vehículo.
      nivel=ground.nivel?.(x,z,y,nivel) ?? y;
      if (i===0) inicial=y;
      else salto=Math.max(salto,Math.abs(y-previo));
      previo=y;
    }
    desnivel=Math.max(desnivel,Math.abs(previo-inicial));
  }
  pendiente=salto*n/largo;
  return {desnivel,salto,pendiente};
}
function estable(p,mundo) {
  const {ground}=mundo;
  const {salto,pendiente}=medir(p,ground);
  if (!(salto<=.35 && pendiente<=.04)) return false;
  const {x,z,dx,dz,grande}=p, y=ground(x,z);
  function altura(u,v) {
    const a=x+dx*u+dz*v,b=z+dz*u-dx*v;
    if (mundo.piso && !(Math.abs(mundo.piso(a,b)-y+1.5)<1.6)) return NaN;
    return ground(a,b,y,p);
  }
  if (!Number.isFinite(altura(0,0))) return false;
  if (mundo.piso) {
    const [a,b]=p.via,n=Math.ceil(Math.hypot(x-a,z-b)/.5);
    for (let i=0;i<=n;i++) {
      const X=a+(x-a)*i/n,Z=b+(z-b)*i/n;
      if (mundo.piso(X,Z)>ground(X,Z,y,p)+.1) return false;
    }
  }
  // El carrito sin freno no debe rodar mientras se abre el diálogo.
  if (!(Math.abs(altura(1,0)-altura(-1,0))<.10)) return false;
  for (const lado of [-1,1]) {
    if (!(Math.abs(altura(0,lado)-y)<.13)) return false;
    const h=grande ? altura(2.65,lado*2.7) : altura(lado*.8,2.5);
    if (!(Math.abs(h-y)<.17)) return false;
  }
  return true;
}
// Dos círculos conservadores: la bahía incluye el carro y el surtidor.
export function ubicar(l, mundo) {
  const tramos = [], zonas = [];
  for (const r of mundo.roads) {
    for (let i=1;i<r.line.length;i++) {
      const a=r.line[i-1], b=r.line[i];
      if (Math.min(a[0],b[0])>l.x+210 || Math.max(a[0],b[0])<l.x-210 ||
          Math.min(a[1],b[1])>l.z+210 || Math.max(a[1],b[1])<l.z-210) continue;
      const p=proyectar(l.x,l.z,a,b);
      if (p.dist < 210) tramos.push({ ...p,a,b,r });
    }
  }
  for (const f of [...mundo.buildings,...mundo.areas.filter(a=>/water|military|river|wetland|reservoir|private|restricted|prison/.test(a.kind))]) {
    if (f.ring.every(a=>a[0]>l.x+195) || f.ring.every(a=>a[0]<l.x-195) ||
        f.ring.every(a=>a[1]>l.z+195) || f.ring.every(a=>a[1]<l.z-195)) continue;
    if (f.ring.some(([x,z])=>Math.abs(x-l.x)<200 && Math.abs(z-l.z)<200) || inside(l.x,l.z,f.ring) ||
        f.ring.some((a,i,r)=>proyectar(l.x,l.z,a,r[(i+1)%r.length]).dist<185)) zonas.push(f.ring);
  }
  const arboles=(mundo.trees||[]).filter(t=>Math.abs(t.x-l.x)<185 && Math.abs(t.z-l.z)<185);
  function libre(x,z,radio,acceso=false) {
    if (arboles.some(t=>Math.hypot(t.x-x,t.z-z)<radio+t.r)) return false;
    if (!acceso && tramos.some(t=>proyectar(x,z,t.a,t.b).dist < radio+t.r.width/2)) return false;
    for (const i of [-1,0,1]) for (const j of [-1,0,1])
      if (!mundo.onLand(x+i*radio,z+j*radio)) return false;
    return !zonas.some(r=>inside(x,z,r) || r.some((a,i)=>proyectar(x,z,a,r[(i+1)%r.length]).dist<radio));
  }
  tramos.sort((a,b)=>a.dist-b.dist);
  // En la segunda pasada alejar la entrada de la esquina del segmento.
  for (const mover of [false,true]) for (const tramo of tramos) {
    if (tramo.dist>150) break;
    const p=mover ? {...tramo,...proyectar((tramo.a[0]+tramo.b[0])/2,(tramo.a[1]+tramo.b[1])/2,tramo.a,tramo.b)} : tramo;
    if (mover && Math.hypot(l.x-p.x,l.z-p.z)>150) continue;
    if (p.dist>150 || p.r.bridge || p.r.tunnel || /foot|path|cycle|steps|pedestrian|runway|taxiway/.test(p.r.kind)) continue;
    const {u,v}=p, lado = Math.sign((l.z-p.z)*u-(l.x-p.x)*v) || 1;
    for (const signo of [lado,-lado]) for (const grande of [true,false]) {
      const radio = grande ? 5 : 2.13, d=p.r.width/2+radio+(grande ? .25 : .01);
      const x=p.x-v*d*signo, z=p.z+u*d*signo;
      const dx=-v*signo,dz=u*signo;
      if (!libre(x,z,radio) || !libre(x+2.5*(grande?dx:dz),z+2.5*(grande?dz:-dx),1.6)) continue;
      let paso=true;
      for (let i=0;i<d;i+=.5) if (!libre(p.x-v*i*signo,p.z+u*i*signo,1.5,true)) { paso=false; break; }
      if (!paso) continue;
      const n=a=>Number(a.toFixed(3));
      const bahia={x:n(x),z:n(z),grande,dx:n(dx),dz:n(dz),via:[n(p.x),n(p.z)]};
      if (estable(bahia,mundo)) return bahia;
      mundo.descarte='Sin acceso estable o apoyo nivelado en 150 m';
    }
  }
  return null;
}