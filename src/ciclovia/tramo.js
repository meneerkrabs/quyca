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
export function trafico(alterna=true) {
  const autos=Array.from({length:20},(_,i)=>i ? {via:'septima',m:largo*i/20} : {via:'entrada',m:-20});
  function paso(dt,cierre) {
    for (const a of autos) {
      // Al cambiar el horario se evacúa incluso si el cuadro no avanza.
      if(cierre && a.via==='septima') {
        a.via=alterna?'paralela':'entrada';
        if(!alterna) a.m=-3;
      }
      let avance=dt*10;
      while(avance>0) {
        const [,fin,rutas]=vias[a.via];
        const siguiente=rutas.find(v=>!(cierre && v==='septima') && (alterna || v!=='giro'));
        if (!siguiente) { a.m=Math.min(fin-3,a.m+avance); break; }
        if (a.m+avance<fin) { a.m+=avance; break; }
        avance-=fin-a.m;
        a.via=siguiente;
        a.m=vias[siguiente][0];
      }
    }
  }
  return {autos,paso};
}

export const puestos=[{m:30,id:'taller',precio:4000},{m:85,id:'jugos',precio:3000}];
export const cerca=p=>puestos.find(q=>Math.abs(p.m-q.m)<=7);
export function trabajo(s,p,reloj) {
  const q=cerca(p);
  return !!q && !p.bici && !p.v && activa(reloj) &&
    pay(s,`ciclovia:${reloj.day}:${q.id}`,q.precio);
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
