import datos from '../../data/bogota/ciclovia.json' with {type:'json'};
import { pay } from '../game/state.js';
import { activa } from './calendario.js';

// Proyección local en metros, origen al sur.
export const eje=[];
const [lon,lat]=datos.puntos[0];
for(const [a,b] of datos.puntos) {
  const x=(a-lon)*111320*Math.cos(lat*Math.PI/180), y=(b-lat)*110580;
  const p=eje.at(-1);
  eje.push({x,y,m:p ? p.m+Math.hypot(x-p.x,y-p.y) : 0});
}
export const largo=eje.at(-1).m;
export const ancho=30;
// Grafo dirigido de la maqueta. Cada arco tiene inicio, fin y sucesores en orden de preferencia.
const vias={
  entrada:[-20,0,['septima','giro']], septima:[0,largo,['salida']],
  giro:[0,ancho,['paralela']], paralela:[0,largo,['regreso']],
  regreso:[0,ancho,['salida']], salida:[largo,largo+40,['entrada']],
};
export function posicion(a) {
  if(a.via==='giro') return {m:a.cruce,lateral:a.m};
  if(a.via==='regreso') return {m:largo,lateral:ancho-a.m};
  return {m:a.m,lateral:a.via==='paralela'?ancho:0};
}
export function trafico(alterna=true,cerrada=false) {
  const inicial=cerrada?'paralela':'septima';
  const autos=Array.from({length:20},(_,i)=>i ? {via:inicial,m:largo*i/20} : {via:'entrada',m:-20});
  function paso(dt,cierre) {
    for (const a of autos) {
      let avance=dt*10;
      while(avance>0) {
        let [,fin,rutas]=vias[a.via];
        // En la Séptima hay conexiones ficticias cada 60 m. Sin otra
        // salida se sigue hasta el final, nunca se vuelve marcha atrás.
        if(cierre && alterna && a.via==='septima') {
          const cruce=60*(Math.floor(a.m/60)+1);
          if(cruce<largo) { fin=cruce; rutas=['giro']; }
        }
        const siguiente=rutas.find(v=>!(cierre && v==='septima') && (alterna || v!=='giro'));
        if (!siguiente) { a.m=Math.max(a.m,Math.min(fin-3,a.m+avance)); break; }
        if (a.m+avance<fin) { a.m+=avance; break; }
        avance-=fin-a.m;
        if(siguiente==='giro') a.cruce=fin;
        a.m=a.via==='giro'?a.cruce:vias[siguiente][0];
        a.via=siguiente;
      }
    }
  }
  return {autos,paso,get evacuando(){return autos.some(a=>a.via==='septima' || (a.via==='giro' && a.cruce>0));}};
}

export const puestos=[{m:30,id:'taller',precio:4000},{m:85,id:'jugos',precio:3000}];
export const cerca=p=>puestos.find(q=>Math.abs(p.m-q.m)<=7);
export function trabajo(s,p,reloj,diaIsla=reloj.day) {
  const q=cerca(p);
  return !!q && !p.bici && !p.v && activa(reloj) &&
    pay(s,`ciclovia:${diaIsla}:${q.id}`,q.precio);
}
export function pedalear(p,input,dt,abierta) {
  if(!abierta) { p.bici=false; p.v=0; return; }
  if(input.action && !p.v) p.bici=!p.bici;
  if(!p.bici) {
    // Devolver la bici a pie permite volver a un puesto que quedó atrás.
    p.m=Math.max(0,Math.min(largo,p.m+dt*2*((input.throttle||0)-(input.brake||0))));
    return;
  }
  const fuerza=input.brake ? -8*input.brake : input.throttle ? 4*input.throttle : -1;
  p.v=Math.min(11,Math.max(0,p.v+dt*fuerza));
  p.m=Math.min(largo,p.m+dt*p.v);
  if(p.m===largo) p.v=0;
}
