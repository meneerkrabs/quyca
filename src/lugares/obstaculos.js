// Huellas del lote visible en coordenadas del mundo. Se desechan junto con
// la malla: no quedan postes fantasma al cambiar de barrio o de origen.
export function mobiliario() {
  const celdas=new Map(), piezas=[];
  const clave=(x,z)=>x*1000000+z;
  function agregar(tipo,x,z,yaw,ancho,fondo,base,puerta) {
    if(base>2.05) return;
    const u=Math.cos(yaw),v=Math.sin(yaw),a=ancho/2,b=fondo/2;
    const pieza={tipo,x,z,u,v,a,b,puerta};
    piezas.push(pieza);
    const r=Math.hypot(a,b)+.5;
    for(let i=Math.floor((x-r)/4);i<=Math.floor((x+r)/4);i++)
      for(let j=Math.floor((z-r)/4);j<=Math.floor((z+r)/4);j++) {
        const k=clave(i,j);
        if(!celdas.has(k)) celdas.set(k,[]);
        celdas.get(k).push(pieza);
      }
  }
  function toca(x,z,r,puerta) {
    const cerca=celdas.get(clave(Math.floor(x/4),Math.floor(z/4)));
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
