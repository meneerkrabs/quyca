import { point } from './graph.js';
import { lateral } from './pass.js';

export const radios={scooter:1.9,motor:2.2,golfkar:3,auto:4.5,taxi:4.5,bus:7};
const limitar=(v,m)=>Math.max(-m,Math.min(m,v));

// El máximo de la segunda derivada de 3t²-2t³ es 6. Reservar la
// transición completa antes del obstáculo, incluso al salir desde reposo.
export function desvio(c,o,movil=false) {
  const e=c.edge, d=(o.x-e.a.x)*e.dx+(o.z-e.a.z)*e.dz;
  const width=Math.min(e.offset*2,c.r+(c.type<6?1.65:2.4)), radio=radios[c.kind];
  const largo=Math.sqrt(6*width*(radio+.25));
  const at=movil?c.s+Math.max(largo,14):d-c.end-1.65;
  const start=Math.min(c.s,at-largo), back=Math.max(at,d+c.end+(o.end??1.2)+1.7);
  return {start,initial:0,width,at,back,end:back+Math.max(largo,6.2),obstacle:o,movil};
}

// Perseguir un punto por delante del centro. La curvatura de la cuerda
// vale 2 sin(alfa)/distancia. El carril guía, nunca fija la pose.
export function conducir(c,lado,dt,retroceso) {
  const {edge:e,s,next,pass}=c, radio=radios[c.kind];
  let viaje=c.speed*dt;
  if(retroceso!=null && viaje<0) viaje=Math.max(viaje,Math.min(0,retroceso-s));
  // En la red continental una esquina puede abarcar varios arcos cortos.
  // Iniciar el giro antes de perder el margen lateral al cambiar de arco.
  const cerrado=c.modelo && next!==e && e.dx*next.dx+e.dz*next.dz<.4;
  const alcance=Math.max(2.1,radio*(cerrado?1.65:.95),Math.abs(c.speed)*.44);
  const u=s+(viaje<0?-alcance:alcance);
  const q=u>e.length && next!==e?point(next,u-e.length,e):point(e,u,c.prev,next);
  const x=q.x-lado*e.dz-c.x,z=q.z+lado*e.dx-c.z;
  let giro=2*viaje*(x*c.dz-z*c.dx)/Math.max(1,x*x+z*z);
  const limite=Math.min(Math.abs(viaje)/radio,dt*1.25);
  let destino;
  if(pass && viaje) {
    // En recta seguir la tangente del plan, también en reversa. Corregir
    // suavemente el error de cuantización de un relevo.
    const a=c.dx*e.dx+c.dz*e.dz, b=c.dx*e.dz-c.dz*e.dx;
    const t=s+viaje*a;
    const pendiente=(lateral(pass,t+.001)-lateral(pass,t-.001))/.002;
    const error=lateral(pass,s)+e.dx*(c.z-e.a.z)-e.dz*(c.x-e.a.x)-e.offset;
    giro=Math.atan(pendiente)-Math.atan2(b,a)+limitar(error,.3)*Math.sign(viaje);
    const mitad=limitar(giro,limite)/2;
    const avance=viaje*(a*Math.cos(mitad)-b*Math.sin(mitad));
    const v=s+avance, lado=(v<=pass.start+.00001?pass.initial:lateral(pass,v))-e.offset;
    destino={x:e.a.x+v*e.dx+lado*e.dz,z:e.a.z+v*e.dz-lado*e.dx};
  }
  giro=limitar(giro,limite);
  const cos=Math.cos(giro/2),sin=Math.sin(giro/2);
  const dx=c.dx*cos+c.dz*sin,dz=c.dz*cos-c.dx*sin;
  const p={x:c.x+viaje*dx,z:c.z+viaje*dz,dx:dx*cos+dz*sin,dz:dz*cos-dx*sin};
  if(destino && Math.hypot(destino.x-p.x,destino.z-p.z)<Math.abs(viaje)*.004 &&
      Math.hypot(destino.x-c.x,destino.z-c.z)>=Math.abs(giro)*radio) Object.assign(p,destino);
  // Una vez alineado eliminar solo el residuo numérico, dentro del
  // mismo límite de deriva, radio y velocidad angular.
  if(!lado && !pass && viaje && c.dx*e.dx+c.dz*e.dz>.99995 && e.length-s>alcance) {
    const error=(p.z-e.a.z)*e.dx-(p.x-e.a.x)*e.dz-e.offset;
    if(Math.abs(error)<Math.abs(viaje)*.005 && Math.abs(c.dx*e.dz-c.dz*e.dx)<limite*.9) {
      p.x+=error*e.dz; p.z-=error*e.dx; p.dx=e.dx; p.dz=e.dz;
    }
  }
  const avance=(p.x-c.x)*e.dx+(p.z-c.z)*e.dz;
  // Sobre el arco de un cruce el avance proyectado puede anularse.
  p.avance=pass || viaje<0?avance:Math.max(avance,viaje*.55);
  p.volante=viaje?limitar(-Math.atan(giro/viaje*(c.end*2+.2)),.55):0;
  const inclinacion=c.type<6?limitar(-giro*c.speed/(dt*9.81),.14):0;
  p.inclinacion=inclinacion+((c.inclinacion||0)-inclinacion)*Math.exp(-9*dt);
  return p;
}
