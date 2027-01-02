import { altura, distancia2, redLocal } from './red.js';
import { muro, ocupa } from '../../drive/cuerpo.js';

const corte=e=>Math.min(8,e.length*.47);
const proyectar=(e,q)=>(q.x-e.a.x)*e.dx+(q.z-e.a.z)*e.dz;
function eje(e,s) {
  const w=e.road.width<4.6?0:e.offset;
  return {x:e.a.x+s*e.dx-w*e.dz,z:e.a.z+s*e.dz+w*e.dx};
}
function margen(e,x,z) {
  const s=Math.max(0,Math.min(e.length,(x-e.a.x)*e.dx+(z-e.a.z)*e.dz));
  return e.road.width/2-Math.hypot(x-e.a.x-s*e.dx,z-e.a.z-s*e.dz);
}
// Unir los extremos recortados con tangentes de entrada y salida. La tabla
// acumulada se recorre en metros, no en el parámetro de la curva.
export function tramo(ctx,c,e,o,desde,hasta) {
  if(hasta<desde) return;
  const a=eje(e,desde), b=eje(e,hasta), puntos=[];
  let d=0;
  function agregar(x,z,dx,dz,radio=Infinity) {
    const lado=o && margen(o,x,z)>margen(e,x,z)?o:e;
    const s=proyectar(lado,{x,z});
    const y=Number.isFinite(lado.y0)?altura(lado,s):ctx.world.height(x,z);
    const q={x,y,z,dx,dz,s,edge:lado,r:c.r,end:c.end};
    if(!Number.isFinite(y) || !ctx.world.listo(x,z) || margen(lado,x,z)<c.r ||
        radio<c.radio || muro(q,ctx.drive.space.wall,.08)) return false;
    // En el empalme también deben caber los voladizos de ambos ejes.
    if(o && radio<1000) for(const u of [c.end+c.r,-c.end-c.r]) for(const v of [c.r,-c.r]) {
      const X=x+u*dx-v*dz,Z=z+u*dz+v*dx;
      if(Math.max(margen(e,X,Z),margen(o,X,Z))<0) return false;
    }
    const anterior=puntos.at(-1);
    if(anterior) {
      const l=Math.sqrt(distancia2(anterior,q));
      if(l<.0001) return true;
      d+=l;
      if(lado.road.cotas && Math.abs(y-anterior.y)>l*.42+.05) return false;
    }
    q.d=d; q.limite=Math.min(c.cruise,Math.sqrt(3.8*radio));
    puntos.push(q); return true;
  }
  const n=Math.max(1,Math.ceil((hasta-desde)/.9));
  for(let i=0;i<=n;i++) if(!agregar(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,e.dx,e.dz)) return;
  if(!o) return puntos;
  const recta=puntos.length, base=d;
  for(const factor of [.39,.335,.48]) {
    puntos.length=recta; d=base;
    const f=eje(o,Math.min(e.length-hasta,corte(o))), l=Math.sqrt(distancia2(b,f)), h=l*factor;
    const h1=Math.min(h,(e.length-hasta)*.76),h2=Math.min(h,corte(o)*.76);
    const ux=e.dx*h1,uz=e.dz*h1,vx=o.dx*h2,vz=o.dz*h2;
    const wx=f.x-b.x-ux-vx,wz=f.z-b.z-uz-vz;
    const pasos=Math.max(8,Math.ceil(l/.45));
    for(let i=1;i<=pasos;i++) {
      const t=i/pasos,u=1-t;
      const x=u*u*ux+2*t*u*wx+t*t*vx,z=u*u*uz+2*t*u*wz+t*t*vz;
      const m=Math.hypot(x,z);
      const cruz=x*(u*(wz-uz)+t*(vz-wz))-z*(u*(wx-ux)+t*(vx-wx));
      if(m<.001 || !agregar(b.x+3*t*u*ux+t*t*(3-2*t)*(f.x-b.x)-3*t*t*u*vx,
        b.z+3*t*u*uz+t*t*(3-2*t)*(f.z-b.z)-3*t*t*u*vz,x/m,z/m,1.5*m**3/Math.abs(cruz))) break;
      if(i===pasos) return puntos;
    }
  }
}

export function ejes(ruta,d,c) {
  const q=pose(ruta,d), a=pose(ruta,d-c.end), b=pose(ruta,d+c.end);
  const l=Math.hypot(b.x-a.x,b.z-a.z)||1;
  q.dx=(b.x-a.x)/l; q.dz=(b.z-a.z)/l; q.r=c.r; q.end=c.end;
  q.pitch=-Math.atan2(b.y-a.y,l); q.volante=Math.atan2(a.dz*b.dx-a.dx*b.dz,a.dx*b.dx+a.dz*b.dz);
  return q;
}

// Reservar el desvío completo, incluso si el obstáculo ocupa varios arcos.
export function rodear(ctx,c,ruta,p=ctx.player,desde) {
  if(p===ctx.player && (ctx.sinJugador || Math.abs(p.speed)>.4)) return ruta;
  const toca=q=>distancia2(q,p)<81 && Math.abs(q.y-p.y)<2.8 && ocupa({...q,r:q.r+.22},p);
  const i=ruta.findIndex(toca);
  if(i<0) return ruta;
  const j=ruta.findLastIndex(toca), entrada=ruta[i].d-1,salida=ruta[j].d+1;
  if(desde!=null && entrada-desde<12) return;
  for(let w=.5;w<=4.5;w+=.25) for(const lado of [-1,1]) {
    const desvio=[];
    for(const a of ruta) {
      const t=Math.max(0,1-Math.max(0,entrada-a.d,a.d-salida)/12);
      const h=lado*w*t*t*(3-2*t),x=a.x-h*a.dz,z=a.z+h*a.dx;
      if(margen(a.edge,x,z)<c.r) break;
      const q={...a,x,z};
      if(t) {
        const giro=lado*w*6*t*(1-t)*Math.sign(entrada-a.d)/12;
        const l=Math.hypot(1,giro);
        q.dx=(a.dx-giro*a.dz)/l; q.dz=(a.dz+giro*a.dx)/l;
        if(toca(q) || !ctx.world.listo(x,z) || muro(q,ctx.drive.space.wall,.08)) break;
        if(!Number.isFinite(a.edge.y0)) q.y=ctx.world.height(x,z);
        q.limite=Math.min(5,q.limite);
      }
      const b=desvio.at(-1);
      if(b) q.d=b.d+Math.sqrt(distancia2(q,b));
      desvio.push(q);
    }
    if(desvio.length===ruta.length && desvio.every(q=>{
      if(distancia2(q,p)>400) return true;
      const caja=ejes(desvio,q.d,c);
      return !muro(caja,ctx.drive.space.wall,.08) && (Math.abs(q.y-p.y)>=2.8 || !ocupa(caja,p));
    })) return desvio;
  }
}

// Semicírculo tangente a ambos carriles, solo donde exista el arco de vuelta.
export function retorno(ctx,c,e,s,abrir=false) {
  const radio=e.offset, o=e.b.out.find(q=>q.b===e.a && q.road===e.road);
  // En una vía de eje compartido la moto se abre antes de girar y vuelve
  // al eje al salir. La pendiente lateral es cero en ambos empalmes.
  const largo=e.road.width<4.6?4.5:0;
  if(!o || (largo && !abrir) || radio<c.radio || s+largo+radio+c.r+c.end>e.length) return;
  const puntos=[], n=Math.ceil(Math.PI*radio/.3);
  function agregar(avance,lado,u,v,edge) {
    const x=e.a.x+avance*e.dx-lado*e.dz,z=e.a.z+avance*e.dz+lado*e.dx;
    const dx=u*e.dx-v*e.dz,dz=u*e.dz+v*e.dx;
    const y=Number.isFinite(e.y0)?altura(e,avance):ctx.world.height(x,z);
    const p=puntos.at(-1), d=p?p.d+Math.hypot(x-p.x,z-p.z):0;
    const q={x,y,z,edge,s:proyectar(edge,{x,z}),dx,dz,d,r:c.r,end:c.end,limite:Math.sqrt(3*radio)};
    if(!Number.isFinite(y) || !ctx.world.listo(x,z) || muro(q,ctx.drive.space.wall,.08)) return false;
    for(const h of [c.end+c.r,-c.end-c.r]) for(const w of [c.r,-c.r]) {
      if(margen(e,x+dx*h-dz*w,z+dz*h+dx*w)<0) return false;
    }
    puntos.push(q);
    return true;
  }
  function enlace(i,signo) {
    const t=i/18, pendiente=6*radio*t*(1-t)/largo, norma=Math.hypot(1,pendiente);
    return agregar(s+largo*t,signo*radio*t*t*(3-2*t),signo/norma,pendiente/norma,signo>0?e:o);
  }
  if(largo) for(let i=0;i<18;i++) if(!enlace(i,1)) return;
  for(let i=0;i<=n;i++) {
    const t=i*Math.PI/n, u=Math.cos(t), v=Math.sin(t);
    if(!agregar(s+largo+v*radio,u*radio,u,-v,i*2<n?e:o)) return;
    if(!largo) puntos[i].d=t*radio;
  }
  if(largo) for(let i=17;i>=0;i--) if(!enlace(i,-1)) return;
  return puntos;
}

export function* itinerario(ctx,c,inicial,s,volver=false) {
  const p=ctx.player, vistos=new Set(), ruta=[];
  let presupuesto=90;
  function* avanzar(e,inicio) {
    if(--presupuesto<0 || vistos.has(e) || inicio>e.length-Math.min(6,corte(e))) return false;
    vistos.add(e);
    const salidas=e.b.out.filter(o=>o.b!==e.a && !vistos.has(o));
    salidas.sort((a,b)=>(b.dx-a.dx)*e.dx+(b.dz-a.dz)*e.dz);
    const base=ruta.length, d=ruta.at(-1)?.d??0;
    function unir(o,fin) {
      const parte=tramo(ctx,c,e,o,inicio,fin);
      if(!parte) return false;
      for(let i=base?1:0;i<parte.length;i++) {
        parte[i].d+=d; ruta.push(parte[i]);
      }
      return true;
    }
    const exterior=distancia2(e.b,p)>245**2 && distancia2(e.b,p)>distancia2(e.a,p);
    if(!exterior) for(const o of salidas) {
      const recorte=Math.min(6,corte(e),corte(o));
      yield;
      if(unir(o,e.length-recorte) && (yield* avanzar(o,recorte))) return true;
      ruta.length=base;
    }
    if(unir(null,e.length-c.end-c.r) && ruta.at(-1).d>32 && distancia2(ruta.at(-1),p)>100**2 &&
      !ctx.drive.auto?.necesita?.(ruta.at(-1))) return true;
    ruta.length=base;
    if(volver && !exterior) {
      const punto=e.length-e.offset-c.end-c.r-.5;
      const giro=punto>inicio && retorno(ctx,c,e,punto);
      if(giro && unir(null,punto)) {
        const inicioGiro=ruta.at(-1).d;
        for(const q of giro.slice(1)) { q.d+=inicioGiro; ruta.push(q); }
        if(yield* avanzar(giro.at(-1).edge,e.length-punto)) return true;
      }
      ruta.length=base;
    }
    return false;
  }
  if(!(yield* avanzar(inicial,s))) return;
  for(let i=ruta.length-2;i>=0;i--) {
    const a=ruta[i],b=ruta[i+1],l=b.d-a.d;
    a.limite=Math.min(a.limite,Math.sqrt(b.limite**2+7*l),c.cruise/(1+Math.abs(b.y-a.y)/l));
  }
  return rodear(ctx,c,ruta);
}

// A* sobre arcos, no sobre vértices: un giro puede ser viable desde una
// entrada pero no desde otra. El grafo vive mientras no cambien las vías.
export function planificador(ctx) {
  const red=redLocal(), bloques=new Map([[0,{datos:{roads:ctx.world.roads}}]]);
  while(!red.actualizar(bloques,1024)) { /* antes de arrancar */ }
  // Memorizar longitudes, no miles de poses. El último enlace se verifica
  // otra vez al materializar la ruta para no retener terreno descargado.
  let longitudes=new WeakMap(), casas, vehiculo;
  return (p,meta,c,alternativa)=>{
    let mejor=Infinity, cercana;
    if(casas!==ctx.world.buildings || vehiculo!==p.vehicle) {
      casas=ctx.world.buildings; vehiculo=p.vehicle; longitudes=new WeakMap();
    }
    const abiertos=new Map(), coste=new Map();
    function ofrecer(e,inicio,g,previo) {
      if((coste.get(e)??Infinity)<=g) return;
      coste.set(e,g);
      abiertos.set(e,{e,inicio,g,previo,f:g+Math.sqrt(distancia2(eje(e,inicio),meta))});
    }
    for(const e of red.vias) {
      const inicio=Math.max(0,Math.min(e.length,proyectar(e,p)));
      const d=Math.sqrt(distancia2(eje(e,inicio),p));
      if(d<Math.min(5,e.road.width/2+1)) ofrecer(e,inicio,d);
    }
    // Poder volver a arrancar desde la parada, sin invertir el sentido ni
    // contar como salida un arco que no admite la curva del vehículo.
    function salida(e,s) {
      if(e.length-s>=8 && tramo(ctx,c,e,null,s,s+8)) return true;
      for(const o of e.b.out) {
        if(o.b===e.a) continue;
        const h=Math.min(corte(e),corte(o),e.length-s);
        if(h>0 && o.length>=8-h && tramo(ctx,c,e,o,s,e.length-h) &&
            tramo(ctx,c,o,null,h,Math.max(h,8-h))) return true;
      }
      return false;
    }
    function armar(actual,final) {
      const partes=[final], ruta=[];
      for(let a=actual;a.previo;a=a.previo) {
        const b=a.previo, parte=tramo(ctx,c,b.e,a.e,b.inicio,b.e.length-a.inicio);
        if(!parte) return;
        partes.push(parte);
      }
      for(const parte of partes.reverse()) {
        const base=ruta.at(-1)?.d??0;
        for(const q of parte) if(!ruta.length || q.d>0) { q.d+=base; ruta.push(q); }
      }
      if(ruta.length>1) return ruta;
    }
    while(abiertos.size) {
      let actual;
      for(const a of abiertos.values()) if(!actual || a.f<actual.f) actual=a;
      const {e,inicio,g}=actual;
      abiertos.delete(e);
      const fin=Math.max(inicio,Math.min(e.length,proyectar(e,meta)));
      const error=distancia2(eje(e,fin),meta);
      if(error<5.5**2 || alternativa && error<mejor) {
        // Antes del cruce puede quedar espacio de giro aunque en el propio
        // vértice ya no lo haya. Mantener la tolerancia de llegada original.
        for(let s=fin;s>=inicio && s>=fin-5;s--) {
          const resto=distancia2(eje(e,s),meta);
          if(resto>=5.5**2 && (!alternativa || resto>=mejor)) break;
          if(!salida(e,s)) continue;
          const final=tramo(ctx,c,e,null,inicio,s);
          if(!final || !actual.previo && final.length<2) continue;
          if(resto<5.5**2) return armar(actual,final);
          if(alternativa(final.at(-1))) { mejor=resto; cercana={actual,final}; }
          break;
        }
      }
      for(const o of e.b.out) {
        if(o.b===e.a) continue;
        let h=Math.min(corte(e),corte(o));
        if(g+e.length-inicio-h>=(coste.get(o)??Infinity)) continue;
        let salidas=longitudes.get(e);
        if(!salidas) longitudes.set(e,salidas=[]);
        let enlace=salidas.find(q=>q.o===o && q.inicio===inicio);
        if(!enlace) {
          let l=tramo(ctx,c,e,o,inicio,e.length-h)?.at(-1).d;
          if(!l && h>6) { h=6; l=tramo(ctx,c,e,o,inicio,e.length-h)?.at(-1).d; }
          enlace={o,inicio,l,h};
          if(actual.previo) salidas.push(enlace);
        }
        if(enlace.l) ofrecer(o,enlace.h,g+enlace.l,actual);
      }
    }
    if(cercana) return armar(cercana.actual,cercana.final);
  };
}

export function pose(ruta,d) {
  let i=0,j=ruta.length-1;
  while(j-i>1) {
    const k=(i+j)>>1;
    if(ruta[k].d>d) j=k; else i=k;
  }
  const a=ruta[i],b=ruta[j],t=Math.min(1,Math.max(0,(d-a.d)/(b.d-a.d)));
  const x=a.x+t*(b.x-a.x),z=a.z+t*(b.z-a.z),y=a.y+t*(b.y-a.y);
  const edge=a.edge===b.edge || margen(a.edge,x,z)>margen(b.edge,x,z)?a.edge:b.edge;
  return {x,y,z,edge,s:proyectar(edge,{x,z}),dx:a.dx,dz:a.dz,limite:a.limite};
}