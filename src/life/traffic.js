import { graph, point } from './graph.js';

const kinds=['scooter','motor','scooter','motor','scooter','motor','golfkar','auto','taxi','bus'];
const widths=[.4,.4,.4,.4,.4,.4,.75,.88,.88,1.06];
const ends=[.6,.65,.6,.65,.6,.65,.68,1.13,1.13,2.42];
const dist=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;

// Drie cirkels voor de carrosserie, meer voor de bus.
function touches(a,b) {
  const r=a.r+b.r+.08;
  if(dist(a,b)>(a.end+b.end+r)**2) return false;
  const n=a.kind==='bus'?2:1, m=b.kind==='bus'?2:1;
  for(let i=-n;i<=n;i++) for(let j=-m;j<=m;j++) {
    const x=a.x-b.x+i*a.dx*a.end/n-j*b.dx*b.end/m;
    const z=a.z-b.z+i*a.dz*a.end/n-j*b.dz*b.end/m;
    if(x*x+z*z<r*r) return true;
  }
  return false;
}
function vehicle(id,type) {
  return {id,type,kind:kinds[type],r:widths[type],end:ends[type],vx:0,vz:0,wait:0};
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
export function traffic(ctx,rand,visible,seed) {
  const edges=graph(ctx.world.roads), cars=[], {player,dynamic}=ctx;
  const limit=ctx.quality==='laag'?15:40;
  let serial=0, origin, pool, ring, first=true, host=ctx.net.host, retry=0;
  const add=c=>{ cars.push(c); dynamic.set('life:v'+c.id,c); };
  const remove=i=>{ dynamic.delete('life:v'+cars[i].id); cars.splice(i,1); };
  ctx.bus.on('hit',({id,speed})=>{
    const c=dynamic.get(id)??cars.find(o=>o.id===id);
    if(ctx.net.host && c?.helmet!==undefined && !c.fall && Math.abs(speed)>4) c.fall=2.5;
  });
  function route(e,bus) {
    const options=e.b.out.filter(o=>!bus||o.ring);
    const ahead=options.filter(o=>o.b!==e.a);
    if(!ahead.length) return options[0];
    if(ahead.length===1 || rand()<.3) return ahead[Math.floor(rand()*ahead.length)];
    return ahead.reduce((a,b)=>(a.dx-b.dx)*e.dx+(a.dz-b.dz)*e.dz>0?a:b);
  }
  function populate(dt) {
    if(!origin || dist(origin,player)>60**2) {
      first=!origin || dist(origin,player)>450**2;
      origin={x:player.x,z:player.z}; retry=0;
      pool=edges.filter(e=>e.length>6 && dist(e.a,player)<335**2);
      ring=pool.filter(e=>e.ring);
      pool.sort((a,b)=>dist(a.a,player)-dist(b.a,player));
    }
    for(let i=cars.length-1;i>=0;i--) {
      const c=cars[i];
      if((dist(c,player)>380**2 || c.wait>20) && (first||!visible(c))) remove(i);
    }
    retry-=dt;
    if(retry>0 || !pool.length) return;
    retry=.3;
    for(let tries=0;cars.length<limit && tries<limit*10;tries++) {
      const bus=tries<limit*3 && ring.length && !cars.some(c=>c.type===9);
      const list=bus?ring:pool;
      const edge=list[Math.floor(rand()**2*list.length)], s=rand()*edge.length;
      const next=route(edge,bus);
      if(!next) continue;
      const p=point(edge,s,edge,next);
      if(dist(p,player)<10**2 || dist(p,player)>370**2 || (!first && visible(p)) || cars.some(c=>dist(c,p)<9**2)) continue;
      const c=vehicle(++serial,bus?9:serial%9);
      if(c.type<6) dress(c,seed,ctx.helmetRate);
      Object.assign(c,p,{edge,s,next,prev:edge,speed:3,cruise:6+rand()*5}); add(c);
    }
    first=false;
  }
  function move(c,dt,walkers) {
    if(c.fall>0) {
      c.fall=Math.max(0,c.fall-dt); c.speed=c.vx=c.vz=0; return;
    }
    const e=c.edge, left=e.length-c.s;
    let speed=Math.min(c.cruise,e.road.width<6?7:12);
    function brake(o,r,end=0,crossing=false) {
      const x=o.x-c.x,z=o.z-c.z, gap=x*c.dx+z*c.dz;
      if(gap<=0 || gap>25) return;
      const side=x*c.dz-z*c.dx;
      const drift=crossing?(o.vx*c.dz-o.vz*c.dx)*Math.min(1.2,gap/(c.speed+1)):0;
      if(Math.min(Math.abs(side),Math.abs(side+drift))>r+c.r+.24 && side*(side+drift)>0) return;
      speed=Math.min(speed,Math.max(0,(gap-r-end-c.r-c.end-.9)*.85));
    }
    brake(player,1.3);
    for(const o of ctx.peers.values()) brake(o,1.3);
    for(const o of walkers) if(!o.air && !o.water) brake(o,o.r,0,true);
    for(const o of cars) {
      if(c===o || dist(c,o)>32**2) continue;
      brake(o,o.r,o.end);
      // Voorrang voor bredere weg, daarna aankomst en stabiel volgnummer.
      if(e.b.degree>2 && left<14 && e.b===o.edge.b && e!==o.edge) {
        const d=o.edge.length-o.s;
        if(d<14 && (d<4 || (left>=4 && (o.edge.road.width>e.road.width ||
          (o.edge.road.width===e.road.width && (d<left || (d===left && o.id<c.id))))))) {
          speed=Math.min(speed,Math.max(0,left-5-c.end));
        }
      }
    }
    c.speed=Math.max(c.speed-8*dt,Math.min(speed,c.speed+2.6*dt));
    let edge=e, s=c.s+c.speed*dt, prev=c.prev, next=c.next;
    while(s>=edge.length && next) {
      s-=edge.length; prev=edge; edge=next; next=route(edge,c.type===9);
    }
    if(!next) { c.speed=0; c.wait+=dt; c.vx=c.vz=0; return; }
    const p=point(edge,s,prev,next);
    const norm=Math.hypot(p.dx,p.dz)||1; p.dx/=norm; p.dz/=norm;
    const candidate=Object.assign(p,{kind:c.kind,r:c.r,end:c.end});
    const playerGap=1.1+c.r;
    const blocked=dist(candidate,player)<playerGap**2 && dist(candidate,player)<dist(c,player);
    if(blocked || cars.some(o=>o!==c && touches(candidate,o))) c.speed=0;
    else Object.assign(c,p,{edge,s,next,prev});
    c.wait=c.speed<.15?c.wait+dt:0;
    c.vx=c.speed*c.dx; c.vz=c.speed*c.dz;
  }
  function update(dt,walkers) {
    if(host!==ctx.net.host) {
      host=ctx.net.host;
      if(host) { while(cars.length) remove(0); origin=null; }
      else for(let i=cars.length-1;i>=0;i--) if(cars[i].edge) remove(i);
    }
    if(host) {
      populate(dt);
      for(const c of cars) move(c,dt,walkers);
    } else for(const c of cars) if(c.target) {
      const t=Math.min(1,dt/c.remaining);
      c.x+=(c.target.x-c.x)*t; c.z+=(c.target.z-c.z)*t; c.remaining-=dt;
      if(t===1) c.target=null;
    }
  }
  // Centimeters, inclusief snelheidsvector. Geen afhankelijkheid van lokale graaf-ID's.
  function snapshot() {
    return cars.filter(c=>dist(c,player)<=400**2).map(c=>[c.id,c.type,...[c.x,c.z,c.vx,c.vz,Math.atan2(c.dx,c.dz)].map(x=>Math.round(x*100)),c.type<6?pack(c):0]);
  }
  function apply(rows) {
    if(ctx.net.host || !Array.isArray(rows)) return;
    const seen=new Set();
    for(const row of rows.slice(0,40)) {
      if(!Array.isArray(row)||(row.length!==7 && row.length!==8)||!row.every(Number.isSafeInteger)) continue;
      const [id,type,x,z,vx,vz,yaw,bits=1]=row;
      if(!kinds[type] || Math.abs(x)>2e6 || Math.abs(z)>2e6 || Math.hypot(vx,vz)>3000) continue;
      seen.add(id);
      let c=cars.find(o=>o.id===id);
      const target={x:x/100,z:z/100};
      if(c && (c.edge || c.type!==type)) { remove(cars.indexOf(c)); c=null; }
      if(!c) { c=vehicle(id,type); Object.assign(c,target); add(c); }
      if(type<6) Object.assign(c,{helmet:!!(bits&1),passengers:Math.min(2,(bits>>1)&3),
        armHelmet:!!(bits&8),groceries:!!(bits&16),fall:Math.min(25,bits>>>5)/10});
      Object.assign(c,{vx:vx/100,vz:vz/100,dx:Math.sin(yaw/100),dz:Math.cos(yaw/100),target,remaining:.1});
    }
    for(let i=cars.length-1;i>=0;i--) if(!seen.has(cars[i].id)) remove(i);
  }
  return {cars,update,snapshot,apply};
}
