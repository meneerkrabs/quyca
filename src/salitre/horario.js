import datos from '../../data/bogota/salitre.json' with {type:'json'};

export const rutas=datos.rutas;
// Calendario de la maqueta: un día hábil tras otro, independiente de la isla.
export function siguiente(origen,minuto) {
  const {salidas}=rutas[origen], hoy=minuto%1440;
  return minuto-hoy+(salidas.find(h=>h>=hoy)??1440+salidas[0]);
}

export function valido({terminal,minutoBus,pasaje:p,ledger}) {
  if(typeof terminal!=='string'||!Object.hasOwn(rutas,terminal) || minutoBus>1e12) return false;
  if(p===null) return true;
  return typeof p.id==='string' && /^[a-f0-9-]{36}$/.test(p.id) && ledger.includes('pasaje:'+p.id) &&
    ['sala','perdido','abordo'].includes(p.estado) && p.salida===siguiente(terminal,minutoBus);
}