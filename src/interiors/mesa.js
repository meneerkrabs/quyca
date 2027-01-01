import { pay } from '../game/state.js';

export const menu = [['Arroz con coco',9000],['Pescado con yuca',12000]];
export const phases = ['pedido','servido','comido','cuenta','pagado'];
export const token = v => typeof v==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
export const roster = seats => Array.isArray(seats) && seats.length>=1 && seats.length<=6 &&
  seats.every(token) && new Set(seats).size===seats.length;
export const total = (m,tip) => menu[m.dish][1]+6000/m.seats.length+(tip?1000:0);
const receipt = m => `mesa:${m.id}:${m.seat}`;

export function validMeal(m,ledger) {
  return m && token(m.id) && roster(m.seats) && m.seats.includes(m.seat) && [0,1].includes(m.dish) &&
    phases.includes(m.phase) && typeof m.tip==='boolean' && (!m.tip || m.phase==='pagado') &&
    (m.phase==='pagado')===ledger.includes(receipt(m));
}

// La bandeja se divide una sola vez. Ni la salida del anfitrión ni una
// reconexión modifican la parte que aceptó cada comensal al pedir.
export function order(s,id,seats,seat,dish) {
  const m={id,seats,seat,dish,phase:'pedido',tip:false};
  if (s.mesa || !validMeal(m,s.ledger) || s.cash<total(m,false)) return false;
  s.mesa={...m,seats:[...seats]};
  return true;
}
export function advance(s,id,phase) {
  const i=phases.indexOf(phase);
  if (i<0 || i>=3 || s.mesa?.id!==id || s.mesa.phase!==phase) return false;
  s.mesa={...s.mesa,phase:phases[i+1]};
  return true;
}
export function settle(s,id,tip) {
  const m=s.mesa;
  if (!m || m.id!==id || m.phase!=='cuenta' || typeof tip!=='boolean' || !pay(s,receipt(m),-total(m,tip))) return false;
  s.mesa={...m,phase:'pagado',tip};
  s.energy=Math.min(100,s.energy+18);
  return true;
}