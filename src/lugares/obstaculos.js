// Huellas del lote visible en coordenadas del mundo. Se desechan junto con
// la malla: no quedan postes fantasma al cambiar de barrio o de origen.
export function mobiliario(lado=4) {
  const celdas=new Map(), piezas=[];
  const clave=(x,z)=>x*1000000+z;
  function agregar(tipo,x,z,yaw,ancho,fondo,base,puerta) {
    if(base>2.05) return;
    const u=Math.cos(yaw),v=Math.sin(yaw),a=ancho/2,b=fondo/2;
    const pieza={tipo,x,z,u,v,a,b,puerta};
    piezas.push(pieza);
    const r=Math.hypot(a,b)+.5;
    for(let i=Math.floor((x-r)/lado);i<=Math.floor((x+r)/lado);i++)
      for(let j=Math.floor((z-r)/lado);j<=Math.floor((z+r)/lado);j++) {
        const k=clave(i,j);
        if(!celdas.has(k)) celdas.set(k,[]);
        celdas.get(k).push(pieza);
      }
  }
  function toca(x,z,r,puerta) {
    const cerca=celdas.get(clave(Math.floor(x/lado),Math.floor(z/lado)));
    if(!cerca) return false;
    for(const m of cerca) {
      if(puerta && puerta===m.puerta) continue;
      const dx=x-m.x,dz=z-m.z;
      const a=Math.max(0,Math.abs(dx*m.u-dz*m.v)-m.a);
      const b=Math.max(0,Math.abs(dx*m.v+dz*m.u)-m.b);
      if(a*a+b*b<r*r) return true;
    }
    return false;
  }
  return {agregar,toca,piezas};
}
// Llegan teselas de lugares con gente ya en pantalla. Esperar a que pase
// antes de montar la fachada, sin mover ni retirar al caminante.
export function ocupadoAlCargar(l,gente) {
  const f=l.frente;
  if(!f) {
    const [x,z]=l.puerta??[l.x,l.z];
    return gente.some(a=>(a.x-x)**2+(a.z-z)**2<(a.r+.08)**2);
  }
  const u=Math.cos(f.yaw),v=Math.sin(f.yaw);
  const fondo=l.isla?2.15:['templo','museo'].includes(l.formato)?-.46:-.68;
  return gente.some(a=>{
    const x=a.x-f.x,z=a.z-f.z,d=x*v+z*u;
    return Math.abs(x*u-z*v)<f.ancho/2+a.r+.08 && d>=-1.4-a.r && d<fondo+a.r+.04;
  });
}