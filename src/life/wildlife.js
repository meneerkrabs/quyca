import { perchas, carrera } from '../models/animals/habitat.js';
import { cruzar } from './cruces.js';
import { inside } from '../world.js';

const distance=(a,b)=>Math.sqrt((a.x-b.x)**2+(a.z-b.z)**2);
const ground=['hond','kat','kip','leguaan','iguanaNegra'];
const birds=['fregatvogel','pelikaan'];
const swimmers=['rog','rifvis','rifvis','rifvis'];
export function wildlife(ctx,rand,visible) {
  const {world,player,clock,weather,dynamic}=ctx, low=ctx.quality==='laag';
  const actors=[], shoulders=[], beaches=[], shore=world.land.flat();
  const shops=world.places.filter(p=>/shop=|restaurant|cafe|hotel/.test(p.kind));
  const quiet=()=>ctx.quiet??[];
  for(const road of world.roads) {
    if(!['trunk','tertiary','residential','pedestrian','footway'].includes(road.kind)) continue;
    for(let j=1;j<road.line.length;j++) {
      const [x,z]=road.line[j-1], [u,v]=road.line[j], length=Math.hypot(u-x,v-z);
      if(length<3) continue;
      const dx=(u-x)/length,dz=(v-z)/length;
      for(let d=2;d<length;d+=9) for(const side of [1,-1]) {
        const w=side*(road.width/2+.75);
        shoulders.push({x:x+dx*d-dz*w,z:z+dz*d+dx*w,dx,dz,road,w});
      }
    }
  }
  for(const {x,z,dx,dz,road} of ctx.cruces??[]) for(const lado of [-1,1]) {
    const w=lado*(road.width/2+.75);
    shoulders.push({x:x-dz*w,z:z+dx*w,dx,dz,road,w,paso:true});
  }
  for(const {kind,ring} of world.areas) if(kind==='natural=beach') {
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    const xmax=Math.max(...xs),zmax=Math.max(...zs);
    for(let x=Math.min(...xs);x<xmax;x+=5) for(let z=Math.min(...zs);z<zmax;z+=5) {
      if(inside(x,z,ring)) beaches.push({x,z,dx:1,dz:0,beach:true});
    }
  }
  let serial=0, lizard=0, anchor, sites, ocean, cooldown=0, lastNight=-1, nextCheck=0;
  function seaFrom(p) {
    let d=Infinity,x,z;
    for(const [a,b] of shore) {
      const s=(p.x-a)**2+(p.z-b)**2;
      if(s<d) { d=s; x=a; z=b; }
    }
    d=Math.sqrt(d)||1;
    return {x,z,dx:(x-p.x)/d,dz:(z-p.z)/d,d};
  }
  function spawn(kind,p,dx,dz,r) {
    // No consumir el azar compartido con el tráfico para las lagartijas.
    const small=kind==='lobito' || kind==='anolis';
    const id=small ? 'life:l'+ ++lizard : 'life:a'+ ++serial;
    const a={id,kind,small,x:p.x,z:p.z,dx,dz,r,vx:0,vz:0,home:p,age:0,phase:small ? Math.abs(p.x+p.z)%6.28 : rand()*6.28,
      variant:small ? 2 : serial%4,air:birds.includes(kind),water:swimmers.includes(kind),jump:0};
    actors.push(a); dynamic.set(id,a); return a;
  }
  function drop(i) { dynamic.delete(actors[i].id); actors.splice(i,1); }
  function startCrabs() {
    const sites=shoulders.filter(p=>p.road.width>=5 && distance(p,player)<120);
    sites.sort((a,b)=>distance(a,player)-distance(b,player));
    const p=sites[0];
    if(!p) return 0;
    const sea=seaFrom(p), sign=p.dx*sea.dz-p.dz*sea.dx>0?1:-1;
    const dx=-sign*p.dz,dz=sign*p.dx;
    const existing=actors.filter(a=>a.kind==='krab').length;
    const n=(low?42:86)-existing;
    for(let i=0;i<n;i++) {
      const along=(rand()-.5)*21, back=p.road.width/2+1+rand()*7+sign*p.w;
      const x=p.x+p.dx*along-dx*back,z=p.z+p.dz*along-dz*back;
      const a=spawn('krab',{x,z},dx,dz,.18);
      a.pace=.36+rand()*.45; a.sea=sea; a.cross=back+p.road.width/2;
    }
    cooldown=65; return n;
  }
  function populate() {
    const reset=!anchor || distance(anchor,player)>300;
    if(!anchor || distance(anchor,player)>42) {
      anchor={...player}; ocean=seaFrom(player);
      sites=shoulders.filter(p=>distance(p,player)<105);
      const local=shops.filter(p=>distance(p,player)<110);
      sites.push(...sites.filter(p=>local.some(o=>distance(p,o)<15)));
      const sand=beaches.filter(p=>distance(p,player)<85);
      sites.push(...sand,...sand);
      sites.sort((a,b)=>distance(a,player)-distance(b,player));
      // Zonas de reserva (ctx.quiet: {x,z,r}): locales con pista de baile; nadie aparece ni pasea dentro.
      sites=sites.filter(p=>!quiet().some(q=>distance(p,q)<q.r));
      for(const p of perchas(ctx)) if(!actors.some(a=>a.perch && distance(a,p)<2))
        spawn('anolis',p,p.dx,p.dz,.04).perch=1.15;
      let n=0;
      for(const p of sites) {
        if(!p.beach && !['footway','pedestrian'].includes(p.road.kind)) continue;
        if(distance(player,p)<3 || distance(player,p)>36 || actors.some(a=>a.home===p || distance(a,p)<2)) continue;
        if(ctx.drive?.space.shore(p.x,p.z) || ctx.drive?.space.wall(p.x,p.z,.08)) continue;
        spawn('lobito',p,p.dx,p.dz,.075);
        if(++n===2) break;
      }
    }
    const day=clock.hours>=6 && clock.hours<21;
    const busy=sites.some(p=>p.beach) || shops.some(p=>distance(p,player)<120) || player.z < -4200;
    const count=Math.round((low?24:58)*(busy?1:.25)*(day?1:.27)*(1-.68*weather.rain));
    let people=0,animals=0,air=0,water=0;
    for(let i=actors.length-1;i>=0;i--) {
      const a=actors[i];
      if(a.small) { if(distance(player,a)>55) drop(i); continue; }
      if((distance(player,a)>200 && (reset||!visible(a))) || (a.kind==='mens' && people>=count && !visible(a)) || quiet().some(q=>distance(a.home??a,q)<q.r)) { drop(i); continue; }
      if(a.kind==='mens') people++; else if(a.air) air++; else if(a.water) water++; else if(a.kind!=='krab') animals++;
    }
    for(let i=0;sites.length && i<120 && (people<count || animals<(low?8:18));i++) {
      const p=sites[Math.floor(rand()**1.65*sites.length)];
      if(distance(player,p)<3 || (!reset && visible(p)) || actors.some(a=>!a.small && distance(a,p)<2)) continue;
      const human=people<count && (animals>=(low?8:18)||rand()<.72);
      const a=spawn(human?'mens':ground[animals%ground.length],p,p.dx,p.dz,human?.34:.26);
      if(human) people++; else animals++;
      a.sit=human && rand()<(p.beach?.48:.12);
      a.pace=a.sit?0:human?.7+rand()*.7:.25+rand()*.45;
    }
    for(;air<(low?5:12);air++) spawn(birds[air%2],{x:player.x+rand()*140-70,z:player.z+rand()*140-70},0,1,.45);
    if(ocean.d<115) for(let i=0;i<40 && water<(low?10:26);i++) {
      const p={x:ocean.x+rand()*60-30,z:ocean.z+rand()*60-30};
      if(world.onLand(p.x,p.z) || (!reset && visible(p))) continue;
      spawn(swimmers[water++%4],p,1,0,.22);
    }
  }
  function update(dt,cars) {
    cooldown-=dt; nextCheck-=dt;
    if(nextCheck<=0 || !anchor || distance(anchor,player)>150) {
      populate(); nextCheck=.6;
      const month=clock.month??(1+Math.floor(((clock.day-1)%365)*12/365));
      if(month>=4 && month<=7 && clock.hours>=17.5 && clock.hours<20 && weather.rain>.2 &&
        cooldown<=0 && clock.day!==lastNight && ocean.d<220 && startCrabs()) lastNight=clock.day;
    }
    for(let i=actors.length-1;i>=0;i--) {
      const a=actors[i], h=a.home, t=(a.age+=dt)+a.phase;
      if(a.perch) continue;
      let speed=a.pace;
      if(a.kind==='mens' && !a.sit && h.w && h.road.width>=4 && (a.travesia ||
          (h.paso || a.phase>4.2) && a.age>(a.proximo??(6+a.phase*2)) && distance(a,h)<1)) {
        a.proximo=a.age+25; a.jump=0;
        cruzar(a,cars,dt,player); continue;
      }
      if(a.air || a.water) {
        const angle=t*(a.air?.23:.55);
        a.dx=Math.cos(angle); a.dz=Math.sin(angle); speed=a.air?6:.7;
        if(a.water && Math.floor(a.age*2)!==Math.floor((a.age-dt)*2) && world.onLand(a.x+a.dx,a.z+a.dz)) {
          a.phase+=Math.PI/.55; a.dx*=-1; a.dz*=-1;
        }
      } else {
        let threat=player, range=distance(a,player), chase;
        for(const c of cars) {
          const d=(c.x-a.x)**2+(c.z-a.z)**2;
          if(d<range*range && d<25) { range=Math.sqrt(d); threat=c; }
          if(a.kind==='hond' && c.kind==='scooter' && d<144 && c.speed>2 && Math.sin(t*.6)>0) chase=c;
        }
        if(a.kind==='lobito') {
          speed=carrera(a,dt,t,range,threat,ctx.drive?.space);
          a.vx=a.dx*speed; a.vz=a.dz*speed; a.x+=dt*a.vx; a.z+=dt*a.vz; continue;
        }
        a.jump=Math.max(0,a.jump-dt);
        if(range<2.8 && !a.jump) {
          // Al esquivar un carro se levanta y puede volver al andén.
          if(a.sit) { a.sit=false; a.pace=1.2; }
          a.jump=.55; a.escape=[(a.x-threat.x)/(range||1),(a.z-threat.z)/(range||1)]; }
        if(a.jump) {
          a.vx=a.escape[0]*4; a.vz=a.escape[1]*4; a.x+=dt*a.vx; a.z+=dt*a.vz; continue;
        }
        if(a.kind==='krab') {
          if(a.age>100) { drop(i); continue; }
          if(distance(h,a)>a.cross) {
            const d=distance(a,a.sea)||1; a.dx=(a.sea.x-a.x)/d; a.dz=(a.sea.z-a.z)/d;
            if(d<1) { drop(i); continue; }
          }
        } else if(chase && distance(h,a)<15) {
          const d=distance(chase,a)||1; a.dx=(chase.x-a.x)/d; a.dz=(chase.z-a.z)/d; speed=4.5;
        } else {
          const u=3*Math.sin(t*.35), x=h.x+h.dx*u-a.x,z=h.z+h.dz*u-a.z,d=Math.hypot(x,z);
          a.wave=a.kind==='mens' && range<11 && Math.sin(t*1.8)>.1;
          if(d>.05 && !a.sit && !a.wave) { a.dx=x/d; a.dz=z/d; speed=Math.min(speed,d*3); }
          else speed=0;
        }
      }
      a.vx=a.dx*speed; a.vz=a.dz*speed; a.x+=a.vx*dt; a.z+=a.vz*dt;
    }
  }
  return {actors,update,startCrabs};
}