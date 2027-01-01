import { admitir, fondo, ramales, reserva, retornar } from './retorno.js';
import { touches, ocupa, muro } from '../drive/cuerpo.js';
import { conducir, desvio } from './giro.js';
import { reconsider, clear, lateral, maneuver, patience, sameObstacle, stationary } from './pass.js';
import { circuitoPrincipal } from '../world.js';
import { negociar } from './cruces.js';
import { conductor } from './conductores.js';
import { access } from './access.js';
import { graph, point } from './graph.js';

const kinds=['scooter','motor','scooter','motor','scooter','motor','golfkar','auto','taxi','bus'];
const widths=[.4,.4,.4,.4,.4,.4,.75,.88,.88,1.06];
const ends=[.6,.65,.6,.65,.6,.65,.68,1.13,1.13,2.42];
const dist=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;

function vehicle(id,type) {
  return {id,type,kind:kinds[type],r:widths[type],end:ends[type],vx:0,vz:0,wait:0,behind:null,pass:null,delay:0,retry:0};
}
// Spelaannames, geen waarnemingen. Eigen reeks zodat de routes gelijk blijven.
function dress(c,seed,helmetRate=.5) {
  let state=seed^Math.imul(c.id,0x9e3779b1);
  const sample=()=>((state=(Math.imul(state,22695477)+1)>>>0)/4294967296);
  c.helmet=sample()<helmetRate;
  const seats=sample();
  c.passengers=seats<.09?2:seats<.36?1:0;
  c.armHelmet=!c.helmet && sample()<.32;
  c.groceries=sample()<.23;
  c.fall=0;
}
// Bit 0 helm, 1-2 passagiers, 3 losse helm, 4 tas, daarna valtijd in tienden.
function pack(c) {
  return +c.helmet | c.passengers<<1 | c.armHelmet<<3 | c.groceries<<4 | Math.round(c.fall*10)<<5;
}
// Distancia mínima entre paradas servidas en un sentido; si falta más, el juego añade
// paradas estimadas (no son de OpenStreetMap) para que el viaje sea jugable.
export const GAP=2000, DWELL=8;
// El recorrido del bus como polilínea con posición de arco, y las paradas proyectadas en ella.
export function line(world) {
  const road=world.roads.find(world.busRoad??circuitoPrincipal);
  if(!road) return null;
  const pts=[], at=[0];
  for(let i=0;i<road.line.length;i++) {
    const p=road.line[i];
    if(i) at.push(at[i-1]+Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]));
    pts.push(p);
  }
  function project(x,z) {
    let best={d:Infinity};
    for(let i=1;i<pts.length;i++) {
      const [ax,az]=pts[i-1],[bx,bz]=pts[i],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l2));
      const d=Math.hypot(x-ax-t*dx,z-az-t*dz);
      if(d<best.d) best={d,i,t,pos:at[i-1]+t*Math.sqrt(l2),dx:dx/Math.sqrt(l2),dz:dz/Math.sqrt(l2)};
    }
    return best;
  }
  // Derecha del sentido de la vía: (x-ax)*(-dz)+(z-az)*dx > 0 sirve al sentido +.
  const served={1:[], '-1':[]};
  for(const s of world.stops??[]) {
    const q=project(s.x,s.z);
    if(q.d>16) continue;
    const [ax,az]=pts[q.i-1];
    served[q.dx*(s.z-az)-q.dz*(s.x-ax)>0?'1':'-1'].push({...s,pos:q.pos,estimated:false});
  }
  // Huecos más largos que GAP, también desde y hasta los extremos de la vía.
  for(const sign of [1,-1]) {
    const real=served[sign].sort((a,b)=>a.pos-b.pos), filled=[...real];
    const bounds=[0,...real.map(s=>s.pos),at[at.length-1]];
    for(let i=0;i+1<bounds.length;i++) {
      const from=bounds[i]+(i?GAP/2:0), to=bounds[i+1]-(i+1<bounds.length-1?GAP/2:0);
      for(let d=from;d<to;d+=GAP) {
        const k=at.findIndex((v,j)=>j>0&&v>=d);
        filled.push({id:`est:${sign}:${Math.round(d)}`,kind:'estimada',name:'',x:pts[k-1][0],z:pts[k-1][1],pos:d,estimated:true});
      }
    }
    served[sign]=filled.sort((a,b)=>a.pos-b.pos);
  }
  return {pts,at,project,served,length:at[at.length-1]};
}
export function stopAhead(l,c) {
  if(!l) return null;
  const q=l.project(c.x,c.z);
  const sign=q.dx*c.dx+q.dz*c.dz>=0?1:-1;
  let best=null;
  for(const s of l.served[sign]) {
    const d=(s.pos-q.pos)*sign;
    if(d>0.3 && s!==c.cleared && (!best||d<best.d)) best={d,stop:s};
  }
  return best;
}

export function traffic(ctx,rand,visible,seed,barrio) {
  const edges=barrio?[]:graph(ctx.world.roads,ctx.world.busRoad??circuitoPrincipal), cars=[], {player,dynamic}=ctx;
  ramales(edges);
  const limit=ctx.quality==='laag'?15:40, track=barrio?null:line(ctx.world);
  const local=!!ctx.localTraffic, simular=()=>local || ctx.net.host;
  let serial=0, origin, pool, ring, first=true, host=simular(), retry=0;
  let hora=0, pulsado=false, ultimo=-10;
  const zonas=new Map();
  function pitar(c,motivo,toque) {
    if(dist(c,player)>48**2) return;
    const zona=Math.floor(c.x/80)+':'+Math.floor(c.z/80);
    if(c!==player && (hora-ultimo<5 || hora-(zonas.get(zona)??-10)<9)) return;
    if(c===player && hora-ultimo<.4) return;
    if(barrio && zonas.size>32) zonas.clear();
    ultimo=hora; zonas.set(zona,hora);
    ctx.bus.emit('traffic:horn',{x:c.x,z:c.z,kind:c.kind??c.vehicle,motivo,toque});
  }
  const add=c=>{
    c.driver=conductor(c.id,seed,ctx.trafficProfile);
    c.cruise=c.type===6?3.5+c.driver.phase*.32:c.driver.v;
    cars.push(c); dynamic.set('life:v'+c.id,c); };
  const remove=i=>{ dynamic.delete('life:v'+cars[i].id); cars.splice(i,1); };
  const boarding=access(ctx,cars,remove);
  ctx.bus.on('hit',({id,speed})=>{
    const c=dynamic.get(id)??cars.find(o=>o.id===id);
    if(simular() && c?.helmet!==undefined && !c.fall && Math.abs(speed)>4) c.fall=2.5;
  });
  function route(e,bus) {
    const options=e.b.out.filter(o=>!bus||o.ring);
    const salidas=options.filter(o=>o.b!==e.a);
    const libres=salidas.filter(o=>o.ramal===e.ramal || admitir(o,bus,cars));
    const ahead=libres.length?libres:salidas;
    if(!ahead.length) return barrio?barrio.final(e,options[0]):options[0];
    if(barrio) return barrio.salida(e,bus)??ahead[0];
    if(ahead.length===1 || rand()<.3) return ahead[Math.floor(rand()*ahead.length)];
    return ahead.reduce((a,b)=>(a.dx-b.dx)*e.dx+(a.dz-b.dz)*e.dz>0?a:b);
  }
  const riders=c=>c.type===9 && [...ctx.peers.values()].some(o=>o.mode==='bus'&&dist(o,c)<14**2);
  function incorporar(edge,s,tipo,modelo) {
    const next=route(edge,tipo===9);
    if(!next || next===edge) return;
    const c=vehicle(++serial,tipo);
    if(tipo<6) dress(c,seed,ctx.helmetRate);
    Object.assign(c,point(edge,s,edge,next),{dx:edge.dx,dz:edge.dz,edge,s,next,prev:edge,speed:3,modelo});
    add(c);
    return c;
  }
  function populate(dt) {
    if(barrio) return barrio.poblar(dt,cars,incorporar,remove);
    if(!origin || dist(origin,player)>60**2) {
      first=!origin || dist(origin,player)>450**2;
      origin={x:player.x,z:player.z}; retry=0;
      pool=edges.filter(e=>e.length>6 && dist(e.a,player)<335**2);
      ring=pool.filter(e=>e.ring);
      pool.sort((a,b)=>dist(a.a,player)-dist(b.a,player));
    }
    for(let i=cars.length-1;i>=0;i--) {
      const c=cars[i];
      // Un bus con alguien cerca que sube o viaja en él se queda.
      if(!c.reserved && !riders(c) && (dist(c,player)>380**2 || c.wait>20) && (first||!visible(c))) remove(i);
    }
    retry-=dt;
    if(retry>0 || !pool.length) return;
    retry=.3;
    for(let tries=0;cars.length<limit && tries<limit*10;tries++) {
      const bus=tries<limit*3 && ring.length && cars.filter(c=>c.type===9).length<2;
      const list=bus?ring:pool;
      const edge=list[Math.floor(rand()**2*list.length)], s=rand()*edge.length;
      const next=route(edge,bus);
      if(!next || !admitir(edge,bus,cars) || edge.ramal?.ultimo===edge && edge.length-s<12 || edge.a.degree===1 && s<5) continue;
      const p=point(edge,s,edge,next);
      if(dist(p,player)<10**2 || dist(p,player)>370**2 || (!first && visible(p)) || cars.some(c=>dist(c,p)<9**2)) continue;
      if(bus && cars.some(o=>o.type===9 && dist(o,p)<220**2)) continue;
      const c=vehicle(++serial,bus?9:serial%9);
      if(c.type<6) dress(c,seed,ctx.helmetRate);
      Object.assign(c,p,{dx:edge.dx,dz:edge.dz,edge,s,next,prev:edge,speed:3}); add(c);
    }
    first=false;
  }
  function move(c,dt,walkers,cars) {
    if(barrio) c.causa='maniobra';
    const comparte=!barrio || barrio.mismoNivel(c,player);
    if(c.fall>0) {
      c.fall=Math.max(0,c.fall-dt); c.speed=c.vx=c.vz=0; return;
    }
    const e=c.edge, left=e.length-c.s;
    if(barrio && (c.next===e || !barrio.vigente(c.next))) c.next=route(e,c.type===9)??e;
    const final=fondo(c), espacio=reserva(c);
    if(c.cambio>0) { c.cambio-=dt; c.speed=c.vx=c.vz=0; return; }
    if(c.retorno || final && left<=espacio && !c.pass && !c.dwell) return retornar(c,dt,ctx,cars,walkers,route);
    let speed=Math.min(c.cruise,e.road.width<6?7:12);
    const curva=e.dx*c.next.dx+e.dz*c.next.dz;
    if(final) speed=Math.min(speed,Math.sqrt(4+9*Math.max(0,left-espacio)));
    if(barrio) speed=Math.min(speed,barrio.limite(c,left));
    if(curva<.8) speed=Math.min(speed,Math.sqrt(9+10*Math.max(0,left-6)));
    if(c.type===6) {
      c.duda=(c.duda??(10+c.driver.phase))-dt;
      if(c.duda<0) speed=.85;
      if(c.duda< -1.25) c.duda=17+c.driver.phase*2;
    }
    if(comparte && c.type>=8 && !c.pass && !c.recogido && player.mode==='voet' && ctx.input?.horn) {
      const x=player.x-c.x,z=player.z-c.z,d=x*c.dx+z*c.dz, lado=z*c.dx-x*c.dz;
      if(d>0 && d<24 && lado>1.5 && lado<5) {
        speed=Math.min(speed,Math.sqrt(8*Math.max(0,d-1)));
        if(d<=1.4) { c.dwell=5; c.recogido=true; }
      }
    }
    if(c.type===7 || c.type===8) {
      // Solo en rectas anchas, lejos del cruce y con salida libre.
      if(!c.dwell && !c.pass && e.road.width>=8 && c.s>16 && left>25 && c.speed>3 &&
          !cars.some(o=>o!==c && dist(c,o)<25**2) && (c.km=(c.km||0)+dt*c.speed)>550+150*c.driver.phase) {
        c.dwell=4; c.km=0;
      }
      if(c.dwell>0) { speed=0; c.dwell=Math.max(0,c.dwell-dt); }
    }
    if(c.type===9) {
      const ahead=stopAhead(track,c);
      if(c.dwell>0) speed=0;
      else if(ahead && ahead.d<=1.4) { c.dwell=DWELL; c.stop=ahead.stop; c.cleared=null; speed=0; }
      else if(ahead) speed=Math.min(speed,Math.sqrt(2*1.2*(ahead.d-1.4)));
      if(c.dwell>0) {
        // Alarga la parada si alguien a pie viene corriendo hacia la puerta, con un máximo.
        const near=player.mode==='voet'&&!player.busy&&dist(player,c)<14**2;
        c.waited=(c.waited??0)+dt;
        if(near && c.dwell<4 && c.waited<20) c.dwell=4;
        if((c.dwell-=dt)<=0) { c.dwell=0; c.waited=0; c.cleared=c.stop; c.salida=2; }
      }
    }
    let obstacle, nearest=Infinity;
    // La posición real también conserva el avance por la derecha en clientes antiguos.
    const moto=c.type<6, margen=e.road.width/2-e.offset-c.r-(e.offset?.12:.01);
    let lado=0;
    if(moto && !c.pass && !c.centrado && margen>0) {
      const libre=Math.min(.65,margen);
      lado=libre*(.55*Math.sin(c.s*.17+c.driver.phase)+c.driver.side);
      for(const o of cars) {
        if(o===c || o.edge!==e || o.pass || o.dwell || o.reserved || o.type<6 || left<9) continue;
        const d=o.s-c.s;
        if(d< -o.end-4 || d>15 || d>0 && o.speed>c.cruise-1.4) continue;
        const borde=(o.z-e.a.z)*e.dx-(o.x-e.a.x)*e.dz+o.r+c.r+.28-e.offset;
        if(borde<=margen) {
          lado=Math.max(lado,borde);
          if(d>0 && d<6 && c.speed>o.speed+1 && c.lado>.45 && c.avisoDerecha!==o.id && c.driver.horn>.45) {
            c.avisoDerecha=o.id;
            pitar(c,'derecha',c.driver.gap>1?'doble':'corto');
          }
        }
      }
      lado*=Math.min(1,left/7,c.s/5);
    }
    if(c.salida>0) {
      c.salida=Math.max(0,c.salida-dt);
      if(e.offset>c.r+.45) lado=-.34*Math.sin(c.salida*Math.PI/2);
    }
    const pasado=(c.x-player.x)*e.dx+(c.z-player.z)*e.dz-c.end-4;
    if(comparte && !e.offset && stationary(player) && dist(c,player)<26**2 && !c.pass &&
        pasado<10) {
      const centro=(player.z-e.a.z)*e.dx-(player.x-e.a.x)*e.dz;
      if(Math.abs(centro)<c.r+1.5) {
        const ancho=Math.min(c.r+1.96,margen+Math.abs(centro));
        if(ancho>=c.r+1.32) {
          const izquierda=centro>.3 || Math.abs(centro)<.3 && c.lado<-.5 && ancho-centro<=margen;
          // Volver al centro a lo largo de diez metros, sin meter la
          // punta de la moto de golpe en el corredor del peatón.
          const t=Math.max(0,pasado/10);
          lado+=(centro+(izquierda?-ancho:ancho)-lado)*(1-t*t*(3-2*t));
          if(e.b.degree>2) {
            const recta=e.b.out.find(o=>o.dx*e.dx+o.dz*e.dz>.95 && !o.offset);
            if(recta) c.next=recta;
          }
        }
      }
    }
    if(moto && c.wait>.55 && !c.pass) {
      for(const o of cars) {
        if(o===c || o.edge!==e || Math.abs(o.s-c.s)>o.end+2) continue;
        const sep=(c.z-o.z)*e.dx-(c.x-o.x)*e.dz;
        if(Math.abs(sep)>c.r+o.r-.1) lado=Math.sign(sep)*Math.min(margen,Math.abs(c.lado||0)+.5);
      }
    }
    if(!c.pass && e.offset && margen>0 && c.wait>1 && cars.some(o=>
        o!==c && dist(c,o)<8**2 && o.dx*c.dx+o.dz*c.dz<-.25)) c.abrir=3;
    const frenteJugador=e.dx*Math.sin(player.yaw)+e.dz*Math.cos(player.yaw);
    const opuesto=comparte && e.offset && player.mode==='voertuig' && frenteJugador>.5 && dist(c,player)<30**2;
    if(opuesto && !c.pass) lado=Math.max(lado,margen);
    if(c.abrir>0) { lado=margen; c.abrir-=dt; }
    if(comparte && moto && player.mode==='voet' && dist(c,player)<18**2) {
      const peaton=(player.z-e.a.z)*e.dx-(player.x-e.a.x)*e.dz-e.offset;
      if(peaton>1) lado=Math.min(lado,peaton-(e.offset<=2?1.42:1.13));
    }
    if(c.pass && !c.pass.movil) speed=Math.min(speed,5.2);
    if(!c.pass && !c.dwell && (c.type===7 || c.type===8) && (c.revisar=(c.revisar||0)-dt)<=0) {
      c.revisar=.4;
      for(const o of cars) {
        if(o.edge!==e || o.type!==6 || o.pass || o.s-c.s<6 || o.s-c.s>15 || c.cruise-o.cruise<2) continue;
        const plan=desvio(c,o,true);
        // Reservar también la distancia que recorrerá el carrito durante la maniobra.
        const tiempo=(plan.back-c.s+3)/(c.cruise-o.cruise)+1;
        plan.back+=tiempo*o.cruise; plan.end=plan.back+15; plan.movil=true;
        if(clear(ctx,e,c.s,c.r,c.end,plan,c,walkers)) { c.pass=plan; break; }
      }
    }
    function brake(o,r,end=0,crossing=false) {
      const x=o.x-c.x,z=o.z-c.z, gap=x*e.dx+z*e.dz;
      if(gap<=0 || gap>25) return;
      let side=x*e.dz-z*e.dx;
      if(c.pass) {
        if(sameObstacle(c.pass.obstacle,o) && (stationary(o) || c.pass.movil)) return;
        const future=side+lateral(c.pass,c.s)-lateral(c.pass,c.s+gap);
        if(side*future<0 || Math.abs(future)<Math.abs(side)) side=future;
      }
      const drift=crossing?(o.vx*e.dz-o.vz*e.dx)*Math.min(1.2,gap/(c.speed+1)):0;
      if(Math.min(Math.abs(side),Math.abs(side+drift))>r+c.r+.24 && side*(side+drift)>0) return;
      if(o===player && opuesto && Math.abs(side)>c.r+1.08) return;
      const stopped=!crossing && (o.fall || o.type==null && stationary(o));
      if(stopped && !(o===player && opuesto) && gap<nearest) { obstacle=o; nearest=gap; }
      const room=gap-r-end-c.r-c.end;
      const antes=speed;
      const follow=o.edge && !stopped && o.edge.dx*e.dx+o.edge.dz*e.dz>.85;
      speed=Math.min(speed,Math.max(0,follow?(room-.65)/c.driver.headway:(room-(stopped && e.offset>=1.25 && !opuesto?10:.9))*.85));
      if(barrio && speed<antes) c.causa=o===player?'jugador':o.id??'otro';
    }
    // Quien va dentro de un bus no cuenta como obstáculo para ese bus.
    const riding=o=>o.vehicle==='bus'||o.mode==='bus'||o.mode==='buszit';
    if(comparte && player.mode==='voet' && !player.busy) speed=Math.min(speed,negociar(c,player,ctx.input?.horn,ctx.world.crossings,dt));
    else c.encuentro=null;
    // En las calles partidas en arcos cortos el desvío no cabe en un solo
    // arco. Conservar el costado elegido mientras quede espacio en la vía.
    let rodear=false;
    if(barrio && comparte && player.mode==='voertuig' && stationary(player) && !c.pass &&
        dist(c,player)<24**2 && pasado<7 && curva>.88) {
      const centro=(player.z-e.a.z)*e.dx-(player.x-e.a.x)*e.dz;
      const ancho=1.32+1.25*Math.sqrt(Math.max(0,1-frenteJugador**2))+c.r;
      const borde=e.road.width/2-c.r-.12;
      if(Math.abs(centro-e.offset)<ancho && Math.abs(centro)+borde>=ancho) {
        const meta=centro+(centro>=0?-ancho:ancho);
        const t=Math.max(0,pasado/7);
        lado=(meta-e.offset)*(1-t*t*(3-2*t));
        speed=Math.min(speed,4);
        rodear=true;
      }
    }
    if(comparte && !riding(player) && !rodear) brake(player,player.mode==='voet'?.36:e.offset?1.3:1.1);
    if(ctx.drive?.parked) brake(ctx.drive.parked,1.3);
    for(const o of ctx.peers.values()) if(!riding(o)) brake(o,1.3);
    for(const o of walkers) if(!o.air && !o.water && dist(o,c)<32**2) brake(o,o.r,0,true);
    for(const o of cars) {
      if(c===o || dist(c,o)>32**2) continue;
      if(final && o.edge===e && (o.s>c.s || o.retorno)) {
        const libre=left-reserva(o)-c.end-c.r-4;
        speed=Math.min(speed,Math.max(0,libre*.85));
      }
      if(e.b.degree>2 && left<14 && e.b===o.edge.b && e!==o.edge) {
        const d=o.edge.length-o.s;
        // Una vez dentro manda el avance; desempatar por el giro y luego por ID.
        const turno=left-c.speed*.35+(e.dx*c.next.dx+e.dz*c.next.dz)*.1;
        const otro=d-o.speed*.35+(o.edge.dx*o.next.dx+o.edge.dz*o.next.dz)*.1;
        if(turno<otro || turno===otro && c.id<o.id) continue;
        // El borde del corredor se desplaza al rodear un obstáculo en la esquina.
        const borde=Math.abs(o.lado||0);
        if(d<14 && d<Math.max(5+borde,o.speed*c.driver.gap+3)) {
          speed=Math.min(speed,Math.max(0,left-3-borde-c.end-c.driver.gap));
        }
      }
      if(o.edge.dx*e.dx+o.edge.dz*e.dz<-.25 && !c.pass &&
          (c.abrir>0 || Math.abs((o.x-c.x)*e.dz-(o.z-c.z)*e.dx)>c.r+o.r+.08)) {
        if(c.abrir>0) speed=Math.min(speed,1.6);
      } else if(o.edge!==e || o.s>c.s || o.pass) brake(o,o.r,o.end);
      // La fila conserva el hueco de quien aún podría volver en reversa.
      if(o.pass && o.edge===e && c.s<o.s && (o.s<o.pass.back || o.pass.retreat)) {
        const room=o.pass.start-c.s-o.r-o.end-c.r-c.end-2;
        speed=Math.min(speed,Math.max(0,room*.85));
      }

    }
    if(!c.pass && !c.apartar && !c.dejar && obstacle && nearest<22 && !c.dwell) {
      if(!sameObstacle(c.behind,obstacle)) { c.behind=obstacle; c.delay=0; }
      const wait=patience(c.kind)*c.driver.wait;
      if(c.delay<wait && c.delay+dt>=wait && (c.kind==='auto'||c.kind==='taxi') && dist(c,player)<35**2)
        pitar(c,'obstáculo',c.driver.horn>.5?'largo':'corto');
      c.delay+=dt;
      if((nearest>14 || moto || c.delay>=wait || c.speed<2) && (c.retry=(c.retry||0)-dt)<=0) {
        c.retry=.35;
        const plan=desvio(c,obstacle);
        if(plan.start>=0 && (clear(ctx,e,plan.start,c.r,c.end,plan,c,walkers) ||
            plan.start<c.s-.01 && e.offset>=1.25 && plan.end+c.end+c.r+2<e.length && c.wait>1)) {
          if(plan.start<c.s-.01) {
            c.preparar=plan.start;
            if(c.type>=7 && !c.avisoAtras) { pitar(c,'obstáculo','corto'); c.avisoAtras=true; }
          } else { c.pass=plan; c.centrado=true; c.preparar=null; }

        }
      }
    } else c.behind=null;
    if(c.wait<2 && c.wait+dt>=2 && c.speed<.15 && !c.dwell && c.driver.horn>.45 && !obstacle)
      pitar(c,'fila','largo');
    if(c.pass?.movil && !c.aviso) { pitar(c,'adelantamiento',c.driver.horn>.5?'doble':'corto'); c.aviso=true; }
    if(!c.pass) c.aviso=false;
    if(c.cortesia>0) { speed=Math.min(speed,2); c.cortesia-=dt; }
    const giro=e.dx*c.next.dz-e.dz*c.next.dx;
    c.giro=c.driver.phase/6.28<c.driver.signal?(c.pass?1:left<12?-Math.sign(Math.abs(giro)>.3?giro:0):0):0;
    if(c.pass) {
      lado=0;
      const {rear}=reconsider(ctx,e,c.s,c.r,c.end,c.pass,c,walkers);
      if(c.pass.retreat) speed=rear?-2.4:0;
    }
    if((!obstacle && e.offset) || c.pass) c.preparar=null;
    if(!e.offset && !c.abrirIzquierda && obstacle && nearest<5 && Math.abs(lado)>1 && Math.abs(c.lado||0)<1) c.preparar=c.s+nearest-10;
    if(!e.offset && c.preparar!=null && c.s<=c.preparar+.01) { c.preparar=null; c.abrirIzquierda=true; }
    if(c.abrirIzquierda && !e.offset && Math.abs(lado)>1) lado=-Math.abs(lado);
    else c.abrirIzquierda=false;
    // Si dos conductores quedan frente a frente, despejar primero el cruce.
    // No dar marcha atrás si alguien ocupa el corredor trasero.
    if(!c.pass && !c.dwell && c.wait>2 && opuesto && dist(c,player)<9**2 && c.s>6 && !c.ceder) {
      c.ceder=c.s-5;
    }
    if(player.mode==='voertuig' && Math.abs(frenteJugador)<.7 && c.wait>2 && left<14 &&
        dist(c,player)<7**2 && !c.dwell && !c.apartar && c.s>2) {
      c.pass=null; c.apartar=Math.max(.5,c.s-5);
    }
    // Sale primero el que ya abandona la calle. En igualdad de
    // condiciones cede el id mayor; el otro espera hasta abrir hueco.
    if(c.wait>1.5 && !c.dwell && c.s>2 && !c.apartar && !c.ceder) {
      const rival=cars.find(o=>o!==c && o.wait>1 && dist(c,o)<(c.r+o.r+c.end+o.end+2)**2 &&
        c.dx*o.dx+c.dz*o.dz<-.6 && (o.x-c.x)*c.dx+(o.z-c.z)*c.dz>0);
      if(rival && !rival.apartar && (rival.s<=2 || (e.salida && !rival.edge.salida?false:
        !e.salida && rival.edge.salida || c.id>rival.id))) {
        c.pass=rival.pass=null; c.apartar=Math.max(.5,c.s-6); rival.dejar=c;
      }
    }
    if(c.dejar?.apartar) speed=0;
    else c.dejar=null;
    if(c.apartar) {
      if(c.s<=c.apartar+.01 || c.wait>(player.mode==='voertuig'?12:5)) c.apartar=null;
      else c.preparar=c.apartar;
    }
    if(c.ceder!=null) {
      if(c.s<=c.ceder+.01 || !opuesto || c.pass) c.ceder=null;
      else c.preparar=c.ceder;
    }
    if(c.preparar!=null) {
      lado=c.ceder?margen:c.apartar?Math.max(0,margen-.45):0;
      const detras=o=>{
        if(!o || o===c || o.air || o.water || o.small) return false;
        const x=c.x-o.x,z=c.z-o.z,d=x*c.dx+z*c.dz;
        return d>0 && d<c.end+c.r+(o.r??1)+(o.end??1)+1 && Math.abs(x*c.dz-z*c.dx)<c.r+(o.r??1)+.45;
      };
      const siguiente=cars.find(detras);
      if(siguiente && (c.apartar || c.ceder) && player.mode==='voertuig' && siguiente.wait>1 &&
          !siguiente.dwell && !siguiente.retorno && siguiente.s>2 && !siguiente.apartar &&
          siguiente.dx*c.dx+siguiente.dz*c.dz>.3) {
        siguiente.pass=null; siguiente.apartar=Math.max(.5,siguiente.s-6);
      }
      const ocupado=siguiente || walkers.some(detras) || detras(player) || detras(ctx.drive?.parked) || [...ctx.peers.values()].some(detras);
      if(c.s>c.preparar+.01) speed=ocupado?0:-2.6;
      else { speed=0; c.retry=0; }
    }
    c.speed=Math.max(c.speed-8*dt,Math.min(speed,c.speed+(c.type===9?3.45:2.6)*dt));
    if(final && left<espacio+20) lado=moto?Math.max(0,Math.min(e.offset-.85,(c.kind==='motor'?2.3:2)-e.offset)):0;
    if(c.speed<0 && speed>=0 || Math.abs(c.speed)<1e-7) c.speed=0;
    if(!c.speed) {
      c.vx=c.vz=0; c.wait=c.dwell?0:c.wait+dt;
      c.inclinacion=(c.inclinacion||0)*Math.exp(-dt*9);
      return;
    }
    const p=conducir(c,lado,dt,c.pass?.retreat?c.pass.start:c.preparar);
    let edge=e, s=c.s+p.avance, prev=c.prev, next=c.next;
    if(!c.pass && p.avance>0) s=Math.max(s,(p.x-e.a.x)*e.dx+(p.z-e.a.z)*e.dz);
    // En la bisectriz la nueva calzada ya puede quedar más cerca aunque
    // la proyección sobre el eje anterior aún no llegue hasta el vértice.
    if(barrio && !c.pass && !final && c.speed>0 && next!==e && s<e.length && left<espacio) {
      const u=(p.x-e.b.x)*next.dx+(p.z-e.b.z)*next.dz;
      if(u>e.length-s && u<next.length && p.dx*next.dx+p.dz*next.dz>0) s=e.length+u;
    }
    while(s>=edge.length && next) {
      s-=edge.length; prev=edge; edge=next; next=route(edge,c.type===9);
    }
    if(!next && s<edge.length) next=edge;
    if(!next || edge===e && c.next===e && s<c.s && !c.pass) { c.speed=0; c.wait+=dt; c.vx=c.vz=0; return; }
    lado=(p.z-edge.a.z)*edge.dx-(p.x-edge.a.x)*edge.dz-edge.offset;
    const candidate=Object.assign(p,{kind:c.kind,r:c.r,end:c.end});
    // No girar la esquina trasera contra quien quedó pegado al costado.
    if(!c.pass && e===edge && cars.some(o=>o!==c && touches(p,o))) {
      p.x=c.x+c.dx*c.speed*dt; p.z=c.z+c.dz*c.speed*dt;
      p.dx=c.dx; p.dz=c.dz; p.volante=0;
      s=c.s+c.speed*dt*(c.dx*e.dx+c.dz*e.dz);
      lado=(p.z-e.a.z)*e.dx-(p.x-e.a.x)*e.dz-e.offset;
    }
    const tramo=Math.max(0,Math.min(edge.length,(p.x-edge.a.x)*edge.dx+(p.z-edge.a.z)*edge.dz));
    const fuera=(p.x-edge.a.x-tramo*edge.dx)**2+(p.z-edge.a.z-tramo*edge.dz)**2>(edge.road.width/2)**2;
    const playerGap=(player.mode==='voet'?.38:1.1)+c.r;
    const frente=(player.x-candidate.x)*p.dx+(player.z-candidate.z)*p.dz;
    const peligro=comparte && player.mode==='voet' && !player.busy && frente>=0 && frente<c.end+playerGap &&
      Math.abs((player.x-p.x)*p.dz-(player.z-p.z)*p.dx)<playerGap;
    if(peligro && c.speed>4 && Math.abs(player.speed)>1) ctx.bus.emit('traffic:fall');
    const riesgo=o=>o && dist(candidate,o)<81 && o!==c && !o.air && !o.water && !o.small && !riding(o) &&
      ocupa(candidate,o) && (!ocupa(c,o) || dist(candidate,o)<=dist(c,o));
    const blocked=(comparte && riesgo(player)) || riesgo(ctx.drive?.parked) || walkers.some(riesgo);
    let unsafe=muro(candidate,ctx.drive?.space?.wall);
    for(const o of ctx.peers.values()) if(riesgo(o)) unsafe=true;
    const choque=o=>o!==c && touches(candidate,o);
    if(fuera || peligro || blocked || unsafe || cars.some(choque) || barrio && !barrio.paso(c,p,edge,s)) {
      if(barrio) c.causa=fuera?'geometría':unsafe?'muro':riesgo(player)?'jugador':walkers.find(riesgo)?.id??cars.find(choque)?.id??'borde';
      c.speed=0;
    }
    else {
      Object.assign(c,p,{edge,s,next,prev,lado});
      if(edge!==e) c.centrado=false;
      if(c.pass?.retreat && s<=c.pass.start+.00001) { c.pass=null; }
      if(c.pass && s>=c.pass.end) c.pass=null;
    }
    c.wait=c.speed<.15 && !c.dwell?c.wait+dt:0;
    c.vx=c.speed*c.dx; c.vz=c.speed*c.dz;
  }
  // Al tomar el relevo se reconstruye el carril, no los identificadores ni los ocupantes.
  function resume(c) {
    // El relevo parte de la pose visible para no saltar al final de la
    // interpolación. Si se perdió una actualización entera, resincronizar.
    const p=c.target && dist(c,c.target)>2.25?c.target:c;
    let best=Infinity, edge, s;
    for(const e of edges) {
      if(c.type===9 && !e.ring) continue;
      const x=p.x-e.a.x, z=p.z-e.a.z;
      const along=Math.max(0,Math.min(e.length,x*e.dx+z*e.dz));
      // En pleno desvío la tangente apunta hacia otro carril. Dar prioridad
      // a la arista cuyo arco y separación explican la pose recibida.
      const plan=c.pass, coincide=plan && along>=plan.start-.1 && along<=plan.end+.1 &&
        plan.end<=e.length && plan.width<=2*e.offset+.1 && e.dx*c.dx+e.dz*c.dz>.5 &&
        Math.abs(e.offset+x*e.dz-z*e.dx-lateral(plan,along))<.5;
      const score=(coincide?-40:0)+(x-along*e.dx+e.offset*e.dz)**2+(z-along*e.dz-e.offset*e.dx)**2+
        32*(1-e.dx*c.dx-e.dz*c.dz);
      if(score<best) { best=score; edge=e; s=along; }
    }
    if(!edge) return false;
    Object.assign(c,{x:p.x,z:p.z,dx:p.dx,dz:p.dz,target:null,edge,s,prev:edge,next:route(edge,c.type===9),
      speed:Math.hypot(c.vx,c.vz)});
    // La red no transmite el siguiente giro. Si el ramal sorteado no
    // tiene salida, conservar la continuidad de la calle en el relevo.
    if(c.next && !c.next.b.out.some(o=>o.b!==c.next.a)) {
      const recta=edge.b.out.find(o=>o.road===edge.road && o.b!==edge.a && o.b.out.some(n=>n.b!==o.a));
      if(recta) c.next=recta;
    }
    if(c.type===9 && track && c.stopPos!=null) {
      const sign=track.project(c.x,c.z).dx*edge.dx+track.project(c.x,c.z).dz*edge.dz>=0?1:-1;
      c.stop=track.served[sign].find(o=>Math.abs(o.pos-c.stopPos)<.02);
      if(!c.dwell) c.cleared=c.stop;
    }
    // El plan recibido solo vale si cabe en esta calzada y explica la posición actual.
    const lado=edge.offset+(p.x-edge.a.x)*edge.dz-(p.z-edge.a.z)*edge.dx;
    const cabe=v=>v>-.1 && v<=edge.offset*2+.1;
    if(c.pass && cabe(c.pass.initial) && cabe(c.pass.width) && Math.abs(lateral(c.pass,s)-lado)<.5 &&
      c.pass.end<=edge.length && c.pass.start<=s+.1 && c.pass.end>=s-.1) {
      const target=c.pass.obstacle;
      c.pass.obstacle=[player,...ctx.peers.values(),ctx.drive?.parked,...cars].find(o=>
        o && o!==c && stationary(o) && dist(o,target)<.25) ?? target;
      const movil=cars.find(o=>o!==c && o.type===6 && dist(o.target??o,target)<.25);
      if(movil) { c.pass.obstacle=movil; c.pass.movil=true; }
      if(c.pass.retreat && c.vx*edge.dx+c.vz*edge.dz<0) c.speed=-c.speed;
      c.centrado=true;
      return true;
    }
    c.pass=null;
    // La posición transmitida conserva la fase lateral incluso con siete columnas.
    const side=edge.offset+(p.x-edge.a.x)*edge.dz-(p.z-edge.a.z)*edge.dx;
    if(!edge.offset && Math.abs(side)<=edge.road.width/2-c.r) c.lado=-side;
    if(c.type<6 && side<0) c.lado=Math.min(-side,edge.road.width/2-edge.offset-c.r);
    if(side>.01) c.centrado=true;
    if(side>.01 && side<=edge.offset*2+.1 && edge.offset>=1.25) {
      const o=[player,...ctx.peers.values(),ctx.drive?.parked,...cars].find(o=>o && o!==c && stationary(o) && dist(o,c)<10**2);
      if(o) {
        c.pass=maneuver(edge,s,c.r,c.end,o,side);
        if((o.x-p.x)*edge.dx+(o.z-p.z)*edge.dz<=0) {
          c.pass.width=side;
          c.pass.back=Math.max(s,c.pass.back);
        }
      } else c.pass={start:s,initial:side,width:side,at:s,back:s,end:s+7};
    }
    return true;
  }
  function update(dt,walkers) {
    hora+=dt;
    if(ctx.input?.horn && !pulsado && player.mode==='voertuig' && !player.busy) {
      pitar(player,'jugador','corto');
      const vecino=cars.find(o=>dist(player,o)<18**2 && o.driver.gap>1 && !o.pass);
      if(vecino) vecino.cortesia=1.6;
    }
    pulsado=ctx.input?.horn;
    boarding.walk(dt);
    if(host!==simular()) {
      host=simular();
      if(host) {
        for(let i=cars.length-1;i>=0;i--) if(!resume(cars[i])) remove(i);
        origin=null;
      }
      else for(let i=cars.length-1;i>=0;i--) if(cars[i].edge) remove(i);
    }
    if(host) {
      populate(dt);
      for(const c of cars) if(!c.reserved) {
        if(barrio) move(c,dt,barrio.vecinos(c,walkers,0),barrio.vecinos(c,cars,1));
        else move(c,dt,walkers,cars);
      }
    } else for(const c of cars) if(c.target) {
      const t=Math.min(1,dt/c.remaining);
      const giro=Math.atan2(c.target.dx*c.dz-c.target.dz*c.dx,c.target.dx*c.dx+c.target.dz*c.dz)*t;
      const angulo=Math.atan2(c.dx,c.dz)+giro;
      c.dx=Math.sin(angulo); c.dz=Math.cos(angulo);
      c.x+=(c.target.x-c.x)*t; c.z+=(c.target.z-c.z)*t; c.remaining-=dt;
      if(t===1) c.target=null;
    }
  }
  // Centimeters, inclusief snelheidsvector. Geen afhankelijkheid van lokale graaf-ID's.
  function snapshot() {
    if(local) return [];
    const cm=x=>Math.round(x*100);
    // El bus con pasajeros viaja siempre, aunque el anfitrión esté lejos.
    return cars.filter(c=>riders(c) || dist(c,player)<=400**2).sort((a,b)=>riders(b)-riders(a)).map(c=>{
      const row=[c.id,c.type,...[c.x,c.z,c.vx,c.vz,Math.atan2(c.dx,c.dz)].map(cm),c.type<6?pack(c):0];
      const p=c.pass;
      if(p || c.dwell || c.stop) row.push(1,...[c.dwell||0,c.waited||0,c.stop?.pos??-1].map(cm),
        p?.retreat?2:p?1:0,...[p?.start,p?.initial,p?.width,p?.at,p?.back,p?.end,p?.merge,
          p?.obstacle?.x,p?.obstacle?.z].map(v=>cm(v??0)));
      return row;
    });
  }
  function apply(rows) {
    if(simular() || !Array.isArray(rows)) return;
    // La elección puede cambiar dos veces entre fotogramas de una pestaña suspendida.
    host=false;
    const seen=new Set();
    for(const row of rows.slice(0,40)) {
      if(!Array.isArray(row)||(![7,8,22].includes(row.length) || row.length===22 && row[8]!==1)||!row.every(Number.isSafeInteger)) continue;
      const [id,type,x,z,vx,vz,yaw,bits=1]=row;
      if(!kinds[type] || Math.abs(x)>2e6 || Math.abs(z)>2e6 || Math.hypot(vx,vz)>3000) continue;
      serial=Math.max(serial,id);
      if(boarding.done.has(id)) continue;
      seen.add(id);
      let c=cars.find(o=>o.id===id);
      const target={x:x/100,z:z/100,dx:Math.sin(yaw/100),dz:Math.cos(yaw/100)};
      if(c && (c.edge || c.type!==type)) { remove(cars.indexOf(c)); c=null; }
      if(!c) { c=vehicle(id,type); Object.assign(c,target); add(c); }
      const [dwell,waited,pos,phase,start,initial,width,at,back,end,merge,ox,oz]=row.slice(9).map(v=>v/100);
      c.dwell=type>=7?Math.min(DWELL,dwell||0):0;
      c.waited=waited||0; c.stopPos=pos;
      c.pass=phase?{start,initial,width,at,back,end,merge,retreat:row[12]===2,
        obstacle:{x:ox,z:oz,mode:'voertuig'}}:null;
      if(type<6) Object.assign(c,{helmet:!!(bits&1),passengers:Math.min(2,(bits>>1)&3),
        armHelmet:!!(bits&8),groceries:!!(bits&16),fall:Math.min(25,bits>>>5)/10});
      Object.assign(c,{vx:vx/100,vz:vz/100,target,remaining:.1});
    }
    for(let i=cars.length-1;i>=0;i--) if(!cars[i].reserved && !seen.has(cars[i].id)) remove(i);
  }
  return {...boarding,cars,update,snapshot,apply,line:track,next: c=>stopAhead(track,c)};
}