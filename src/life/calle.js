// Estimaciones de juego. La misma función decide para todas las calles.
export function suspension() {
  let previous,amp=0,t=0;
  return (p,h,dt,sound)=>{
    if(p.vehicle==='voet') {previous=null; amp=0; return 0;}
    if(h && h!==previous && Math.abs(p.speed)>.6) {
      const light=['motor','scooter','fiets','bici'].includes(p.vehicle);
      amp=h.depth*(light?.15:.085)*Math.min(1,Math.abs(p.speed)/6);
      p.speed*=1-amp*1.6;
      t=0; sound(amp);
    }
    previous=h;
    t+=dt;
    return t<.36?amp*Math.sin(t*35)*(1-t/.36)**2:0;
  };
}
export function bags(site,{day,hours}) {
  return hours>=18 || (hours<9 && site.collected!==day);
}
export function exhaust(id,load,acceleration) {
  return id%8===7 && acceleration>.45 ? load*Math.min(1,acceleration/2) : 0;
}
export function drift(p,{wind,windDir},dt) {
  const a=windDir*Math.PI/180;
  p.age+=dt;
  p.x-=Math.sin(a)*wind*dt*.36;
  p.z+=Math.cos(a)*wind*dt*.36;
}
export function yielding(id,side,r) {
  return Math.abs(side)<r+(id%4===0?1.9:.55);
}
export function dodge(gap,r,halfLane) {
  const margin=Math.max(0,halfLane-r-.26);
  return Math.min(1.25,margin)*Math.max(0,1-Math.abs(gap)/8)**2;
}
export const near=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<r*r;
export const reserved=(ctx,p,r=0)=>ctx.quiet?.some(q=>near(q,p,q.r+r)) || ctx.reserved?.some(q=>near(q,p,q.r+r));

// Tramos rectos de North End. Se excluyen cruces, puentes y las zonas de actividades.
export function blocks(ctx,edges) {
  const sites=[],homes=[],space=ctx.drive?.space;
  if(!space?.wall) return {sites,homes};
  for(const e of edges) {
    const {a,b,dx,dz,road,length}=e;
    if(length<32 || road.bridge || road.width<5 || a.z>-4150 || a.z< -5000 || a.x<1200 || a.x>2600) continue;
    if(e.offset && (a.x>b.x || (a.x===b.x && a.z>b.z))) continue;
    const seed=Math.abs(Math.round(a.x*71+b.z*53));
    const at=(s,w)=>({x:a.x+dx*s-dz*w,z:a.z+dz*s+dx*w,dx,dz});
    const h=at(length/2,e.offset),w=road.width/2;
    if(reserved(ctx,h,10) || !ctx.world.onLand(h.x,h.z)) continue;
    const type=seed%3;
    const pile=at(length-6,w+.45);
    const site={...h,type,depth:[1,.62,.48][type],estimated:true,seed,w,
      pile:!space.wall(pile.x,pile.z,.45)&&!reserved(ctx,pile,2)?pile:null};
    sites.push(site);
    e.damage=site;
    // Primer encuentro con la fachada a cada lado de la vía.
    for(const side of [-1,1]) for(let d=w+.5;d<18;d+=.6) {
      const p=at(length/2,side*d),wall=space.wall(p.x,p.z,.32);
      if(!wall) continue;
      if(!reserved(ctx,p,3) && ctx.world.buildings?.[wall.id] && !homes.some(o=>o.id===wall.id))
        homes.push({...p,id:wall.id,seed:Math.abs(wall.id*37),dx:side*dz,dz:-side*dx});
      break;
    }
  }
  return {sites,homes};
}
