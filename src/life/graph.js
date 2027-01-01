// Splits ook waar twee lijnen elkaar zonder gedeeld OSM-punt kruisen.
export function graph(roads, circuito=()=>false) {
  const nodes = new Map(), grid = new Map(), segments = [], edges = [];
  function node(x,z) {
    const key = `${Math.round(x*100)},${Math.round(z*100)}`;
    if (!nodes.has(key)) nodes.set(key,{x,z,out:[],degree:0});
    return nodes.get(key);
  }
  for (const road of roads) {
    if (!['trunk','tertiary','residential','unclassified'].includes(road.kind)) continue;
    for (let i=1;i<road.line.length;i++) {
      const a=node(...road.line[i-1]), b=node(...road.line[i]);
      if (a===b) continue;
      const dx=b.x-a.x, dz=b.z-a.z;
      const s={a,b,dx,dz,road,cuts:new Map([[0,a],[1,b]])};
      segments.push(s);
      for(let x=Math.floor(Math.min(a.x,b.x)/50);x<=Math.floor(Math.max(a.x,b.x)/50);x++) {
        for(let z=Math.floor(Math.min(a.z,b.z)/50);z<=Math.floor(Math.max(a.z,b.z)/50);z++) {
          const k=x*65536+z;
          if(!grid.has(k)) grid.set(k,[]);
          for(const o of grid.get(k)) {
            const d=dx*o.dz-dz*o.dx;
            if(!d || !!road.bridge!==!!o.road.bridge) continue;
            const u=o.a.x-a.x,v=o.a.z-a.z;
            const t=(u*o.dz-v*o.dx)/d,h=(u*dz-v*dx)/d;
            if(t<0||t>1||h<0||h>1) continue;
            const n=node(a.x+t*dx,a.z+t*dz);
            s.cuts.set(t,n); o.cuts.set(h,n);
          }
          grid.get(k).push(s);
        }
      }
    }
  }
  function lane(a,b,road) {
    const length=Math.hypot(b.x-a.x,b.z-a.z);
    const e={a,b,road,length,dx:(b.x-a.x)/length,dz:(b.z-a.z)/length,
      ring:circuito(road), offset:road.oneway && road.oneway!=='no'?0:road.width/4};
    a.out.push(e); edges.push(e);
  }
  for(const {cuts,road} of segments) {
    let a;
    for(const [,b] of [...cuts].sort(([x],[y])=>x-y)) {
      if(a && a!==b) {
        a.degree++; b.degree++;
        if(road.oneway!==-1) lane(a,b,road);
        if(!road.oneway || road.oneway==='no') lane(b,a,road);
      }
      a=b;
    }
  }
  return edges;
}

// Rechts is (-dz,dx). Meng de normaal aan beide kanten van een bocht.
export function point(e,s,prev=e,next=e) {
  const a=Math.max(0,1-s/Math.min(4,e.length/2))*.5;
  const b=Math.max(0,1-(e.length-s)/Math.min(4,e.length/2))*.5;
  const dx=e.dx*(1-a-b)+prev.dx*a+next.dx*b, dz=e.dz*(1-a-b)+prev.dz*a+next.dz*b;
  const w=e.offset-2*a*Math.max(0,e.offset-prev.offset)-2*b*Math.max(0,e.offset-next.offset);
  return {x:e.a.x+s*e.dx-w*dz,z:e.a.z+s*e.dz+w*dx,dx,dz};
}