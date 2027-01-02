import estaciones from '../../../data/estaciones.json' with {type:'json'};
import { mobiliario } from '../../lugares/obstaculos.js';
import { cuerpo, ocupa } from '../../drive/cuerpo.js';
import { distancia2, permitido, frente, altura } from './red.js';

// El catálogo expone formato y frente, no un horario comprobado por puerta.
export function afluencia(formato,{hours:h,day}) {
  if (formato==='colegio') return day>0 && day<6 && (h>=6 && h<8 || h>=12 && h<16)?5:0;
  if (formato==='templo') return h>=6 && h<19?(day===0?5:1):0;
  if (formato==='terminal') return h>=4 && h<23?4:1;
  return h>=8 && h<20?2:0;
}
// Reservar también las estaciones aún no dibujadas. El surtidor cambia al
// acercarse el jugador, pero nunca aparece sobre un peatón o su bandeja.
const bahias=mobiliario(32);
for(const [,,,,x,z,dx,dz,grande,a,b] of estaciones.estaciones) {
  const yaw=Math.atan2(dx,dz)+(grande?0:Math.PI/2);
  if(grande) bahias.agregar('cubierta',x,z,yaw,6.7,6.7,0);
  else bahias.agregar('islero',x+Math.sin(yaw),z+Math.cos(yaw),yaw,3.5,4.4,0);
  bahias.agregar('entrada',(x+a)/2,(z+b)/2,Math.atan2(x-a,z-b),3.5,Math.hypot(x-a,z-b)+3.5,0);
}
export function anden(ctx,lista,azar) {
  const {world,player:p,dynamic}=ctx;
  let serie=0, tiempo=0;
  const mueble=(x,z,id)=>bahias.toca(x,z,.36) || ctx.lugares?.muebles?.toca(x,z,.36,id);
  const libre=(x,z,cruce=false)=>{
    if(mueble(x,z) || !world.listo(x,z) || world.onLand?.(x,z)===false || world.parque?.dentro(x,z) || ctx.drive.space.wall(x,z,.36) || ctx.drive.space.stem?.(x,z,.36)) return false;
    // Un andén lateral puede terminar sobre la calzada transversal.
    const via=ctx.drive.space.at?.(x,z);
    return cruce && !via?.bridge && !via?.tunnel || !via || ['footway','pedestrian','path','steps'].includes(via.kind);
  };
  // La franja dibujada pertenece a la vía, no a un sendero vecino más bajo.
  function piso({e,x,z}) {
    const u=x-e.a.x,v=z-e.a.z,s=u*e.dx+v*e.dz;
    if(Number.isFinite(e.y0) && s>=0 && s<=e.length && Math.abs(v*e.dx-u*e.dz)<=e.road.width/2+1.55)
      return altura(e,s);
    return world.height(x,z);
  }
  function poblacion(muestra,meta,inicio,cars) {
    for (let i=lista.length-1;i>=0;i--) {
      const a=lista[i], d=distancia2(a,p);
      if (d>180**2 || d>80**2 && (lista.length>meta || !world.listo(a.x,a.z))) {
        dynamic.delete(a.id); lista.splice(i,1);
      }
    }
    for(let j=0;j<(inicio?380:15) && muestra.length && lista.length<meta;j++) {
      const cerca=inicio && meta>6 && j<110 && frente(muestra,p,1.5+(Math.floor(j/2)*7.83)%56+azar()*5.6);
      const e=cerca?.e??muestra[Math.floor(azar()*muestra.length)];
      if(e.road.bridge || e.road.tunnel || e.road.kind==='trunk') continue;
      const {dx,dz}=e, s=cerca?.s??(1+azar()*(e.length-2)), w=(cerca?j%2?1:-1:azar()<.5?-1:1)*(e.road.width/2+.045+azar()**1.55*1.415);
      const x=e.a.x+s*dx-w*dz,z=e.a.z+s*dz+w*dx, q={x,z};
      if (distancia2(q,p)<2.5**2 || distancia2(q,p)>(inicio && j<90?70:170)**2 || !permitido(p,q,world.listo,inicio) ||
          !libre(x,z) || lista.some(a=>distancia2(a,q)<(cerca?2.35:1.8)**2) || cars.some(c=>distancia2(c,q)<12)) continue;
      // Descartar huecos aislados entre dos fachadas o árboles.
      const salida=signo=>[.45,.9,1.4].every(t=>libre(x+signo*t*dx,z+signo*t*dz));
      if(!salida(1) && !salida(-1)) continue;
      const id='vida:p'+(++serie), y=piso({e,x,z});
      const signo=azar()<.5?-1:1;
      const a={id,kind:'mens',r:.32,x,y,z,dx:dx*signo,dz:dz*signo,vx:0,vz:0,e,w,s,signo,phase:azar()*6,
        ritmo:.83+azar()*1.12,look:Math.floor(azar()*100000)+12,pausa:0,ancla:q,quieto:0,desvio:null,accion:'andar',wave:false,destino:null,home:null,travesia:null,decidir:cerca?azar()*6:0};
      lista.push(a); dynamic.set(id,a);
    }
  }
  function decidir(a) {
    const u=azar();
    a.accion='andar'; a.pausa=0; a.wave=false;
    a.decidir=3+azar()*7;
    let mejor=0;
    for (const l of ctx.lugares?.calle?.()??[]) {
      if (!l.frente || lista.some(o=>o.destino && (o.destino===l || l.id && o.destino.id===l.id))) continue;
      const d=distancia2(l.frente,a), peso=afluencia(l.formato,ctx.clock)/(1+d);
      if (d<100 && peso>mejor && (l.frente.x-a.x)*Math.sin(l.frente.yaw)+(l.frente.z-a.z)*Math.cos(l.frente.yaw)<0) {
        mejor=peso; a.destino=l;
      }
    }
    if (a.destino) {
      a.regreso={x:a.x,z:a.z};
      a.accion='entrar'; return;
    }
    if (u<.11 && a.e.road.width<=10 && pasoLibre(a)) {
      a.home={x:a.x,z:a.z,w:a.w,dx:a.e.dx,dz:a.e.dz}; a.accion='cruzar'; a.pausa=.45+azar()*.95;
    } else if (u<.33) {
      const otro=lista.find(o=>o!==a && o.accion==='andar' && !o.destino && distancia2(o,a)<12);
      a.pausa=3+azar()*5;
      if (otro) {
        const rumbo=Math.atan2(otro.x-a.x,otro.z-a.z);
        a.dx=Math.sin(rumbo); a.dz=Math.cos(rumbo);
        Object.assign(otro,{dx:-a.dx,dz:-a.dz,pausa:a.pausa,accion:'charlar'});
        a.accion='charlar'; a.wave=true;
      } else a.accion='esperar';
    } else if (u<.39 && ctx.clock.hours>=6 && ctx.clock.hours<20) {
      // La bandeja gira con la persona y sobresale hasta 62 cm.
      if(bahias.toca(a.x,a.z,.64) || lista.some(o=>o!==a && distancia2(a,o)<(o.accion==='vender'?1.26:.96)**2)) return;
      a.pausa=12; a.accion='vender'; a.wave=true;
    }
  }
  function puertaLibre(l) {
    const f=l.frente;
    for(let i=1;i<=16;i++) {
      const x=f.x-i*1.85/16*Math.sin(f.yaw),z=f.z-i*1.85/16*Math.cos(f.yaw);
      if(mueble(x,z,l.id) || !world.listo(x,z) || ctx.drive.space.stem?.(x,z,.36)) return false;
      const muro=ctx.drive.space.wall(x,z,.36);
      if(muro && l.edificio && !l.edificio.endsWith(':'+muro.id)) return false;
    }
    return true;
  }
  function pasoLibre(a) {
    const {e,w,x,z}=a;
    for(let i=1,n=Math.ceil(Math.abs(w)*7);i<=n;i++) {
      const t=2*w*i/n;
      if(!libre(x+t*e.dz,z-t*e.dx,i<n)) return false;
    }
    return true;
  }
  // Se usa la misma envolvente del vehículo que en la conducción.
  let vehiculo;
  function ocupado(a,x,z,cars) {
    const q={x,z,r:a.r};
    if(Math.abs(a.y-p.y)<2.8 && distancia2(q,p)<36) {
      if(!vehiculo) { if(distancia2(q,p)<.85**2) return true; }
      else {
        const {dx,dz,end,r}=vehiculo;
        const u=x-p.x,v=z-p.z,t=Math.max(-end,Math.min(end,u*dx+v*dz));
        const d=(u-t*dx)**2+(v-t*dz)**2;
        if(d<(r+a.r+.04)**2) {
          const ox=a.x-p.x,oz=a.z-p.z,h=Math.max(-end,Math.min(end,ox*dx+oz*dz));
          // Si el conductor acaba de girar, dejar aumentar la distancia a la
          // carrocería, no necesariamente al centro del vehículo.
          if(d<=(ox-h*dx)**2+(oz-h*dz)**2+1e-12) return true;
        }
      }
    }
    for(const o of lista) if(o!==a && distancia2(q,o)<(o.accion==='vender'?.96:.71)**2) return true;
    for(const c of cars) if(ocupa(c,q)) return true;
    return false;
  }
  function mover(a,x,z,dt) {
    const dx=x-a.x,dz=z-a.z,d=Math.hypot(dx,dz);
    if(!d) return;
    a.x=x; a.z=z; a.dx=dx/d; a.dz=dz/d; a.vx=dx/dt; a.vz=dz/dt;
  }
  function cruzar(a,cars,dt) {
    const {home:h}=a;
    const t=a.travesia??={avance:0,espera:0};
    const meta=t.volver?0:(h.largo??2*h.w);
    const avance=t.avance+Math.sign(meta-t.avance)*Math.min(1.7*dt,Math.abs(meta-t.avance));
    const x=h.x+avance*h.dz,z=h.z-avance*h.dx;
    if(ocupado(a,x,z,cars) || !libre(x,z,avance!==meta)) {
      if((t.espera+=dt)<.85) return;
      t.volver=!t.volver; t.espera=0; return;
    }
    mover(a,x,z,dt); t.avance=avance; t.espera=0;
    if(avance===meta) {
      a.w=(z-a.e.a.z)*a.e.dx-(x-a.e.a.x)*a.e.dz; a.travesia=null; a.accion='andar'; a.decidir=4;
    }
  }
  // Dejar libre también la salida en reversa. Si hay una pared al lado,
  // buscar un paso oblicuo sin bajar del andén ni saltar al otro lado.
  function ceder(a,dt,cars) {
    // Una esquina del autobús puede sobresalir en una curva aunque el
    // peatón no esté cruzando. Ceder también a la flota que espera por él.
    const otro=a.bloqueado;
    const detenido=otro && !otro.fuera && otro.causa===a.id && otro.wait>.6 && distancia2(a,otro)<36?otro:null;
    if(!detenido) a.bloqueado=null;
    if(!detenido && (!vehiculo || Math.abs(p.speed)>.8 || Math.abs(a.y-p.y)>2.8 || distancia2(a,p)>36)) return false;
    const {dx,dz,r,end}=detenido??vehiculo, x=a.x-(detenido??p).x,z=a.z-(detenido??p).z;
    const lado=x*dz-z*dx, fondo=x*dx+z*dz;
    if(Math.abs(fondo)>end+r+1.65 || Math.abs(lado)>r+a.r+.42) return false;
    a.espera=(a.espera||0)+dt;
    if(!detenido && a.espera<.65) return false;
    const t=dt*1.65*Math.sign(lado||1), s=dt*1.65*Math.sign(fondo||1);
    for(const [u,v] of [[t,0],[t*.7,s*.7],[0,s],[t*.7,-s*.7]]) {
      const X=a.x+u*dz+v*dx,Z=a.z-u*dx+v*dz;
      if(!libre(X,Z) || ocupado(a,X,Z,cars)) continue;
      mover(a,X,Z,dt);
      a.s=(X-a.e.a.x)*a.e.dx+(Z-a.e.a.z)*a.e.dz;
      a.w=(Z-a.e.a.z)*a.e.dx-(X-a.e.a.x)*a.e.dz;
      a.accion='andar'; a.pausa=0; a.wave=false; a.decidir=3;
      return true;
    }
    return false;
  }
  function apartarse(a,dt,cars) {
    if(!vehiculo || Math.abs(p.speed)<.8 || distancia2(a,p)>900 || Math.abs(p.y-a.y)>2.8) return false;
    const {dx,dz,r,end}=vehiculo,x=a.x-p.x,z=a.z-p.z;
    const lado=x*dz-z*dx, frente=-(x*dx+z*dz)*Math.sign(p.speed);
    if(frente<0 || frente>end+r+Math.abs(p.speed)*1.4 || Math.abs(lado)>r+1) return false;
    const paso=Math.sign(lado||1)*dt*2.3;
    const u=a.x+paso*dz,v=a.z-paso*dx;
    if(!libre(u,v) || ocupado(a,u,v,cars)) return false;
    mover(a,u,v,dt); a.pausa=0; a.wave=false; a.accion='andar';
    a.w=(a.z-a.e.a.z)*a.e.dx-(a.x-a.e.a.x)*a.e.dz;
    return true;
  }
  // Una esquina cerrada por el jugador puede dejar menos de medio metro
  // de recorrido. Buscar un tramo libre completo, sin saltar al destino.
  function salir(a,cars,dt) {
    const {e}=a;
    for(let i=0;i<24;i++) {
      const angulo=Math.PI/12*(i%2?-(i+1)/2:i/2);
      const u=Math.cos(angulo),v=Math.sin(angulo)*Math.sign(a.w);
      const dx=u*e.dx-v*e.dz,dz=u*e.dz+v*e.dx;
      const paso=Math.max(.025,Math.min(.125,a.ritmo*dt));
      let t=0;
      for(;t<1.25;t+=paso) {
        const x=a.x+(t+paso)*dx,z=a.z+(t+paso)*dz;
        if(!libre(x,z) || ocupado(a,x,z,cars)) break;
      }
      if(t<1.25 || !libre(a.x,a.z)) continue;
      a.travesia=null; a.desvio={dx,dz,t}; a.signo=u>0?1:-1; a.pausa=0; a.wave=false;
      a.accion='andar'; a.decidir=4; return;
    }
    // En una esquina sin salida, comprobar también cruces oblicuos.
    // Exigir espacio al otro lado antes de abandonar el bordillo.
    for(let i=0;i<32;i++) {
      const angulo=Math.PI/16*(i%2?-(i+1)/2:i/2);
      const u=Math.sin(angulo),v=-Math.sign(a.w)*Math.cos(angulo);
      const dx=u*e.dx-v*e.dz,dz=u*e.dz+v*e.dx;
      for(let j=1;j<=112;j++) {
        const x=a.x+j*.125*dx,z=a.z+j*.125*dz;
        if(!libre(x,z,true) || ocupado(a,x,z,cars)) break;
        if(j<8 || !libre(x,z)) continue;
        a.home={x:a.x,z:a.z,dx:-dz,dz:dx,largo:j*.125};
        a.travesia=null; a.accion='cruzar'; a.pausa=.5; a.wave=false;
        a.quieto=0; return;
      }
    }
    a.quieto=8;
  }
  return function paso(dt,muestra,meta,inicio,cars) {
    vehiculo=p.mode==='voertuig'?cuerpo(p):null;
    if(ctx.drive.parked) cars=[...cars,cuerpo(ctx.drive.parked)];
    tiempo-=dt;
    if (inicio || tiempo<=0) { poblacion(muestra,meta,inicio,cars); tiempo=1; }
    for (const a of lista) {
      const {e}=a;
      a.vx=a.vz=0;
      if(!vehiculo || Math.abs(p.speed)>.8 || distancia2(a,p)>36) a.espera=0;
      // Oscilar dentro de un círculo de medio metro no es avanzar.
      if(distancia2(a,a.ancla)>1.05**2) { a.ancla.x=a.x; a.ancla.z=a.z; a.quieto=0; }
      else a.quieto+=dt;
      if(a.quieto>10 && !a.destino && !a.desvio && a.pausa<=dt) salir(a,cars,dt);
      if(a.desvio) {
        const b=a.desvio,t=Math.min(b.t,dt*a.ritmo),x=a.x+t*b.dx,z=a.z+t*b.dz;
        if(libre(x,z) && !ocupado(a,x,z,cars)) {
          mover(a,x,z,dt); a.y=piso({e,x,z}); b.t-=t;
          a.s=(x-e.a.x)*e.dx+(z-e.a.z)*e.dz;
          a.w=(z-e.a.z)*e.dx-(x-e.a.x)*e.dz;
          if(!b.t) a.desvio=null;
          continue;
        }
        a.desvio=null;
      }
      if(!a.destino && a.accion!=='cruzar' && (ceder(a,dt,cars) || apartarse(a,dt,cars))) {
        a.y=piso(a); continue;
      }
      if ((a.pausa-=dt)>0) continue;
      if(!a.destino && a.accion!=='cruzar') { a.accion='andar'; a.wave=false; }
      if (!a.destino && a.accion!=='cruzar' && !((a.decidir-=dt)>0)) decidir(a);
      if (a.pausa>0) continue;
      if (a.accion==='cruzar') {
        cruzar(a,cars,dt);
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
              if(!puertaLibre(a.destino)) { a.accion='volver'; continue; }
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
        if (!(puerta?world.listo(x,z) && !mueble(x,z,a.destino.id):libre(x,z)) || ocupado(a,x,z,cars)) {
          a.pausa=.18+azar()*.45;
          if (!puerta) { a.signo*=-1; a.destino=null; a.accion='andar'; }
          continue;
        }
        mover(a,x,z,dt);
      }
      a.s=(a.x-e.a.x)*e.dx+(a.z-e.a.z)*e.dz;
      a.y=piso(a);
    }
  };
}