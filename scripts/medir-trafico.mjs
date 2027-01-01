import { readFileSync } from 'node:fs';
import { pairs, makeHeight, inside } from '../src/world.js';
import { makeContext } from '../src/context.js';
import { create } from '../src/modules/life.js';

const data = f => readFileSync(new URL('../data/san-andres/' + f, import.meta.url));
const osm = JSON.parse(data('osm.json'));
const land = osm.land.map(pairs);
const world = {
  roads: osm.wegen.map(r => ({ kind:r.k, width:r.w, name:r.n, line:pairs(r.p), oneway:r.o, bridge:r.b })),
  crossings:JSON.parse(data('cruces.json')).puntos,
  land, height:makeHeight(new Int16Array(data('hoogte.bin'))), onLand:(x,z)=>land.some(r=>inside(x,z,r)),
  places:osm.plekken, areas:osm.vlakken.map(a=>({kind:a.k, ring:pairs(a.p)})),
};
function overlapBox(a,b) {
  const x=a.x-b.x,z=a.z-b.z;
  if(x*x+z*z>64) return false;
  const cos=Math.abs(a.dx*b.dx+a.dz*b.dz), sin=Math.abs(a.dx*b.dz-a.dz*b.dx);
  for(const [u,v] of [[a,b],[b,a]]) {
    if(Math.abs(u.dx*x+u.dz*z)>=u.end+u.r+cos*(v.end+v.r)+sin*v.r) return false;
    if(Math.abs(u.dz*x-u.dx*z)>=u.r+sin*(v.end+v.r)+cos*v.r) return false;
  }
  return true;
}


// Un episodio por contacto continuo. Separación neta en el mismo tramo y sentido.
const coste=process.argv.includes('--coste');
function medir(seed,quality='hoog',n=36000) {
  const ctx=makeContext(world,{quality}), life=create(ctx,seed), tiempos=[], v=[], h=[], l=[];
  // Vista fija a pie de calle, no la cámara por defecto a kilómetros del tráfico.
  const {x,y,z}=ctx.player;
  ctx.camera.position.set(x+4,y+3,z+7); ctx.camera.lookAt(x,y,z);
  const registro=new Map(), episodios=[], causas={};
  let red=0, retirados=0, retiradosParados=0, deriva=0, inmovil=0;
  function causa(c,coches) {
    const e=c.edge;
    if(c.pass && c.s>=c.pass.back) return 'regreso';
    const cerca=o=>{
      const x=o.x-c.x,z=o.z-c.z,d=x*e.dx+z*e.dz;
      return d>0 && d<c.end+c.r+(o.r??1)+(o.end??1)+4 && Math.abs(x*e.dz-z*e.dx)<c.r+(o.r??1)+.6;
    };
    const delante=coches.find(o=>o!==c && cerca(o) && o.wait>1);
    if(delante && e.dx*delante.dx+e.dz*delante.dz>.4) return 'fila';
    if(e.b.degree===1 || c.next?.b===e.a || c.prev?.a===e.b && c.s<12) return 'callejón';
    if(delante) return 'frente';
    for(const o of ctx.dynamic.values()) if(o.kind==='mens' && cerca(o)) return 'peatón';
    if(cerca(ctx.player)) return 'jugador';
    if(Math.abs(c.lado)>.8 || e.dx*c.dx+e.dz*c.dz<.85 || e.length-c.s<6) return 'curva';
    return 'otros';
  }
  let anteriores=new Set(), roces=0, paradas=0, espera=0, pitos=0;
  const pasos={}, grupos={}, cruces={};
  let minimo=Infinity,maximo=0;
  const intentos=new WeakMap(), peatones={intentos:0,duracionMax:0,esperaMax:0};
  const grupo=k=>grupos[k]??={v:[],h:[],paradas:0};
  ctx.bus.on('traffic:horn',()=>pitos++);
  for(let i=0;i<n;i++) {
    const t=performance.now(); life.update(.05); tiempos.push(performance.now()-t);
    const coches=[...ctx.dynamic.values()].filter(c=>c.edge), ahora=new Set();
    if(coste) {
      if(i<500 || coches.length!==(quality==='laag'?15:40)) tiempos.pop();
      continue;
    }
    for(const [c,f] of registro) if(!ctx.dynamic.has('life:v'+c.id)) {
      retirados++; if(f.n>=200) retiradosParados++;
      registro.delete(c);
    }
    for(const c of coches) {
      let f=registro.get(c);
      if(!f) registro.set(c,f={n:0,x:c.x,z:c.z});
      const a=c.x-f.x,b=c.z-f.z,d=Math.hypot(a,b);
      if(d>.000001) deriva=Math.max(deriva,Math.atan2(Math.abs(a*c.dz-b*c.dx),Math.abs(a*c.dx+b*c.dz))*180/Math.PI);
      if(!c.speed) inmovil=Math.max(inmovil,d);
      f.x=c.x; f.z=c.z;
      f.n=d<.0075?f.n+1:0;
      red=Math.max(red,f.n/20);
      if(f.n===200) {
        const motivo=causa(c,coches);
        causas[motivo]=(causas[motivo]||0)+1;
        f.ficha={id:c.id,t:i/20-10,x:c.x,z:c.z,motivo}; episodios.push(f.ficha);
      }
      if(f.n>=200) f.ficha.segundos=f.n/20;
    }
    for(const a of ctx.dynamic.values()) {
      const t=a.travesia;
      if(!t) continue;
      if(!intentos.has(t)) { intentos.set(t,i); peatones.intentos++; }
      peatones.duracionMax=Math.max(peatones.duracionMax,(i-intentos.get(t)+1)/20);
      peatones.esperaMax=Math.max(peatones.esperaMax,Math.round(t.espera*20)/20);
    }
    minimo=Math.min(minimo,coches.length); maximo=Math.max(maximo,coches.length);
    for(const c of coches) {
      const e=c.edge, lado=e.offset+(c.x-e.a.x)*e.dz-(c.z-e.a.z)*e.dx;
      if(Math.abs(c.speed)<.15 && Math.abs(c.anterior)>=.15) {
        paradas++; grupo(c.kind).paradas++;
        if(c.driver) grupo(c.driver.name).paradas++;
      }
      c.anterior=c.speed;
      if(e.b.degree>2 && e.length-c.s<14) {
        espera=Math.max(espera,c.wait);
        const key=e.b.x+','+e.b.z;
        cruces[key]=Math.max(cruces[key]||0,Math.round(c.wait*100)/100);
      }
      let gap=Infinity;
      for(const o of coches) {
        if(c.id<o.id && overlapBox(c,o)) {
          const k=c.id+':'+o.id; ahora.add(k); if(!anteriores.has(k)) roces++;
        }
        if(o.edge!==e || o.s<=c.s) continue;
        const ancho=Math.abs((o.x-c.x)*e.dz-(o.z-c.z)*e.dx);
        if(ancho<c.r+o.r) gap=Math.min(gap,o.s-c.s-c.end-c.r-o.end-o.r);
        if(ancho>=c.r+o.r && o.s-c.s<1) (c.pares??=new Set()).add(o);
      }
      if(c.pares) for(const o of c.pares) {
        if(o.edge!==e || !coches.includes(o)) c.pares.delete(o);
        else if(c.s-o.s>c.end+c.r+o.end+o.r) { pasos[c.kind]=(pasos[c.kind]||0)+1; c.pares.delete(o); }
      }
      if(i%10===0) {
        v.push(c.speed); l.push(lado);
        if(c.speed>1 && gap>=0 && gap<15) h.push(gap/c.speed);
        for(const k of [c.kind,c.driver?.name].filter(Boolean)) {
          const g=grupo(k); g.v.push(c.speed);
          if(c.speed>1 && gap>=0 && gap<15) g.h.push(gap/c.speed);
        }
      }
    }
    anteriores=ahora;
  }
  const pct=a=>{a.sort((x,y)=>x-y);return [.1,.5,.9].map(p=>+a[Math.floor(a.length*p)]?.toFixed(3));};
  if(coste) {
    console.log(JSON.stringify({seed,quality,muestras:tiempos.length,ms:pct(tiempos)}));
    return;
  }
  for(const g of Object.values(grupos)) { g.v=pct(g.v); g.h=pct(g.h); }
  console.log(JSON.stringify({seed,quality,minimo,maximo,ms:pct(tiempos),v:pct(v),h:pct(h),l:pct(l),paradas,pasos,pitos:pitos*1200/n,roces,espera,red,retirados,retiradosParados,deriva,inmovil,causas,episodios,peatones,grupos,cruces}));
}
if(process.env.SEMILLA) medir(Number(process.env.SEMILLA));
else if(coste) {
  for(const quality of ['laag','hoog']) medir(715,quality,6500);
} else {
  for(const seed of [715,136,120]) medir(seed);
  medir(715,'laag');
}