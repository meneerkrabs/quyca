import {completa,esMarca,esRecibo} from './acta.js';
import datos from '../../data/bogota/salitre.json' with {type:'json'};

export const rutas=datos.rutas;
// Los tiquetes anteriores a la captura del precio solo tuvieron estas dos tarifas.
const inicial={salitre:49000,villa:47000};
export function migrarPago(s){
  const p=s.pasaje;
  if(p&&p.pagado===undefined&&Object.hasOwn(inicial,s.terminal)&&esRecibo(p.id)&&
    s.ledger.includes('pasaje:'+p.id)&&!s.ledger.some(k=>k.startsWith('tarifa:'+p.id+':'))){
    s.pasaje={...p,pagado:inicial[s.terminal]};
    s.ledger=[...s.ledger,'tarifa:'+p.id+':'+s.pasaje.pagado];
  }
}
// Calendario de la maqueta: un día hábil tras otro, independiente de la isla.
export function siguiente(origen,minuto) {
  const {salidas}=rutas[origen], hoy=minuto%1440;
  return minuto-hoy+(salidas.find(h=>h>=hoy)??1440+salidas[0]);
}

export function pruebaValida(p,ruta){
  return p?.ruta===ruta&&['unanimidad','tiempo'].includes(p.motivo)&&Array.isArray(p.grupo)&&
    p.grupo.length>=1&&p.grupo.length<=20&&new Set(p.grupo).size===p.grupo.length&&
    p.grupo.every(esMarca)&&esRecibo(p.recibo)&&(p.acta===undefined||completa(p));
}

export function valido({terminal,minutoBus,pasaje:p,ledger,ultimaActa}) {
  if(ultimaActa!==null&&(!pruebaValida(ultimaActa,ultimaActa?.ruta)||!ultimaActa.acta))return false;
  if(typeof terminal!=='string'||!Object.hasOwn(rutas,terminal) || minutoBus>1e12) return false;
  if(p===null) return true;
  if(!esRecibo(p.id)||!ledger.includes('pasaje:'+p.id)||p.salida!==siguiente(terminal,minutoBus))return false;
  if(!Number.isSafeInteger(p.pagado)||p.pagado<=0||!ledger.includes('tarifa:'+p.id+':'+p.pagado)||
    ledger.includes('reembolso:'+p.id))return false;
  if(p.prueba===undefined)return ['sala','perdido','abordo'].includes(p.estado);
  return p.prueba?.tiquete===p.id&&pruebaValida(p.prueba,terminal+':'+p.salida)&&
    p.estado===(p.prueba.acta?'confirmado':'abordo');
}