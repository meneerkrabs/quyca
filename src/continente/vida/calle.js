import { anden } from './anden.js';
import { redLocal, distancia2 } from './red.js';

export function demanda({clock:{hours:h,day},world,quality}) {
  const ciudad=Math.min(1,world.buildings.length/150);
  const pico=day>0 && day<6 && (h>=6 && h<9 || h>=16 && h<19);
  const factor=(quality==='laag'?.6:1)*(h<5 || h>=22?.19:pico?1.25:day===0?.77:1);
  return {gente:Math.min(68,Math.round(factor*(1+(h>=6 && h<19?54:30)*ciudad)))};
}
export function calle(ctx,semilla=715) {
  const {world,player:p,dynamic}=ctx;
  let red=redLocal(), inicio=true, muestra=[], cursor;
  const azar=()=>((semilla=(Math.imul(semilla,22695477)+1)>>>0)/4294967296);
  const peatones=[], caminar=anden(ctx,peatones,azar);
  function limpiar() {
    for (const a of peatones) dynamic.delete(a.id);
    peatones.length=0;
    red=redLocal(); muestra=[]; cursor=null; inicio=true;
  }
  function muestrear(n) {
    if (!cursor) cursor=red.vias.values();
    while (n-->0) {
      const {value:e,done}=cursor.next();
      if (done) { cursor=null; break; }
      if (e.length>5 && distancia2(e.a,p)<(260+e.length)**2) muestra.push(e);
    }
  }
  function actualizar(dt,cars=[]) {
    red.actualizar(world.blocks);
    if (!cursor) muestra.length=0;
    muestrear(320);
    caminar(dt,muestra,demanda(ctx).gente,inicio,cars);
    inicio=false;
  }
  function iniciar(cars=[]) {
    limpiar();
    while (!red.actualizar(world.blocks,1024)) { /* antes de abrir la escena */ }
    muestrear(Infinity);
    caminar(.001,muestra,demanda(ctx).gente,true,cars);
    inicio=false;
  }
  return {peatones,actualizar,iniciar,limpiar,datos:()=>({gente:peatones.length,arcos:red.vias.size})};
}
