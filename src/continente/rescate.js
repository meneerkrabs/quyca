import { inside } from '../world.js';

// Consultar el color solo al lado de una estación, con el cuadro aún disponible.
// Lecturas pequeñas con salida temprana, nunca durante el viaje entre estaciones.
function oscuro(gl) {
  const rgba=new Uint8Array(16*16*4);
  for (const f of [.5,.2,.8]) {
    gl.readPixels(Math.floor(gl.drawingBufferWidth*f)-8,Math.floor(gl.drawingBufferHeight*f)-8,
      16,16,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    for (let i=0;i<rgba.length;i+=4) if (Math.max(rgba[i],rgba[i+1],rgba[i+2])>24) return false;
  }
  return true;
}
export function rescate(ctx) {
  const {world:w,player:p,camera}=ctx;
  let siguiente=0, oscuros=0, pendiente=false;
  const activo=()=>!ctx.paused && !p.busy && !p.bote && !ctx.tanqueo.abierto && w.listo(p.x,p.z);
  function despues(ahora) {
    if (ahora<siguiente) return;
    siguiente=ahora+500;
    if (!activo()) { oscuros=0; return; }
    const l=ctx.tanqueo.cerca();
    if (Math.hypot(p.x-l.x,p.z-l.z)>18) { oscuros=0; return; }
    const c=camera.position;
    const debajo=c.y<w.space.ground(c.x,c.z)-.1;
    oscuros=debajo || oscuro(ctx.renderer.getContext()) ? oscuros+1 : 0;
    pendiente=oscuros>=2;
  }
  function antes() {
    if (!activo()) { pendiente=false; return false; }
    if (!pendiente && !(p.y<w.space.ground(p.x,p.z)-.35)) return false;
    const via=w.space.nearest(p,false,({x,z},r)=>!r.tunnel && !r.bridge &&
      !/runway|taxiway|cycleway/.test(r.kind) && w.onLand(x,z) && Number.isFinite(w.space.ground(x,z)) &&
      !w.areas.some(a=>/water|military|restricted|private|prison/.test(a.kind) && inside(x,z,a.ring)));
    if (!via) return false;
    Object.assign(p,via,{y:w.space.ground(via.x,via.z)+.13,speed:0,steer:0,fall:0});
    pendiente=false; oscuros=0;
    ctx.drive.auto?.park();
    ctx.drive.resetInput();
    return true;
  }
  return {antes,despues};
}