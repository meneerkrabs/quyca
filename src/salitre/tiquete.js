import {pay} from '../game/state.js';
import {rutas,siguiente} from './horario.js';
export {rutas,siguiente};

// Se aplica sobre la copia de inventory.change. No mutar el objeto del recibo previo.
export function operar(s,accion) {
  const p=s.pasaje,r=rutas[s.terminal];
  if(accion==='comprar' && !p) {
    const id=crypto.randomUUID();
    if(!pay(s,'pasaje:'+id,-r.cop)) return false;
    s.pasaje={id,salida:siguiente(s.terminal,s.minutoBus),estado:'sala'};
  } else if(accion==='perder' && p?.estado==='sala') s.pasaje={...p,estado:'perdido'};
  else if(accion==='cambiar' && p?.estado==='perdido') {
    s.minutoBus=p.salida+1;
    s.pasaje={...p,estado:'sala',salida:siguiente(s.terminal,s.minutoBus)};
  } else if(accion==='subir' && p?.estado==='sala') s.pasaje={...p,estado:'abordo'};
  else if(accion==='llegar' && p?.estado==='abordo') {
    s.minutoBus=p.salida+r.minutos;
    s.terminal=r.destino;
    s.pasaje=null;
  } else return false;
  return true;
}