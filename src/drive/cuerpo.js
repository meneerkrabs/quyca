import { profiles } from './physics.js';

// Proyectar ambas carrocerías sobre los cuatro ejes, incluidas las esquinas.
export function touches(a,b) {
  const x=a.x-b.x,z=a.z-b.z;
  if(x*x+z*z>81) return false;
  const cos=Math.abs(a.dx*b.dx+a.dz*b.dz), sin=Math.abs(a.dx*b.dz-a.dz*b.dx);
  const l=a.end+a.r,m=b.end+b.r;
  return Math.abs(a.dx*x+a.dz*z)<l+cos*m+sin*b.r+.03 &&
    Math.abs(a.dz*x-a.dx*z)<a.r+sin*m+cos*b.r+.03 &&
    Math.abs(b.dx*x+b.dz*z)<m+cos*l+sin*a.r+.03 &&
    Math.abs(b.dz*x-b.dx*z)<b.r+sin*l+cos*a.r+.03;
}

export function cuerpo(o,x=o.x,z=o.z) {
  const perfil=profiles[o.vehicle];
  return {x,z,dx:Math.sin(o.yaw||0),dz:Math.cos(o.yaw||0),r:perfil?.radius??o.r??1,end:perfil?.span??o.end??1};
}

export function ocupa(c,o) {
  const x=o.x-c.x,z=o.z-c.z;
  if(x*x+z*z>81) return false;
  if(o.end!=null && o.dx!=null) return touches(c,o);
  if(o.mode!=='voet' && (o.vehicle || o.mode==='voertuig' || o.end)) return touches(c,cuerpo(o));
  const a=Math.max(0,Math.abs(x*c.dx+z*c.dz)-c.end-c.r);
  const b=Math.max(0,Math.abs(x*c.dz-z*c.dx)-c.r);
  return a*a+b*b<((o.r??.36)+.03)**2;
}

// Discos solapados que cubren toda la caja, incluidas las cuatro esquinas.
export function muro(c,wall,margen=0) {
  if(!wall) return false;
  const l=c.end+c.r,n=Math.ceil(l/.48),r=Math.hypot(c.r,l/n)+margen;
  for(let i=0;i<n;i++) {
    const d=l*((2*i+1)/n-1);
    if(wall(c.x+d*c.dx,c.z+d*c.dz,r)) return true;
  }
  return false;
}
