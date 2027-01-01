import { pay } from '../game/state.js';

export const menu = [['Arroz con coco',9000],['Pescado con yuca',12000]];
export const phases = ['pedido','servido','comido','cuenta','pagado'];
export const token = v => typeof v==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const peer = v => typeof v==='string' && v.length>0 && v.length<=256;
const unique = (list,valid) => Array.isArray(list) && list.length>=1 && list.length<=6 &&
  list.every(valid) && new Set(list).size===list.length;
export const manifest = m => unique(m.seats,token) && unique(m.owners,peer) && m.seats.length===m.owners.length;
export const total = (m,tip) => menu[m.dish][1]+6000/m.seats.length+(tip?1000:0);
const receipt = m => `mesa:${m.id}:${m.seat}`;
export const complete = m => m.seats.length===1 || (m.accepted?.length===m.seats.length && m.seats.every(s=>m.accepted.includes(s)));
export const legacy = m => m && phases.includes(m.phase) && m.phase!=='pagado' && !complete(m);
export const cancellable = m => m && (m.phase==='espera' || m.phase==='reserva' || legacy(m));

export function validMeal(m,ledger) {
  if (!m || !token(m.id) || !token(m.seat) || (m.phase==='pagado')!==ledger.includes(receipt(m))) return false;
  if (m.phase==='espera') return m.seats===undefined && m.owners===undefined &&
    peer(m.host) && token(m.hostSeat) && m.hostSeat!==m.seat;
  if (!unique(m.seats,token) || !m.seats.includes(m.seat) || (m.owners!==undefined && !manifest(m))) return false;
  if (m.phase==='reserva') return manifest(m) && m.accepted===undefined;
  if (m.accepted!==undefined && (!manifest(m) || !unique(m.accepted,token) ||
      !m.accepted.includes(m.seat) || !m.accepted.every(s=>m.seats.includes(s)))) return false;
  if (m.phase==='firme') return m.seats.length>1 && !!m.accepted;
  return [0,1].includes(m.dish) && phases.includes(m.phase) && typeof m.tip==='boolean' && (!m.tip || m.phase==='pagado');
}

// Una reserva visible puede haberse cancelado. Solo el acuerdo firme de
// cada puesto permite pedir en grupo. No se cobra al aceptar el reparto.
export function order(s,room,dish) {
  if (!s.mesa || !room.ready(s.mesa) || !complete(s.mesa)) return false;
  const m={...s.mesa,dish,phase:'pedido',tip:false};
  if (!validMeal(m,s.ledger) || s.cash<total(m,false)) return false;
  s.mesa=m;
  return true;
}
export function advance(s,id,phase) {
  const i=phases.indexOf(phase);
  if (i<0 || i>=3 || s.mesa?.id!==id || s.mesa.phase!==phase || legacy(s.mesa)) return false;
  s.mesa={...s.mesa,phase:phases[i+1]};
  return true;
}
export function settle(s,id,tip) {
  const m=s.mesa;
  if (!m || m.id!==id || m.phase!=='cuenta' || legacy(m) || typeof tip!=='boolean' || !pay(s,receipt(m),-total(m,tip))) return false;
  s.mesa={...m,phase:'pagado',tip};
  s.energy=Math.min(100,s.energy+18);
  return true;
}
