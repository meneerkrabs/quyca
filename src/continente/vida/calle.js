import { anden } from './anden.js';
import { traffic } from '../../life/traffic.js';
import { point } from '../../life/graph.js';
import { redLocal, altura, distancia2, permitido, frente } from './red.js';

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
  return {autos:Math.round(factor*((via?6:2)+18*ciudad)),gente:Math.round(factor*(1+(h>=6 && h<19?35:28)*ciudad))};
}
const tipos={motor:1,bici:1,motocarro:6,auto:7,willys:7,taxi:8,bus:9,chiva:9,camion:9};
export function calle(ctx,semilla=715) {
  const {world,player:p,dynamic}=ctx;
  let red=redLocal(), inicio=true, reloj=0, retiros=0, muestra=[], cursor;
  const azar=()=>((semilla=(Math.imul(semilla,22695477)+1)>>>0)/4294967296);
  const piso=c=>Number.isFinite(c.edge.y0)?altura(c.edge,c.s):world.height(c.x,c.z);
  const peatones=[], caminar=anden(ctx,peatones,azar);
  function limpiar() {
    for (const c of cars) dynamic.delete('life:v'+c.id);
    for (const a of peatones) dynamic.delete(a.id);
    cars.length=peatones.length=0;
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
  // No enviar otra fila a un embudo. El tablero dura una ronda de admisión,
  // no guarda referencias a vías de bloques descargados.
  function hayCupo(e,cars) {
    let n=0;
    for (const c of cars) if (c.edge.road.id===e.road.id && c.edge.dx*e.dx+c.edge.dz*e.dz>.35) {
      if (++n>=3 || c.wait>4) return false;
    }
    return true;
  }
  // Buscar una continuación transitable antes de entrar. En las trazas
  // densas varios arcos pequeños seguidos pueden ser una sola esquina.
  const cerrados=new WeakMap();
  let tiempo=0;
  function salida(e,bus) {
    let giro,mejor=-Infinity;
    for (const o of e.b.out) {
      if (o.b===e.a || bus && !o.ring || cerrados.get(o)>tiempo) continue;
      const libre=o.b.out.some(v=>v.b!==o.a && (!bus || v.ring) && !(cerrados.get(v)>tiempo));
      const valor=o.dx*e.dx+o.dz*e.dz+(o.road.id===e.road.id?.16:0)-(o.road.kind==='service'?.4:0)+(libre?3:0);
      if (valor>mejor) { mejor=valor; giro=o; }
    }
    return giro;
  }
  function corredor(e,bus) {
    const vistos=new Set();
    for (let i=0;i<64;i++) {
      if (vistos.has(e)) return false;
      vistos.add(e);
      if (cerrados.get(e)>tiempo) return false;
      if (distancia2(e.b,p)>260**2 && distancia2(e.b,p)>distancia2(e.a,p)) return true;
      const o=salida(e,bus);
      if (!o) return distancia2(e.b,p)>110**2 || !bus && e.road.width>=6.5 && e.length>20 && e.b.out.some(v=>v.b===e.a);
      e=o;
    }
    return true;
  }
  function poblar(dt,cars,crear,quitar) {
    tiempo+=dt;
    for (let i=cars.length-1;i>=0;i--) {
      const c=cars[i], d=distancia2(c,p);
      if (c.wait>5) cerrados.set(c.edge,tiempo+20);
      if (d>80**2 && (d>290**2 || c.wait>18 || !red.vias.has(c.edge) || !world.listo(c.x,c.z)) &&
          !aLaVista(ctx.camera,c)) {
        if(c.wait>18 && d<=290**2) retiros++;
        quitar(i);
      }
    }
    reloj-=dt;
    if (reloj>0 || !muestra.length) return;
    reloj=.45;
    const {autos}=demanda(ctx);
    for (let j=0;j<(inicio?autos*9:18) && cars.length<autos;j++) {
      const cerca=inicio && autos>6 && j<3 && frente(muestra,p,20+j*16);
      const e=cerca?.e??muestra[Math.floor(azar()*muestra.length)], s=cerca?.s??azar()*e.length;
      if (!red.vias.has(e) || !hayCupo(e,cars) || e.road.kind==='service' && azar()<.8) continue;
      const q=point(e,s), d=distancia2(q,p);
      if (d<11**2 || d>(inicio && j<autos*3?80:240)**2 || !permitido(p,q,world.listo,inicio) ||
          cars.some(c=>distancia2(c,q)<10**2) || ctx.drive.space.wall(q.x,q.z,1)) continue;
      const modelo=mezcla(e.road,q,azar(),ctx.clock.hours);
      if (!corredor(e,tipos[modelo]===9)) continue;
      const c=crear(e,s,tipos[modelo],modelo);
      if (!c) continue;
      // El giro mezcla las normales: verificar la pose efectiva antes del primer paso.
      if (!permitido(p,c,world.listo,inicio)) { quitar(cars.length-1); continue; }
      c.y=piso(c);
      if (modelo==='bici') c.cruise=4.2;
    }
  }
  const grupos=[[],[]];
  // En una pendiente compartir la fila; en un paso elevado ignorar el otro piso.
  function mismoNivel(c,o) {
    return !c.edge.road.cotas && !o.edge?.road.cotas || !(Math.abs(c.y-o.y)>2.8 && (c.y-o.y)**2>distancia2(c,o)*.09);
  }
  function vecinos(c,lista,i) {
    const grupo=grupos[i];
    grupo.length=0;
    for(const o of lista) if (distancia2(c,o)<50**2 && mismoNivel(c,o)) grupo.push(o);
    return grupo;
  }
  const flota=traffic({...ctx,localTraffic:true},azar,()=>false,715,{
    poblar, mismoNivel, vecinos, salida, vigente:e=>red.vias.has(e),
    final(e,vuelta) {
      return vuelta && world.listo(e.b.x+25*e.dx,e.b.z+25*e.dz)?vuelta:e;
    },
    limite(c,left) {
      const d=5+c.speed*c.speed/9;
      if (!world.listo(c.x+d*c.dx,c.z+d*c.dz)) return 0;
      return c.edge===c.next?Math.sqrt(8*Math.max(0,left-c.end-1)):Infinity;
    },
    paso(c,q,e,s) {
      return (e!==c.edge || c.next!==e || s>=c.s) && red.vias.has(e) &&
        world.listo(q.x,q.z) && world.listo(q.x+q.dx*(c.end+1),q.z+q.dz*(c.end+1));
    },
  });
  const {cars}=flota;
  function actualizar(dt) {
    red.actualizar(world.blocks);
    if (!cursor) muestra.length=0;
    muestrear(320);
    caminar(dt,muestra,demanda(ctx).gente,inicio,cars);
    flota.update(dt,peatones);
    for (const c of cars) c.y=piso(c);
    inicio=false;
  }
  function iniciar() {
    limpiar();
    while (!red.actualizar(world.blocks,1024)) { /* antes de abrir la escena */ }
    muestrear(Infinity);
    flota.update(.001,peatones);
    caminar(.001,muestra,demanda(ctx).gente,true,cars);
    inicio=false;
  }
  return {cars,peatones,actualizar,iniciar,limpiar,datos:()=>({autos:cars.length,gente:peatones.length,arcos:red.vias.size,retiros})};
}
