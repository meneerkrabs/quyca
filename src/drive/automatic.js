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
    edges=pass=waiting=null;
    if(message) notify(message);
  }
  let destination,endpoint;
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
  function start(goal) {
    if(!allowed() || ctx.police?.stopping) return false;
    braking=false;
    plan??=network(ctx.world.roads);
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
    if((edges || hold) && (!allowed() || input.throttle || input.brake || input.handbrake || input.steer || input.reset || input.enter)) stop();
  }
  function controls() {
    if(braking && Math.abs(p.speed)>.55) return p.speed>0?{brake:.55}:{throttle:.55};
    braking=false;
    if(!edges) return hold?{handbrake:true}:input;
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
      if(o.kind==='mens' && o.accion && o.accion!=='cruzar' && Math.abs(side)>r+width+.06) {
        if(gap<5) speed=Math.min(speed,1.45);
        return;
      }
      const stopped=stationary(o), margin=width+r+end+spanOf(o)+(stopped?6:1);
      const flow=Math.max(0,vx*dx+vz*dz);
      speed=Math.min(speed,Math.max(0,Math.min(flow+(gap-margin)*.85,Math.sqrt(flow*flow+Math.max(0,7*(gap-margin))))));
      if(stopped && gap<nearest) { obstacle=o; nearest=gap; }
    }
    for(const o of ctx.dynamic.values()) avoid(o);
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
  function park() { stop(); hold=true; }
  return {start,stop,park,cancel,controls,allowed,get destination(){return edges && destination;},get endpoint(){return edges && endpoint;},get active(){return !!edges;}};
}