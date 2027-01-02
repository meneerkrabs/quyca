import { turno as solicitar, vigente } from './turnos.js';
import { anden } from './anden.js';
import { retorno, itinerario, pose, ejes, rodear } from './carriles.js';
import { ocupa, touches, cuerpo } from '../../drive/cuerpo.js';
import { point } from '../../life/graph.js';
import { redLocal, distancia2, permitido, frente } from './red.js';

// Cono circunscrito al encuadre, ampliado para incluir la carrocería.
// La cámara vuelve al marco nacional después de cada dibujo.
export function aLaVista(camara,c) {
  if(!camara?.quaternion) return false;
  const {x,y,z,w}=camara.quaternion, p=camara.position;
  const dx=c.x-p.x,dy=c.y-p.y,dz=c.z-p.z;
  const frente=-2*(x*z+w*y)*dx-2*(y*z-w*x)*dy+(2*(x*x+y*y)-1)*dz;
  const apertura=Math.tan(camara.fov*Math.PI/360)*Math.hypot(1,camara.aspect);
  return frente+6>Math.hypot(dx,dy,dz)/Math.hypot(1,apertura);
}
const principal = r => ['primary','secondary','trunk'].includes(r.kind);
// Pesos de juego, no aforos. Coordenadas del marco nacional, en metros.
export function mezcla(r,p,u,h) {
  const lat=13.5-p.z/111195.1, lon=p.x/110585.9-81.9;
  const eje=lat>4.1 && lat<5.6 && lon>-76.2 && lon< -75.1;
  const rural=r.kind==='track' || r.kind==='unclassified';
  const dia=h>=5 && h<21;
  if (r.width<3.5) return dia && u<.18?'bici':'motor';
  if (eje && u<.15) return 'willys';
  if ((lat>8 || lat<0) && !principal(r) && u<.17) return 'motocarro';
  if (dia && rural && r.width>=5.5 && u<.21 && lat>1 && lat<8) return 'chiva';
  if (dia && u<.26 && u>=.21 && r.kind!=='trunk') return 'bici';
  if (principal(r) && u<.16) return 'camion';
  if (r.width>=5.5 && !rural && dia && u>=.26 && u<(principal(r)?.42:.30)) return 'bus';
  if (u>=.48 && u<(rural?.93:.78)) return 'motor';
  if (!rural && u>=.78 && u<.89) return 'taxi';
  return 'auto';
}
export function demanda({clock:{hours:h,day},world,quality}) {
  const ciudad=Math.min(1,world.buildings.length/150);
  const pico=day>0 && day<6 && (h>=6 && h<9 || h>=16 && h<19);
  const factor=(quality==='laag'?.6:1)*(h<5 || h>=22?.19:pico?1.25:day===0?.77:1);
  const via=world.roads.some(principal);
  return {autos:Math.round(factor*((via?6:2)+18*ciudad)),gente:Math.min(68,Math.round(factor*(1+(h>=6 && h<19?54:30)*ciudad)))};
}
const tipos={motor:1,bici:1,motocarro:6,auto:7,willys:7,taxi:8,bus:9,chiva:9,camion:9};
export function calle(ctx,semilla=715) {
  const {world,player:p,dynamic}=ctx;
  let red=redLocal(), inicio=true, reloj=0, retiros=0, muestra=[], cursor;
  const azar=()=>((semilla=(Math.imul(semilla,22695477)+1)>>>0)/4294967296);
  const cars=[];
  let serie=0,tiempo=0,proximo=0,pendiente;
  const peatones=[], caminar=anden(ctx,peatones,azar);
  function limpiar() {
    for (const c of cars) { c.fuera=true; c.turno=c.repliegue=c.cedido=null; c.reservas.length=0; dynamic.delete('life:v'+c.id); }
    for (const a of peatones) dynamic.delete(a.id);
    pendiente=null; indice.clear(); cars.length=peatones.length=0;
    red=redLocal(); muestra=[]; cursor=null; reloj=0; inicio=true;
  }
  function muestrear(n) {
    if (!cursor) cursor=red.vias.values();
    while (n-->0) {
      const {value:e,done}=cursor.next();
      if (done) { cursor=null; break; }
      if (e.length>5 && distancia2(e.a,p)<260**2) muestra.push(e);
    }
  }
  // Reservar en orden de admisión. Cada par se comprueba una sola vez.
  // Antes de la primera intersección se espera hasta liberar también la salida.
  const celda=(x,z)=>Math.floor(x/6)*1000000+Math.floor(z/6);
  const indice=new Map();
  function registrar(c,alta) {
    for(const q of c.ruta) {
      const k=celda(q.x,q.z);
      if(alta) {
        if(!indice.has(k)) indice.set(k,new Set());
        q.dueno=c; indice.get(k).add(q);
      } else {
        const grupo=indice.get(k); grupo.delete(q);
        if(!grupo.size) indice.delete(k);
      }
    }
  }
  function reservar(c,actualizado) {
    c.reservas=[];
    let zona=-1;
    const salidas=new Map();
    for(const b of c.ruta) {
      const k=celda(b.x,b.z), actual=Math.floor(b.d/4);
      if(actual!==zona) { salidas.clear(); zona=actual; }
      for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
        const puntos=indice.get(k+i*1000000+j);
        if(!puntos) continue;
        for(const a of puntos) {
          const o=a.dueno;
          if(o===actualizado || a.d<o.avance-5 || !touches(a,b)) continue;
          const entrada=zona*4-2;
          if(zona<2 || o.wait>1 || a.d-o.avance>entrada+12 || o.reservas.some(t=>!t.o.fuera && t.salida>t.o.avance)) return false;
          if(!salidas.has(o)) {
            const turno=solicitar(c,o,entrada,tiempo);
            if(!turno) return false;
            turno.edge=a.edge; salidas.set(o,turno); c.reservas.push(turno);
          }
          const turno=salidas.get(o);
          turno.salida=Math.max(turno.salida,a.d+1);
        }
      }
    }
    return true;
  }
  function apartadero(c) {
    // Aprovechar un ensanche antes de encontrarse con un obstáculo parado.
    const otro=!ctx.sinJugador && Math.abs(p.speed)<.4 && distancia2(c,p)<55**2?p:
      cars.find(o=>o!==c && o.wait>1 && distancia2(o,c)<55**2);
    if(!otro) return;
    const i=c.ruta.findIndex(q=>q.d>=c.avance-3);
    const tramo=c.ruta.slice(i,i+170);
    const nuevo=rodear(ctx,c,tramo,otro,c.avance);
    if(!nuevo || nuevo===tramo || distancia2(nuevo.at(-1),tramo.at(-1))>.0001) return;
    const extra=nuevo.at(-1).d-tramo.at(-1).d;
    registrar(c,false); c.revision=(c.revision??0)+1;
    c.ruta.splice(i,tramo.length,...nuevo);
    for(let j=i+nuevo.length;j<c.ruta.length;j++) c.ruta[j].d+=extra;
    c.reservas.length=0; c.turno=null; registrar(c,true);
  }
  // La cámara puede alcanzar una salida prevista fuera de escena.
  function* prolongar(c) {
    const fin=c.ruta.at(-1);
    if(fin.d-c.avance>105 || (distancia2(fin,p)>(110+Math.min(45,Math.abs(p.speed||0)*5))**2 && !aLaVista(ctx.camera,fin) &&
      !ctx.drive.auto?.necesita?.(fin))) return;
    const i=c.ruta.findIndex(q=>q.d>c.avance+2 && q.dx===q.edge.dx && q.dz===q.edge.dz);
    if(i<0) return;
    const a=c.ruta[i], ruta=yield* itinerario(ctx,c,a.edge,a.s,true);
    if(c.fuera || c.avance>=a.d || ruta?.some(q=>!red.vias.has(q.edge))) return;
    if(!ruta || distancia2(a,ruta[0])>.0001 || ruta.at(-1).d+a.d<fin.d+10) return;
    const nuevo={ruta,id:c.id};
    // Una salida ocupada no invalida la geometría. No conservar turnos
    // parciales: el control físico seguirá activo en cada paso.
    if(!reservar(nuevo,c)) nuevo.reservas=[];
    registrar(c,false); c.revision=(c.revision??0)+1;
    for(const q of ruta) q.d+=a.d;
    for(const t of nuevo.reservas) t.entrada+=a.d;
    c.reservas=c.reservas.filter(t=>t.entrada<a.d && !t.o.fuera).concat(nuevo.reservas);
    // Veinte muestras de curva pueden ocupar menos de un metro. Conservar
    // las huellas de ambos ejes y el espacio de retroceso en metros.
    const desde=c.ruta.findLastIndex(q=>q.d<=c.avance-28);
    c.ruta=c.ruta.slice(Math.max(0,desde),i).concat(ruta);
    registrar(c,true);
  }
  const clases={1:['motor',.4,.65,.75],6:['golfkar',.75,.68,2],7:['auto',.88,1.13,3],8:['taxi',.88,1.13,3],9:['bus',1.06,2.42,6]};
  function poblar(dt) {
    tiempo+=dt;
    for(let i=cars.length-1;i>=0;i--) {
      const c=cars[i],d=distancia2(c,p);
      if(d>80**2 && (d>290**2 || c.avance>=c.ruta.at(-1).d-.001 || !red.vias.has(c.edge)) && !aLaVista(ctx.camera,c)) {
        if(c.wait>18 && d<=290**2) retiros++;
        registrar(c,false); c.fuera=true; c.turno=c.repliegue=c.cedido=null; c.reservas.length=0; dynamic.delete('life:v'+c.id); cars.splice(i,1);
      }
    }
    reloj-=dt;
    if(pendiente) { calcular(); return; }
    if(reloj>0 || !muestra.length) return;
    reloj=.12;
    pendiente=preparar();
    calcular();
  }
  // Continuar la búsqueda en el próximo paso, sin publicar rutas parciales.
  function calcular() {
    let cuota=inicio?Infinity:10;
    while(cuota-->0) if(pendiente.next().done) { pendiente=null; break; }
  }
  function* preparar() {
    if(cars.length) {
      const c=cars[proximo++%cars.length];
      if(c.wait>2 && !c.repliegue && !c.cedido) yield* desbloquear(c);
      if(!c.repliegue && !c.fuera && !c.cedido) {
        yield* prolongar(c);
        if(c.fuera) return;
        apartadero(c);
      }
    }
    if(!muestra.length) return;
    const {autos}=demanda(ctx);
    for(let j=0;j<(inicio?autos*9:2) && cars.length<autos;j++) {
      if(!muestra.length) break;
      // Al abrir, muestrear también el sentido que se acerca por detrás.
      const cerca=inicio && autos>6 && j<4 && frente(muestra,p,j===3?-46:20+j*16);
      let e=cerca?.e??muestra[Math.floor(azar()*muestra.length)], s=cerca?.s??azar()*e.length;
      if(cerca && j===3 && (p.x-e.a.x)*e.dx+(p.z-e.a.z)*e.dz<s) {
        const otro=e.b.out.find(o=>o.b===e.a);
        if(otro) { e=otro; s=e.length-s; }
      }
      if(!red.vias.has(e) || e.road.kind==='service' && azar()<.8) continue;
      const q=point(e,s), d=distancia2(q,p);
      if(d<11**2 || d>(inicio && j<autos*3?80:240)**2 || !permitido(p,q,world.listo,inicio) ||
        cars.some(c=>distancia2(c,q)<12**2)) continue;
      const modelo=mezcla(e.road,q,azar(),ctx.clock.hours), type=tipos[modelo];
      const [kind,r,end,radio]=clases[type];
      const cruise=modelo==='bici'?4.2:(principal(e.road)?13:9)*(.9+azar()*.2);
      const c={id:serie+1,kind,r,end,radio,cruise,type,modelo,avance:0,speed:3,wait:0,vx:0,vz:0,fall:0};
      c.ruta=yield* itinerario(ctx,c,e,s);
      if(c.ruta && c.ruta.some(q=>!red.vias.has(q.edge))) continue;
      if(!c.ruta || !reservar(c)) continue;
      Object.assign(c,pose(c.ruta,0));
      if(!permitido(p,c,world.listo,inicio) || !inicio && aLaVista(ctx.camera,c) || peatones.some(a=>distancia2(c,a)<(c.end+c.r+2)**2)) continue;
      c.id=++serie; if(type===1) c.helmet=azar()<.5;
      registrar(c,true); cars.push(c); dynamic.set('life:v'+c.id,c);
    }
  }
  ctx.bus.on('hit',({id,speed})=>{
    const c=dynamic.get(id)??cars.find(o=>o.id===id);
    if(c?.type===1 && !c.fall && Math.abs(speed)>4) c.fall=2.5;
  });
  const conductor={id:0,wait:0,avance:0,revision:0};
  let anticipo=0;
  function anunciar(dt) {
    if(ctx.sinJugador || (anticipo-=dt)>0) return;
    anticipo=.15; conductor.revision++;
    if(p.mode!=='voertuig' || Math.abs(p.speed)<.4) return;
    const caja=cuerpo(p), vistos=new Set();
    const sentido=-Math.sign(p.speed);
    for(let d=0;d<Math.min(32,6+Math.abs(p.speed)*2);d+=1.5) {
      const a=ctx.drive.auto?.previsto?.(d)??{x:p.x+sentido*d*caja.dx,z:p.z+sentido*d*caja.dz,
        dx:caja.dx,dz:caja.dz,y:p.y};
      a.r=caja.r; a.end=caja.end;
      const k=celda(a.x,a.z);
      for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
        const grupo=indice.get(k+i*1000000+j);
        if(!grupo) continue;
        for(const q of grupo) {
          const c=q.dueno, falta=q.d-c.avance;
          if(falta<0 || falta>35 || Math.abs(a.y-q.y)>2.8 || !touches(a,q)) continue;
          if(d>0 && (falta<1 || falta/Math.max(2,c.speed)<d/Math.abs(p.speed)-1.5)) continue;
          if(!vistos.has(c)) {
            c.turno=solicitar(c,conductor,q.d-2,tiempo);
            c.turno.edge=q.edge; vistos.add(c);
          } else c.turno.entrada=Math.min(c.turno.entrada,q.d-2);
        }
      }
    }
  }
  // Dos carrocerías ya en contacto no se liberan al caducar el turno.
  // Retrocede primero el que tiene al otro delante. Dar espacio en cadena
  // por las mismas huellas, sin reservar un carril nuevo ni mover al líder.
  function dejarPaso(c,otro) {
    const fila=new Set([otro]);
    function ceder(a) {
      if(fila.has(a) || a.repliegue || a.fall || a.speed>.15) return;
      fila.add(a);
      const i=a.ruta.findLastIndex(q=>q.d<=a.avance-7);
      if(i<0) return;
      a.repliegue={i,salida:a.ruta.slice(i)};
      a.revision=(a.revision??0)+1; a.turno=null; a.reservas.length=0;
      a.ultimoIntento=tiempo+12;
      for(const b of cars) if(b.causa===a.id && distancia2(b,a)<100 &&
        (a.x-b.x)*b.dx+(a.z-b.z)*b.dz>0) ceder(b);
    }
    ceder(c);
  }
  // Si nos cerraron el paso, volver por las huellas ya recorridas hasta
  // el inicio de un desvío completo. Nunca retroceder a ciegas ni saltar.
  function* desbloquear(c) {
    if(c.fall || c.ultimoIntento>tiempo) return;
    c.ultimoIntento=tiempo+4;
    const obstaculo=c.causa==='jugador'?p:dynamic.get(c.causa)??cars.find(o=>o.id===c.causa);
    const fin=c.ruta.at(-1);
    if(c.wait>25 && obstaculo?.causa===c.id && obstaculo.wait>2 && !obstaculo.repliegue &&
        (obstaculo.x-c.x)*c.dx+(obstaculo.z-c.z)*c.dz>0) {
      dejarPaso(c,obstaculo);
      if(c.repliegue) return;
    }
    // El conductor automático también puede estar parado frente a la fila.
    // Una sola cesión hasta que abandone el cruce, no oscilar ante un coche aparcado.
    if(c.wait>25 && obstaculo===p && ctx.drive.auto?.active &&
        (!c.ultimoCruce || distancia2(c.ultimoCruce,p)>12**2)) {
      dejarPaso(c,p);
      if(c.repliegue) { c.ultimoCruce={x:p.x,z:p.z}; return; }
    }
    if(c.wait>25 && c.type===1 && fin.d-c.avance<.01) {
      // Un callejón puede tener sitio para girar antes de la última curva.
      // Probar la salida opuesta como inicio, sin heredar arcos descartados.
      let anterior;
      for(let i=c.ruta.length-1;i>=0;i--) {
        const a=c.ruta[i], e=a.edge;
        if(c.avance-a.d>50) break;
        if(e.road.width>=4.6 || e===anterior || a.dx!==e.dx || a.dz!==e.dz || a.s<3 || a.s+4.5+e.offset+c.end+c.r+.5>e.length) continue;
        anterior=e;
        const vuelta=retorno(ctx,c,e,a.s,true);
        if(!vuelta || distancia2(vuelta[0],a)>.0001) continue;
        const b=vuelta.at(-1), camino=yield* itinerario(ctx,c,b.edge,b.s,true);
        if(c.fuera || c.wait<2) return;
        if(!camino || distancia2(camino[0],b)>.0001 || camino.some(q=>!red.vias.has(q.edge))) continue;
        for(const q of vuelta) q.d+=a.d;
        for(const q of camino) q.d+=b.d;
        c.repliegue={i,salida:vuelta.concat(camino.slice(1))}; c.turno=null; c.reservas.length=0;
        c.revision=(c.revision??0)+1;
        return;
      }
    }
    // Si el de delante necesita retroceder, hacer espacio una sola vez por
    // encuentro. No competir por cambiar de carril en la misma dirección.
    if(obstaculo?.repliegue && !obstaculo.cedido && obstaculo!==c.cedido &&
        (obstaculo.x-c.x)*c.dx+(obstaculo.z-c.z)*c.dz>0 && c.wait>4) {
      const i=c.ruta.findLastIndex(q=>q.d<=c.avance-23);
      if(i>=0) {
        c.repliegue={i,salida:c.ruta.slice(i)};
        c.cedido=obstaculo; c.hasta=tiempo+20; c.revision=(c.revision??0)+1;
        c.turno=null; c.reservas.length=0;
        return;
      }
    }
    const i=c.ruta.findLastIndex(q=>q.d<c.avance-19 && q.dx===q.edge.dx && q.dz===q.edge.dz);
    if(i<0) return;
    const a=c.ruta[i];
    let salida;
    if(obstaculo && fin.d-c.avance>18) {
      const tramo=c.ruta.slice(i);
      salida=rodear(ctx,c,tramo,obstaculo,a.d);
      if(salida===tramo) salida=null;
    }
    if(!salida && (fin.d-c.avance<18 || obstaculo===p)) {
      salida=yield* itinerario(ctx,c,a.edge,a.s,true);
      if(!salida || distancia2(a,salida[0])>.0001) return;
      for(const q of salida) q.d+=a.d;
    }
    if(!salida || c.fuera || c.wait<2 || salida.some(q=>!red.vias.has(q.edge))) return;
    c.repliegue={i,salida}; c.turno=null; c.reservas.length=0;
    c.revision=(c.revision??0)+1;
  }
  function mover(c,dt) {
    let espacio=c.ruta.at(-1).d-c.avance;
    c.causa='fin';
    if(c.turno && !vigente(c.turno,tiempo,red.vias)) c.turno=null;
    if(c.turno) { espacio=c.turno.entrada-c.avance; c.causa='jugador'; }
    if(c.reservas.length) c.reservas=c.reservas.filter(t=>vigente(t,tiempo,red.vias));
    for(const turno of c.reservas) {
      const {o,entrada}=turno;

      if(entrada-c.avance>40) break;
      if(entrada-c.avance<espacio) { espacio=entrada-c.avance; c.causa=o.id; }
    }
    for(const a of peatones) {
      if(!a.travesia || distancia2(c,a)>225) continue;
      const x=a.x-c.x,z=a.z-c.z,frente=x*c.dx+z*c.dz;
      if(frente<=0 || Math.abs(x*c.dz-z*c.dx)>c.r+.6) continue;
      const libre=frente-c.end-c.r-1.5;
      if(libre<espacio) { espacio=libre; c.causa=a.id; }
    }
    c.fall=Math.max(0,c.fall-dt);
    if(c.cedido && (!c.cedido.repliegue || c.cedido.fuera || tiempo>=c.hasta)) c.cedido=null;
    else if(c.cedido && !c.repliegue && distancia2(c,c.cedido)<25**2) espacio=0;
    const meta=Math.min(c.limite,Math.sqrt(7*Math.max(0,espacio)));
    const maniobra=c.repliegue;
    const v=c.fall?0:Math.min(maniobra?2:meta,c.speed+2.6*dt);
    const d=maniobra?Math.max(c.avance-v*dt,c.ruta[maniobra.i].d):
      c.avance+Math.min(v*dt,Math.max(0,espacio));
    const q=ejes(c.ruta,d,c);
    const otro=cars.find(o=>o!==c && touches(q,o))??peatones.find(o=>ocupa(q,o));
    const jugador=!ctx.sinJugador && Math.abs(q.y-p.y)<2.8 && ocupa(q,p);
    if(jugador || otro || !world.listo(q.x,q.z)) {
      c.causa=jugador?'jugador':otro?.id??'borde'; c.speed=c.vx=c.vz=0;
      if(otro?.kind==='mens' && !jugador && c.wait>.6) otro.bloqueado=c;
    } else {
      c.vx=(q.x-c.x)/dt; c.vz=(q.z-c.z)/dt;
      Object.assign(c,q); c.avance=d; c.speed=v;
      if(maniobra && d===c.ruta[maniobra.i].d) {
        registrar(c,false);
        c.ruta=c.ruta.slice(0,maniobra.i).concat(maniobra.salida);
        c.repliegue=null; c.turno=null; c.speed=0;
        registrar(c,true);
      }
    }
    c.wait=c.speed<.15?c.wait+dt:0;
    // Si alguien entró por detrás, cancelar la marcha atrás antes de
    // volver a evaluar el carril original. Nunca borrar al que estorba.
    if(maniobra && !c.speed && c.wait>3) { c.repliegue=null; c.ultimoIntento=tiempo+3; }
    if(c.wait>=3 && c.wait-dt<3) ctx.bus.emit('traffic:horn',{x:c.x,z:c.z,kind:c.kind,motivo:'espera',toque:'corto'});
  }
  function actualizar(dt) {
    red.actualizar(world.blocks);
    if (!cursor) muestra.length=0;
    muestrear(320);
    caminar(dt,muestra,demanda(ctx).gente,inicio,cars);
    poblar(dt);
    anunciar(dt);
    for(const c of cars) mover(c,dt);
    inicio=false;
  }
  function iniciar() {
    limpiar();
    while (!red.actualizar(world.blocks,1024)) { /* antes de abrir la escena */ }
    muestrear(Infinity);
    poblar(.001);
    caminar(.001,muestra,demanda(ctx).gente,true,cars);
    inicio=false;
  }
  return {cars,peatones,actualizar,iniciar,limpiar,datos:()=>({autos:cars.length,gente:peatones.length,arcos:red.vias.size,retiros})};
}