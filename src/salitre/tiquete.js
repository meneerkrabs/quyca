import {pay} from '../game/state.js';
import {rutas,siguiente,pruebaValida} from './horario.js';
export {rutas,siguiente};

// Se aplica sobre la copia de inventory.change. No mutar el objeto del recibo previo.
export function operar(s,accion,prueba) {
  const p=s.pasaje,r=rutas[s.terminal];
  if(accion==='comprar' && !p) {
    const id=crypto.randomUUID();
    if(!pay(s,'pasaje:'+id,-r.cop)) return false;
    s.ledger.push('tarifa:'+id+':'+r.cop);
    s.pasaje={id,pagado:r.cop,salida:siguiente(s.terminal,s.minutoBus),estado:'sala'};
  } else if(accion==='renunciar'&&p?.estado==='abordo'&&p.id===prueba&&p.prueba?.tiquete===p.id&&!p.prueba.acta){
    if(!s.ledger.includes('pasaje:'+p.id)||!s.ledger.includes('tarifa:'+p.id+':'+p.pagado)||
       !pay(s,'reembolso:'+p.id,p.pagado))return false;
    s.pasaje=null;
  } else if(accion==='perder' && p?.estado==='sala') s.pasaje={...p,estado:'perdido'};
  else if(accion==='cambiar' && p?.estado==='perdido') {
    s.minutoBus=p.salida+1;
    s.pasaje={...p,estado:'sala',salida:siguiente(s.terminal,s.minutoBus)};
  } else if(accion==='subir' && p?.estado==='sala') s.pasaje={...p,estado:'abordo'};
  else if(accion==='confirmar' && p?.estado==='abordo' && pruebaValida(prueba,s.terminal+':'+p.salida)) {
    if(prueba.tiquete!==undefined&&prueba.tiquete!==p.id)return false;
    // Un recibo persistido solo se sustituye por el acta de ese mismo embarque.
    if(p.prueba){
      if(!prueba.acta||p.prueba.recibo!==prueba.recibo||p.prueba.grupo.join()!==prueba.grupo.join()||
        p.prueba.motivo!==prueba.motivo)return false;
    }else if(prueba.acta)return false;
    s.pasaje={...p,estado:prueba.acta?'confirmado':'abordo',prueba:{...prueba,tiquete:p.id}};
  } else if(accion==='llegar' && p?.estado==='confirmado') {
    s.ultimaActa=p.prueba;
    s.minutoBus=p.salida+r.minutos;
    s.terminal=r.destino;
    s.pasaje=null;
  } else return false;
  return true;
}