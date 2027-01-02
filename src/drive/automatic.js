import { planificador, pose, rodear } from '../continente/vida/carriles.js';
import { network, distance } from '../game/map.js';
import { reconsider, clear, lateral, maneuver, patience, sameObstacle, stationary } from '../life/pass.js';
import { clamp, profiles, DT } from './physics.js';

// Seguimiento por distancia de arco. Conserva las rectas completas para comprobar la visibilidad.
function lanes(path) {
  const edges=[];
  let s=0;
  for(let i=1;i<path.length;i++) {
    const a=path[i-1], b=path[i], road=a.road, length=distance(a,b);
    const dx=(b.x-a.x)/length, dz=(b.z-a.z)/length;
    const prev=edges.at(-1);
    if(prev && !a.crossing && road===prev.road && prev.dx*dx+prev.dz*dz>.9999999) {
      prev.length+=length; prev.b=b;
    } else {
      a.degree=a.crossing?3:2;
      const offset=road.oneway && road.oneway!=='no'?0:road.width/4;
      edges.push({a,b,road,s,dx,dz,offset,length});
    }
    s+=length;
  }
  return edges;
}
export function automatic(ctx,source) {
  const {player:p,input,t,bus}=ctx;
  let braking=false,hold=false,turn,plan,edges,index,remaining,blocked,pass,waiting,delay,retry;
  const allowed=()=>p.mode==='voertuig' && !p.busy && !p.passenger && !p.fall &&
    p.vehicle!=='taxi' && profiles[p.vehicle]?.wheelbase>0 && source()!=='guest' &&
    source()!=='taxi' && (source()!=='loan'||ctx.loanValid?.());
  const notify=text=>bus.emit('notify',{kind:'info',text});
  bus.on('police:signal',()=>{
    if(edges) { park(); braking=true; }
  });
  function stop(message) {
    braking=false;
    hold=false;
    edges=pass=waiting=carril=orilla=null;
    if(message) notify(message);
  }
  let destination,endpoint,calles,carril,metros;
  const spanOf=o=>o.end??(o.kind==='mens' || o.mode==='voet'?0:1);
  function free(q) {
    const {radius,span}=profiles[p.vehicle];
    const near=o=>o && o!==p && !o.small && !o.air && !o.water &&
      distance(q,o)<radius+span+(o.r??1)+spanOf(o)+.5;
    return ctx.drive.space.dry(q) && !near(ctx.drive.parked) &&
      ![...ctx.dynamic.values(),...ctx.peers.values()].some(near);
  }
  function arrival() {
    return distance(p,destination)>6 || ctx.drive.space.shore(destination.x,destination.z)>0
      ? t('Met dit voertuig kun je niet dichterbij','No puedes acercarte más con este vehículo')
      : t('Aangekomen','Llegaste');
  }
  function chooseStop(last) {
    const length=last.full;
    for(let d=1;d<=12 && (d===1 || d<length);d++) {
      const q={x:last.b.x-d*last.dx-last.offset*last.dz,z:last.b.z-d*last.dz+last.offset*last.dx,
        vehicle:p.vehicle,yaw:Math.atan2(-last.dx,-last.dz)};
      if(free(q)) { endpoint=q; last.length=length-d+1; break; }
    }
  }
  // El rechazo no es una llegada. Usar solo una recta pavimentada que
  // admita toda la maniobra. Probar marcha atrás si la nariz está cerrada.
  let orilla, ultimoBorde;
  function arrimar(motivo) {
    stop();
    const {space}=ctx.drive, {radius:r,wheelbase}=profiles[p.vehicle];
    const via=space.at?.(p.x,p.z);
    const sinEspacio=()=>{
      hold=true;
      notify(motivo+t('. Geen veilige uitwijkplek','. Sin espacio seguro para orillarse'));
      return false;
    };
    if(ultimoBorde && distance(p,ultimoBorde)<.5) { hold=true; notify(motivo); return false; }
    ultimoBorde={x:p.x,z:p.z};
    if(!via?.line || !space.contact || !/^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|service|track)$/.test(via.kind)) return sinEspacio();
    for(let i=1;i<via.line.length;i++) {
      const [x,z]=via.line[i-1], [X,Z]=via.line[i], l=Math.hypot(X-x,Z-z);
      if(!l) continue;
      const signo=Math.sign((x-X)*Math.sin(p.yaw)+(z-Z)*Math.cos(p.yaw));
      const u=signo*(X-x)/l,v=signo*(Z-z)/l;
      if(-u*Math.sin(p.yaw)-v*Math.cos(p.yaw)<.94) continue;
      const inicio=((p.x-x)*u+(p.z-z)*v)*signo;
      const lado=(p.z-z)*u-(p.x-x)*v, ancho=via.width/2-r-.12;
      if(inicio<0 || inicio>l || Math.abs(lado)>via.width/2-r || ancho<.3) continue;
      const ajuste=(lado<-.3?-ancho:ancho)-lado;
      if(Math.abs(ajuste)<.15) { hold=true; notify(motivo); return false; }
      const largo=Math.max(4,Math.sqrt(7*wheelbase*Math.abs(ajuste)));
      for(const marcha of [1,-1]) {
        const pasos=Math.ceil(largo/.12), puntos=[];
        for(let j=1;j<=pasos;j++) {
          const t=j/pasos, avance=marcha*largo*t,h=ajuste*t*t*(3-2*t);
          if(inicio+avance*signo<0 || inicio+avance*signo>l) break;
          const giro=marcha*6*ajuste*t*(1-t)/largo;
          const q={x:p.x+avance*u-h*v,z:p.z+avance*v+h*u,yaw:Math.atan2(-u+giro*v,-v-giro*u),vehicle:p.vehicle};
          if(!ctx.world.listo(q.x,q.z) || !space.dry(q) || space.contact(q,q.x,q.z)) break;
          puntos.push(q);
        }
        if(puntos.length!==pasos) continue;
        orilla={puntos,marcha,motivo,i:0};
        notify(motivo+t('. Naar de kant','. Orillándose'));
        return false;
      }
    }
    return sinEspacio();
  }
  function orillarse() {
    const {puntos,marcha,motivo,i}=orilla, q=puntos[i];
    if(!q || distance(p,q)>.35 || !ctx.world.listo(q.x,q.z) || ctx.drive.space.contact(q,q.x,q.z)) {
      p.speed=0; park(); ultimoBorde={x:p.x,z:p.z};
      notify(motivo+(q?t('. Uitwijkplek geblokkeerd','. Maniobra bloqueada'):t('. Aan de kant','. Al borde de la vía')));
      return {dx:0,dz:0};
    }
    const paso=Math.min(distance(p,q),1.6*DT), k=paso/(distance(p,q)||1);
    if(k===1 || !paso) orilla.i++;
    p.speed=marcha*paso/DT; p.yaw=q.yaw;
    return {dx:(q.x-p.x)*k,dz:(q.z-p.z)*k};
  }
  function start(goal,alternativa=false) {
    if(!allowed() || ctx.police?.stopping) return false;
    braking=false;
    if(ctx.world.blocks) {
      stop();
      if(!plan || calles!==ctx.world.roads) { calles=ctx.world.roads; plan=planificador(ctx); }
      const {radius:r,span:end,wheelbase}=profiles[p.vehicle];
      destination=goal && {...goal};
      if(goal && distance(p,goal)<5 && free(p)) { park(); notify(arrival()); return true; }
      const ruta=goal && plan(p,goal,{r,end,radio:wheelbase*1.15,cruise:10},alternativa?q=>free({...q,vehicle:p.vehicle,yaw:Math.atan2(-q.dx,-q.dz)}):null);
      if(!ruta) return arrimar(t('Geen route','Sin ruta'));
      const {x,z,dx,dz}=ruta.at(-1);
      endpoint={x,z,yaw:Math.atan2(-dx,-dz),vehicle:p.vehicle};
      if(!free(endpoint)) return arrimar(t('Geen vrije stopplek','Sin espacio para parar'));
      ultimoBorde=null;
      edges=carril=ruta; metros=blocked=revision=cruce=0; retroceso=null; reintento=-1;
      if(distance(endpoint,goal)>5.5) notify(t('Geen route tot het doel. Naar het dichtstbijzijnde bereikbare punt','Sin ruta hasta la meta. Al punto accesible más cercano'));
      else notify(t('Automatisch rijden','Conducción automática')+(goal.name?' · '+goal.name:''));
      return true;
    }
    if (!plan || calles!==ctx.world.roads) {
      calles=ctx.world.roads;
      plan=network(calles);
    }
    const path=goal?plan(p,goal,true):[];
    destination=goal && {...goal};
    if(path.length && distance(p,goal)<=5 && Math.abs(p.speed)<.1 && ctx.drive.space.at(p.x,p.z) && free(p)) {
      park(); notify(arrival()); return true;
    }
    if(path.length===1 && distance(path[0],goal)<=100 && distance(p,path[0])<16 && ctx.drive.space.at(p.x,p.z)) {
      const safe=free(p);
      park(); notify(safe?arrival():t('Geen vrije stopplek','Sin espacio para parar')); return safe;
    }
    if(path.length<2 || distance(path[0],p)>16 || distance(path.at(-1),goal)>100) {
      stop(t('Geen route','Sin ruta')); return false;
    }
    hold=false;
    edges=lanes(path);
    const last=edges.at(-1);
    endpoint=null;
    last.full=last.length;
    chooseStop(last);
    if(!endpoint) { stop(t('Geen vrije stopplek','Sin espacio para parar')); return false; }
    const e=edges[0];
    const side=(p.z-e.a.z)*e.dx-(p.x-e.a.x)*e.dz;
    turn=-Math.sin(p.yaw)*e.dx-Math.cos(p.yaw)*e.dz<-.75 ? {sign:side>0?1:-1,reverse:false}:null;
    index=blocked=delay=retry=0;
    pass=waiting=null;
    remaining=Infinity;
    notify(t('Automatisch rijden','Conducción automática')+(goal.name?' · '+goal.name:''));
    return true;
  }
  function cancel() {
    if((edges || orilla || hold) && (!allowed() || input.throttle || input.brake || input.handbrake || input.steer || input.reset || input.enter)) stop();
  }
  // Avanzar solo lo recorrido: un contacto físico no autoriza saltar al
  // siguiente punto de la tabla. Conservar el resolvedor de golpes de control.
  let revision=0, cruce=0, ceder=false, retroceso, reintento;
  function pasoPeatonal() {
    // Parar antes del margen que necesita el peatón para terminar de cruzar.
    for(const a of ctx.dynamic.values()) {
      if(Math.abs(a.y-p.y)>2.8 || distance(a,p)>10) continue;
      if(!a.travesia && (!a.edge || a.turno || a.speed<.3)) continue;
      const x=a.x-p.x,z=a.z-p.z, u=-Math.sin(p.yaw),v=-Math.cos(p.yaw);
      const frente=x*u+z*v;
      if(a.travesia) {
        if(frente>0 && frente<5 && Math.abs(x*v-z*u)<1.65 && a.travesia.avance) return true;
      } else if(frente>0 && frente<7 && Math.abs(x*v-z*u)<a.r+1.75 &&
        Math.abs(a.dx*u+a.dz*v)<.85) return true;
    }
    return false;
  }
  function apartar() {
    const {radius:r,span:end}=profiles[p.vehicle];
    for(const o of ctx.dynamic.values()) {
      if(!(o.wait>.5 || o.kind==='mens' && !o.travesia) || distance(o,p)>43) continue;
      let i=0;
      while(i<carril.length && carril[i].d<metros-2) i++;
      let j=i;
      while(j<carril.length && carril[j].d<metros+70) j++;
      const tramo=carril.slice(i,j);
      const nuevo=rodear(ctx,{r,end},tramo,o,metros);
      if(!nuevo || nuevo===tramo || distance(nuevo.at(-1),tramo.at(-1))>.001) continue;
      const extra=nuevo.at(-1).d-tramo.at(-1).d;
      for(let k=j;k<carril.length;k++) carril[k].d+=extra;
      carril.splice(i,j-i,...nuevo);
      break;
    }
  }
  function sacarCapo() {
    if(metros>0 || Math.abs(p.speed)>.1 || blocked>3) return;
    const {radius,span}=profiles[p.vehicle], u=Math.sin(p.yaw),v=Math.cos(p.yaw);
    const x=p.x+u*DT,z=p.z+v*DT;
    if(!ctx.drive.space.wall?.(p.x-u*(span+.12),p.z-v*(span+.12),radius) ||
        ctx.drive.space.wall?.(x+u*span,z+v*span,radius) || ctx.drive.space.contact?.(p,x,z)) return;
    return {dx:x-p.x,dz:z-p.z};
  }
  function seguir() {
    if(orilla) return orillarse();
    if(!carril) return;
    const salida=sacarCapo();
    if(salida) { blocked+=DT; return salida; }
    if(retroceso!=null) {
      const d=Math.max(retroceso,metros-1.8*DT), atras=pose(carril,d);
      if(distance(p,atras)>.05 || ctx.drive.space.contact(p,atras.x,atras.z)) {
        retroceso=null; p.speed=0; return {dx:0,dz:0};
      }
      metros=d; p.speed=-1.8;
      if(d===retroceso) { retroceso=null; revision=d; blocked=0; p.speed=0; }
      return {dx:atras.x-p.x,dz:atras.z-p.z};
    }
    if(metros>=revision) { apartar(); revision=metros+4; }
    const fin=carril.at(-1).d;
    if(distance(p,endpoint)<.3 || blocked>17) {
      p.speed=0;
      if(blocked>17) arrimar(t('Route geblokkeerd','Ruta bloqueada'));
      else { stop(arrival()); hold=true; }
      return {dx:0,dz:0};
    }
    if((cruce-=DT)<=0) { cruce=.075; ceder=pasoPeatonal(); }
    if(ceder && blocked<6) { blocked+=DT; p.speed=0; return {dx:0,dz:0}; }
    const q=pose(carril,metros), cerca=distance(q,p);
    const limite=Math.min(q.limite,Math.sqrt(7*Math.max(.1,fin-metros)));
    p.speed=Math.min(limite,Math.max(0,p.speed)+3*DT);
    const paso=p.speed*DT;
    const meta=cerca>.001?q:pose(carril,metros+paso);
    const escala=Math.min(1,paso/(distance(p,meta)||1));
    const dx=(meta.x-p.x)*escala,dz=(meta.z-p.z)*escala;
    const giro=Math.atan2(-dx,-dz)-p.yaw;
    const diferencia=Math.atan2(Math.sin(giro),Math.cos(giro));
    p.steer=clamp(-diferencia*4,-.55,.55);
    p.yaw+=clamp(diferencia,-DT*1.8,DT*1.8);
    const contacto=ctx.drive.space.contact(p,p.x+dx,p.z+dz);
    if(contacto) {
      // Dejar libre la boca antes de volver a negociar. Un solo intento
      // por obstáculo y tramo, siempre sobre los metros ya recorridos.
      if(blocked>2 && metros>reintento && metros>3 && ctx.dynamic.has(contacto.id)) {
        retroceso=Math.max(0,metros-17); reintento=metros+4;
      }
      blocked+=DT; p.speed=0; return {dx:0,dz:0};
    }
    if(cerca<=.001) metros=Math.min(fin,metros+paso);
    blocked=0;
    return {dx,dz};
  }
  function controls() {
    if(braking && Math.abs(p.speed)>.55) return p.speed>0?{brake:.55}:{throttle:.55};
    braking=false;
    if(!edges) return hold?{handbrake:true}:input;
    if(carril) {
      if(sacarCapo()) return {brake:1,steer:0};
      const error=pose(carril,metros).limite-p.speed;
      return {throttle:clamp(error,0,1),brake:clamp(-error,0,1)};
    }
    const {radius:r,span:end,wheelbase}=profiles[p.vehicle];
    let e=edges[index];
    const along=o=>(p.x-o.a.x)*o.dx+(p.z-o.a.z)*o.dz;
    while(index+1<edges.length && (along(e)>=e.length ||
      (e.length-along(e)<3 && along(edges[index+1])>0))) e=edges[++index];
    const s=along(e), last=edges.at(-1);
    if(last.length<last.full && !last.checked && last.s+last.full-e.s-s<20) {
      last.checked=true;
      chooseStop(last);
    }
    const left=last.s+last.length-e.s-s;
    if(left<remaining-.8) { remaining=left; blocked=0; }
    else blocked+=DT;
    if((left<1.4 || blocked>17) && Math.abs(p.speed)<.01) {
      // Esperar a que termine de pasar la fila antes de dar por libre el destino.
      if(left<1.4 && blocked<3 && !free(p)) return {handbrake:true};
      stop(blocked>17 || !free(p)?t('Route geblokkeerd','Ruta bloqueada'):arrival());
      hold=true;
      return {handbrake:true};
    }
    let speed=blocked>17?0:Math.min(10,Math.sqrt(Math.max(0,7*(left-1))));
    const look=clamp(3.1+p.speed*.42,3,7);
    let aim=e;
    for(let j=index+1;j<edges.length;j++) {
      const next=edges[j], d=next.s-e.s-s;
      if(d>24) break;
      const prev=edges[j-1], bend=1-prev.dx*next.dx-prev.dz*next.dz;
      if(next.a.crossing || bend>.006) speed=Math.min(speed,Math.sqrt(Math.max(0,d-3)*6+
        Math.min(next.a.crossing?25:100,6/Math.max(.05,bend))));
      if(d<look) aim=next;
    }
    const dx=-Math.sin(p.yaw), dz=-Math.cos(p.yaw);
    // Giro en tres tiempos: frenar antes de invertir y orientar las ruedas en parado.
    if(turn && blocked<=17) {
      const heading=dx*e.dx+dz*e.dz;
      if(turn.origen ? distance(p,turn.origen)>1.8 : heading>=(turn.reverse ? .35 : -.45)) {
        if(Math.abs(p.speed)>.01) return {handbrake:true,steer:turn.reverse?turn.sign:-turn.sign};
        if(turn.reverse) turn=null;
        else turn.reverse=true;
      }
      if(turn) {
        const dir=turn.reverse?-1:1,steer=dir*turn.sign;
        const near=o=>{
          if(!o || o.air || o.small || o.water) return false;
          // En la maniobra lenta importa el barrido del extremo que avanza,
          // no un círculo que incluya a quien charla en el andén de atrás.
          if(o.kind==='mens' && o.accion) {
            const x=o.x-p.x,z=o.z-p.z;
            const frente=(x*dx+z*dz)*dir, lado=Math.abs(x*dz-z*dx);
            return frente>=-end && frente<end+r+o.r+.65 && lado<r+o.r+.17;
          }
          return distance(o,p)<r+end+1.6+(o.r??1)+spanOf(o)+Math.min(3,Math.hypot(o.vx||0,o.vz||0));
        };
        if(steer*p.steer<.57 || p.speed*dir<-.01 || near(ctx.drive?.parked) ||
          [...ctx.dynamic.values(),...ctx.peers.values()].some(near)) return {handbrake:true,steer};
        const pedal=clamp(1.6-p.speed*dir,0,1);
        return {steer,[dir>0?'throttle':'brake']:pedal};
      }
    }
    let obstacle,nearest=Infinity;
    if(pass && (e!==pass.edge || s>=pass.end)) pass=null;
    let resguardo=0;
    function avoid(o) {
      if(!o || o.air || o.small || o.water || o===p || (pass && sameObstacle(pass.obstacle,o) && stationary(o))) return;
      const x=o.x-p.x,z=o.z-p.z, gap=x*dx+z*dz;
      if(gap<0 || gap>30) return;
      const side=x*dz-z*dx, vx=o.vx||0,vz=o.vz||0;
      const drift=(vx*dz-vz*dx)*clamp(gap/(p.speed+1),0,1.4);
      const width=o.r??1.1;
      // Al pasar junto a un vehículo de frente aún girado, contar el
      // extremo trasero que sobresale hacia nuestra mitad de la calle.
      if(e.offset && !pass && o.edge && gap<8 && aim===e && Math.abs(o.speed)<1 && side>0 && o.dx*e.dx+o.dz*e.dz<-.7) {
        const saliente=(o.dx*e.dz-o.dz*e.dx)*(width+o.end);
        const espacio=e.offset+(o.x-e.a.x)*e.dz-(o.z-e.a.z)*e.dx;
        if(saliente>.4 && espacio>width+r) resguardo=Math.max(resguardo,Math.min(width+r+saliente+.35-espacio,e.offset-r-.16));
      }
      if(side*(side+drift)>0 && Math.min(Math.abs(side),Math.abs(side+drift))>r+width+.22) return;
      // Dos filas paralelas pueden arrancar sin esperar una a la otra.
      // Contar el saliente de la carrocería y conservar el freno en diagonal.
      if(ctx.world.blocks && o.edge && Math.abs(p.speed)<1.5 && aim===e && gap<8 && side*(side+drift)>0 &&
          Math.min(Math.abs(side),Math.abs(side+drift))>r+width+.05+Math.abs(dx*o.dz-dz*o.dx)*(width+o.end)) {
        speed=Math.min(speed,1.4); return;
      }
      if(o.kind==='mens' && o.accion && o.accion!=='cruzar' && Math.abs(side)>r+width+.06) {
        if(gap<5) speed=Math.min(speed,1.45);
        return;
      }
      const stopped=stationary(o), margin=width+r+end+spanOf(o)+(stopped?6:1);
      const flow=Math.max(0,vx*dx+vz*dz);
      speed=Math.min(speed,Math.max(0,Math.min(flow+(gap-margin)*.85,Math.sqrt(flow*flow+Math.max(0,7*(gap-margin))))));
      if(stopped && gap<nearest) { obstacle=o; nearest=gap; }
    }
    for(const o of ctx.dynamic.values()) if (!ctx.world.blocks || !(Math.abs(o.y-p.y)>2.8)) avoid(o);
    for(const o of ctx.peers.values()) avoid(o);
    avoid(ctx.drive?.parked);
    if(!sameObstacle(waiting,obstacle)) { waiting=obstacle; delay=0; }
    if(!pass && obstacle && p.speed<1 && (delay+=DT)>patience(p.vehicle) && (retry-=DT)<=0) {
      retry=.4;
      const candidate=maneuver(e,s,r,end,obstacle);
      if(clear(ctx,e,s,r,end,candidate,p)) pass={...candidate,edge:e};
    }
    if(pass) {
      speed=Math.min(speed,4);
      const {rear}=reconsider(ctx,e,s,r,end,pass,p);
      if(pass.retreat) {
        if(s<=pass.start-.7) { pass=null; waiting=null; return {handbrake:true}; }
        if(!rear || p.speed>.01) return {handbrake:true};
        aim=e;
      }
    }
    // En un giro agudo la entrada del carril siguiente queda incluso detrás
    // del eje delantero. Mirar más allá evita girar primero al lado equivocado.
    const tight=aim!==e && e.dx*aim.dx+e.dz*aim.dz<-.2;
    const u=Math.max(tight?wheelbase*2: -Infinity,e.s+s+(pass?.retreat?-3.2:look)-aim.s);
    const offset=aim.offset+resguardo-(pass?lateral(pass,u):0);
    const x=aim.a.x+u*aim.dx-offset*aim.dz-p.x,z=aim.a.z+u*aim.dz+offset*aim.dx-p.z;
    const angle=Math.atan2(z*dx-x*dz,x*dx+z*dz);
    const limit=Math.min(.58,Math.atan(10*(1-.32*ctx.weather.wet)*wheelbase/(1+p.speed**2)));
    const steer=clamp(Math.atan(2*wheelbase*Math.sin(pass?.retreat?angle:clamp(angle,-1.57,1.57))/Math.hypot(x,z))/limit,-1,1);
    // Tras ceder en una curva cerrada, el capó puede quedar contra una
    // fachada. Recuperar espacio con el mismo control de reversa del giro.
    if(ctx.world.blocks && !pass && blocked>1 && blocked<12 && Math.abs(p.speed)<.01 &&
        Math.abs(steer)>.8 && ctx.drive.space.wall?.(p.x+(end+.12)*dx,p.z+(end+.12)*dz,r)) {
      turn={reverse:true,sign:Math.sign(steer),origen:{x:p.x,z:p.z}};
      return {handbrake:true,steer:-turn.sign};
    }
    if(pass?.retreat) return {steer,brake:clamp(1.65+p.speed,0,1)};
    if(Math.abs(angle)>.55) speed=Math.min(speed,3);
    const error=speed-p.speed;
    return {steer,throttle:clamp(error*1.6,0,1),brake:clamp(-error,0,1),handbrake:speed<.08};
  }
  // No situar una parada de la flota sobre la salida del automático.
  function previsto(d) {
    if(carril && metros+d<=carril.at(-1).d) return pose(carril,metros+d);
  }
  function necesita(q) {
    if(!carril) return false;
    // La flota no puede retirarse en el radio protegido del viajero, ni
    // siquiera si su última muestra queda en otra calle o en otro nivel.
    if(distance(q,endpoint)<88) return true;
    for(let i=0;i<carril.length;i+=2) {
      const a=carril[i];
      if(a.d<metros) continue;
      if((a.x-q.x)**2+(a.z-q.z)**2<88**2) return true;
    }
    return false;
  }
  function park() { stop(); hold=true; }
  return {start,stop,park,cancel,controls,seguir,necesita,previsto,allowed,get destination(){return edges && destination;},get endpoint(){return edges && endpoint;},get active(){return !!(edges || orilla);}};
}