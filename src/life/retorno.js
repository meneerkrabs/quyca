import { radios } from './giro.js';
import { muro, ocupa, touches } from '../drive/cuerpo.js';

export const fondo=c=>c.next?.b===c.edge.a;
export const reserva=c=>radios[c.kind]+c.end+c.r+1.6;
const lateral=(c,e)=>(c.z-e.a.z)*e.dx-(c.x-e.a.x)*e.dz;
const rumbo=(c,e)=>Math.atan2(c.dx*e.dz-c.dz*e.dx,c.dx*e.dx+c.dz*e.dz);

// Un arco de radio firmado R desplaza el centro R(cos b - cos a)
// en la normal derecha. Cambiar de marcha y de volante a la vez permite
// seguir aumentando el ángulo sin salir del ancho disponible.
function arco(c,e,a,b,r) {
  const u=r*(Math.sin(b)-Math.sin(a)), v=r*(Math.cos(b)-Math.cos(a));
  return {x:c.x+u*e.dx-v*e.dz,z:c.z+u*e.dz+v*e.dx,
    dx:e.dx*Math.cos(b)+e.dz*Math.sin(b),dz:e.dz*Math.cos(b)-e.dx*Math.sin(b),
    r:c.r,end:c.end,s:c.s+u};
}
function cabe(p,e) {
  const l=p.end+p.r, cos=Math.abs(e.dx*p.dx+e.dz*p.dz), sin=Math.abs(e.dx*p.dz-e.dz*p.dx);
  return Math.abs(lateral(p,e))+sin*l+cos*p.r<=e.road.width/2 && p.s+cos*l+sin*p.r<=e.length;
}
function plan(c,wall) {
  const e=c.edge, inicio=rumbo(c,e), y=lateral(c,e), radio=radios[c.kind]+.01;
  for(let n=1;n<=23;n+=2) {
    const r=n===1?Math.max(radio,y):radio;
    const h=(r*(1+Math.cos(inicio))-y-e.offset)/(2*(n-1));
    let a=inicio,p=c;
    const pasos=[];
    for(let i=0;i<n;i++) {
      const signo=i%2?-1:1;
      const b=i===n-1?Math.PI:Math.acos(Math.cos(a)-(i?2*h:y+h)/r);
      if(!(b>a)) break;
      let libre=true;
      for(let k=1;k<=32;k++) {
        const q=arco(p,e,a,a+(b-a)*k/32,signo*r);
        if(!cabe(q,e) || muro(q,wall)) { libre=false; break; }
      }
      if(!libre) break;
      pasos.push({b,r:signo*r}); p=arco(p,e,a,b,signo*r); a=b;
    }
    if(pasos.length===n) return pasos;
  }
}
export function retornar(c,dt,ctx,cars,walkers,route) {
  const e=c.edge, wall=ctx.drive?.space?.wall;
  if(!c.retorno && !(c.esperaPlan>0)) {
    c.retorno=plan(c,wall); c.esperaPlan=.8;
  }
  const parar=()=>{ c.speed=c.vx=c.vz=0; c.wait+=dt; };
  if(!c.retorno) { c.esperaPlan-=dt; return parar(); }
  const {b,r}=c.retorno[0];
  const a=rumbo(c,e), restante=(b-a)*Math.abs(r);
  const v=Math.min(3,1.24*Math.abs(r),Math.abs(c.speed)+dt*3,Math.sqrt(8*restante),restante/dt);
  const fin=v*dt>=restante-1e-8, angulo=fin?b:a+v*dt/Math.abs(r);
  const p=arco(c,e,a,angulo,r);
  const riesgo=o=>o && !o.air && !o.water && !o.small && ocupa(p,o);
  if(!cabe(p,e) || muro(p,wall) || cars.some(o=>o!==c && touches(p,o)) || riesgo(ctx.player) ||
    riesgo(ctx.drive?.parked) || walkers.some(riesgo) || [...ctx.peers.values()].some(riesgo)) return parar();
  Object.assign(c,p); c.speed=Math.sign(r)*v; c.vx=c.dx*c.speed; c.vz=c.dz*c.speed;
  c.volante=-Math.sign(r)*.53; c.wait=0; c.lado=lateral(c,e)-e.offset;
  if(fin) {
    c.retorno.shift();
    if(!c.retorno.length) {
      c.retorno=null; c.edge=c.next; c.prev=c.edge; c.s=e.length-c.s;
      c.next=route(c.edge,c.type===9); c.lado=lateral(c,c.edge)-c.edge.offset;
    } else c.cambio=.2;
  }
}

// Un ramal termina en un nodo sin salida y empieza en el primer cruce.
// Las dos direcciones comparten el cupo, incluida la fila que sale.
export function ramales(edges) {
  for(const ultimo of edges) {
    if(ultimo.b.degree!==1 || ultimo.ramal) continue;
    const rama={ultimo,longitud:0};
    let e=ultimo;
    while(e && !e.ramal) {
      rama.longitud+=e.length; e.ramal=rama;
      const inversa=e.b.out.find(o=>o.b===e.a);
      if(inversa) inversa.salida=rama;
      if(e.a.degree!==2) break;
      const previo=e.a.out.find(o=>o.b!==e.b);
      e=previo?.b.out.find(o=>o.b===previo.a);
    }
    rama.cupo=Math.max(1,Math.floor(rama.longitud/55));
  }
}
export function admitir(e,bus,cars) {
  if(!e.ramal) return true;
  const {ultimo,cupo}=e.ramal;
  if(ultimo.length<(bus?18:10) || ultimo.road.width<(bus?9:4.8)) return false;
  let ocupados=0;
  for(const c of cars) if(c.edge?.ramal===e.ramal || c.edge?.salida===e.ramal || c.next?.ramal===e.ramal) ocupados++;
  return ocupados<cupo;
}
