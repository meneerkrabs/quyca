import { cruzar } from '../../life/cruces.js';
import { distancia2, permitido, frente } from './red.js';

// El catálogo expone formato y frente, no un horario comprobado por puerta.
export function afluencia(formato,{hours:h,day}) {
  if (formato==='colegio') return day>0 && day<6 && (h>=6 && h<8 || h>=12 && h<16)?5:0;
  if (formato==='templo') return h>=6 && h<19?(day===0?5:1):0;
  if (formato==='terminal') return h>=4 && h<23?4:1;
  return h>=8 && h<20?2:0;
}
export function anden(ctx,lista,azar) {
  const {world,player:p,dynamic}=ctx;
  let serie=0, tiempo=0;
  const libre=(x,z)=>{
    if(!world.listo(x,z) || world.parque?.dentro(x,z) || ctx.drive.space.wall(x,z,.36) || ctx.drive.space.stem?.(x,z,.36)) return false;
    // Un andén lateral puede terminar sobre la calzada transversal.
    const via=ctx.drive.space.at?.(x,z);
    return !via || ['footway','pedestrian','path','steps'].includes(via.kind);
  };
  function poblacion(muestra,meta,inicio,cars) {
    for (let i=lista.length-1;i>=0;i--) {
      const a=lista[i], d=distancia2(a,p);
      if (d>210**2 || d>80**2 && (lista.length>meta || !world.listo(a.x,a.z))) {
        dynamic.delete(a.id); lista.splice(i,1);
      }
    }
    for(let j=0;j<(inicio?380:15) && muestra.length && lista.length<meta;j++) {
      const cerca=inicio && meta>6 && j<80 && frente(muestra,p,2+(Math.floor(j/2)*7.83)%56+azar()*2);
      const e=cerca?.e??muestra[Math.floor(azar()*muestra.length)];
      if(e.road.bridge || e.road.tunnel || e.road.kind==='trunk') continue;
      const {dx,dz}=e, s=cerca?.s??(1+azar()*(e.length-2)), w=(cerca?j%2?1:-1:azar()<.5?-1:1)*(e.road.width/2+.4+azar()*1.15);
      const x=e.a.x+s*dx-w*dz,z=e.a.z+s*dz+w*dx, q={x,z};
      if (distancia2(q,p)<2.5**2 || distancia2(q,p)>(inicio && j<90?70:170)**2 || !permitido(p,q,world.listo,inicio) ||
          !libre(x,z) || lista.some(a=>distancia2(a,q)<(cerca?2.1:1.6)**2) || cars.some(c=>distancia2(c,q)<12)) continue;
      const id='vida:p'+(++serie), y=world.height(x,z);
      const signo=azar()<.5?-1:1;
      const a={id,kind:'mens',r:.32,x,y,z,dx:dx*signo,dz:dz*signo,vx:0,vz:0,e,w,s,signo,phase:azar()*6,
        ritmo:.94+azar()*.86,look:Math.floor(azar()*100000)+12,pausa:0,decidir:cerca?azar()*6:0};
      lista.push(a); dynamic.set(id,a);
    }
  }
  function decidir(a) {
    const u=azar();
    a.accion='andar'; a.pausa=0; a.wave=false;
    a.decidir=3+azar()*7;
    let mejor=0;
    for (const l of ctx.lugares?.calle?.()??[]) {
      if (!l.frente) continue;
      const d=distancia2(l.frente,a), peso=afluencia(l.formato,ctx.clock)/(1+d);
      if (d<100 && peso>mejor && (l.frente.x-a.x)*Math.sin(l.frente.yaw)+(l.frente.z-a.z)*Math.cos(l.frente.yaw)<0) {
        mejor=peso; a.destino=l;
      }
    }
    if (a.destino) {
      a.regreso={x:a.x,z:a.z};
      a.accion='entrar'; return;
    }
    if (u<.12 && libre(a.x+2*a.w*a.e.dz,a.z-2*a.w*a.e.dx)) {
      a.home={x:a.x,z:a.z,w:a.w,dx:a.e.dx,dz:a.e.dz}; a.accion='cruzar';
    } else if (u<.33) {
      const otro=lista.find(o=>o!==a && !o.travesia && !o.destino && distancia2(o,a)<12);
      a.pausa=3+azar()*5;
      if (otro) {
        const rumbo=Math.atan2(otro.x-a.x,otro.z-a.z);
        a.dx=Math.sin(rumbo); a.dz=Math.cos(rumbo);
        Object.assign(otro,{dx:-a.dx,dz:-a.dz,pausa:a.pausa,accion:'charlar'});
        a.accion='charlar'; a.wave=true;
      } else a.accion='esperar';
    } else if (u<.39 && ctx.clock.hours>=6 && ctx.clock.hours<20) {
      a.pausa=12; a.accion='vender'; a.wave=true;
    }
  }
  return function paso(dt,muestra,meta,inicio,cars) {
    tiempo-=dt;
    if (inicio || tiempo<=0) { poblacion(muestra,meta,inicio,cars); tiempo=1; }
    for (const a of lista) {
      const {e}=a;
      a.vx=a.vz=0;
      if ((a.pausa-=dt)>0) continue;
      if (!a.destino && !a.travesia && !((a.decidir-=dt)>0)) decidir(a);
      if (a.pausa>0) continue;
      if (a.accion==='cruzar') {
        cruzar(a,cars,dt,p);
        if (!a.travesia) { a.w=a.home.w; a.accion='andar'; }
      } else {
        let dx=e.dx*a.signo,dz=e.dz*a.signo;
        if (a.destino) {
          const f=a.destino.frente;
          const meta=a.accion==='volver'?a.regreso:a.accion==='umbral'?a.interior:f;
          const d=Math.sqrt(distancia2(a,meta));
          if (a.accion==='entrar' && !afluencia(a.destino.formato,ctx.clock)) {
            a.accion='volver'; continue;
          }
          if (d<.09) {
            // El frente está 1,2 m por fuera del muro. Solo se atraviesa por
            // el eje de la puerta, conservando la instancia detrás de la fachada.
            if (a.accion==='entrar') {
              a.accion='umbral';
              a.interior={x:f.x-1.85*Math.sin(f.yaw),z:f.z-1.85*Math.cos(f.yaw)};
            } else if (a.accion==='umbral') {
              a.accion='salir'; a.pausa=4+azar()*10;
            } else if (a.accion==='salir') a.accion='volver';
            else { a.accion='andar'; a.destino=null; a.decidir=16; }
            continue;
          }
          dx=(meta.x-a.x)/d; dz=(meta.z-a.z)/d;
        } else if (a.s<.45 && a.signo<0 || a.s>e.length-.45 && a.signo>0) {
          a.signo*=-1; a.pausa=.6; continue;
        }
        const x=a.x+dx*a.ritmo*dt,z=a.z+dz*a.ritmo*dt;
        const puerta=a.accion==='umbral' || a.accion==='salir';
        if (!(puerta?world.listo(x,z):libre(x,z)) || distancia2({x,z},p)<1 || lista.some(o=>o!==a && distancia2({x,z},o)<.49) ||
            cars.some(c=>distancia2(c,{x,z})<(c.end+c.r+.4)**2 && Math.abs((x-c.x)*c.dz-(z-c.z)*c.dx)<c.r+.4)) {
          a.pausa=.7;
          if (!puerta) { a.signo*=-1; a.destino=null; a.accion='andar'; }
          continue;
        }
        Object.assign(a,{x,z,dx,dz,vx:dx*a.ritmo,vz:dz*a.ritmo});
      }
      a.s=(a.x-e.a.x)*e.dx+(a.z-e.a.z)*e.dz;
      a.y=world.height(a.x,a.z);
    }
  };
}
