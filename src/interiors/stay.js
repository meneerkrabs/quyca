import { pay } from '../game/state.js';

// Lugares de OpenStreetMap (ODbL). Tarifas, personajes y distribución ficticios.
export const hotels = [
  {id:'n4589816831',nombre:'Posada Miss Luz',tipo:'posada',puerta:[1266.2,-4018.45,-2.64],
    color:'#ad4a30',price:32000,unit:'A',welcome:'Celia: ¿Le sirvo un tintico?'},
  {id:'n3556689221',nombre:'El Viajero Hostel',tipo:'hostal',puerta:[1911.3,-4533.1,2.61],
    color:'#007262',price:18000,unit:'B7',welcome:'Te tocó la cama de abajo.'},
  {id:'n3332313438',nombre:'Bahía Sardina',tipo:'hotel',puerta:[2054.2,-5059.08,2.983],
    color:'#17436a',price:65000,unit:'305',welcome:'Su habitación queda al fondo del pasillo.'},
].map(h => ({...h,lodging:true,ancho:7,fondo:6,caja:[0,-3.8,2.6],clientes:[],estantes:[]}));

// Sin vínculo con un establecimiento real. Puerta de juego en la calle 5.
export const dorm = {id:'segunda-almohada',nombre:'La Segunda Almohada',tipo:'hostal',
  puerta:[1613.55,-4773.15,2.55685],color:'#214564',price:12000,unit:'C1',
  welcome:'Solo adultos. El desayuno va por cuenta de la casa.',
  lodging:true,ancho:7,fondo:6,caja:[0,-3.8,2.6],clientes:[],estantes:[]};

export const expired = (stay,c) => stay && (c.day > stay.until || (c.day === stay.until && c.hours >= 11));
export const validStay = (stay,h,c) => stay?.hotel === h.id && stay.unit === h.unit && !expired(stay,c);
export function book(s,h,c,id) {
  if (s.stay || !pay(s,'reserva:'+id,-h.price)) return false;
  s.stay = {id,hotel:h.id,unit:h.unit,until:c.day+1,marked:true};
  return true;
}
