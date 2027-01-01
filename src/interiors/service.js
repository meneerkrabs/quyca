import { pay } from '../game/state.js';
import { token, manifest, phases, validMeal, cancellable } from './mesa.js';

export function shift(dish=Math.floor(Math.random()*2)) {
  const id='turno:'+crypto.randomUUID();
  const steps=['take',String(dish),'deliver','bill','clean','wage'];
  let i=0;
  return {dish,get next(){ return steps[i]; },step(key,change){
    if (!steps[i] || steps[i]!==key) return false;
    if (key==='wage' && !change(s=>pay(s,id,8000),'Turno de mesero')) return false;
    i++;
    return true;
  }};
}

// La lista ordenada asocia cada ficha al remitente real. No se retransmiten
// confirmaciones ajenas ni se interpreta un mensaje de otra versión como voto.
const same=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
export function group(inventory,self) {
  const seat=inventory.mesa?.seat ?? crypto.randomUUID(), peers=new Map();
  let id=inventory.mesa?.id;
  const table=()=>inventory.mesa?.seats ? inventory.mesa : null;
  function waiting() {
    const seats=[seat], owners=[self()];
    for (const [from,p] of peers) if (p.id===id && p.kind==='join' && p.hostSeat===seat &&
      seats.length<6 && !seats.includes(p.seat) && !owners.includes(from)) {
      seats.push(p.seat);owners.push(from);
    }
    return {seats,owners};
  }
  function save(m) {
    return inventory.change(s=>{
      if ((s.mesa && (s.mesa.phase!=='espera' || s.mesa.id!==m.id)) || !validMeal(m,s.ledger)) return false;
      s.mesa=m;
      return true;
    },'Reserva de mesa');
  }
  function join(from) {
    const p=peers.get(from);
    if (id || p?.kind!=='open') return false;
    if (!save({phase:'espera',id:p.id,seat,host:from,hostSeat:p.seat})) return false;
    id=p.id;
    return true;
  }
  function start() {
    return !!id && !inventory.mesa && save({phase:'reserva',id,seat,...waiting()});
  }
  function cancel() {
    const ok=inventory.change(s=>{
      if (!cancellable(s.mesa) || s.mesa.id!==id || s.mesa.seat!==seat) return false;
      s.mesa=null;
      return true;
    },'Cancelar mesa');
    if (ok) id=undefined;
    return ok;
  }
  function packet() {
    if (!id) return null;
    const m=inventory.mesa;
    if (!m) return {kind:'open',id,seat};
    if (m.phase==='espera') return {kind:'join',id,seat,hostSeat:m.hostSeat};
    if (!m.owners || (m.seats.length>1 && m.owners[m.seats.indexOf(seat)]!==self())) return null;
    return {kind:'table',id,seat,seats:m.seats,owners:m.owners,dish:m.dish??null,phase:m.phase};
  }
  function receive(from,p) {
    if (!p) return peers.delete(from);
    if (!token(p.id) || !token(p.seat) || p.seat===seat) return;
    if (p.kind==='table') {
      if (!manifest(p) || p.owners[p.seats.indexOf(p.seat)]!==from ||
          !(p.phase==='reserva' && p.dish===null || phases.includes(p.phase) && [0,1].includes(p.dish))) return;
      const m=inventory.mesa;
      if (m?.phase==='espera' && from===m.host && id===p.id && p.seat===m.hostSeat && p.seats[0]===p.seat &&
          p.owners[p.seats.indexOf(seat)]===self())
        save({phase:'reserva',id,seat,seats:[...p.seats],owners:[...p.owners]});
    } else if (p.kind!=='open' && !(p.kind==='join' && token(p.hostSeat))) return;
    peers.set(from,p);
  }
  function members() {
    const m=table();
    if (!m?.owners) return [];
    return m.seats.map((s,i)=>{
      if (s===seat) return packet();
      const p=peers.get(m.owners[i]);
      if (p?.kind==='table' && p.id===id && p.seat===s && same(m.seats,p.seats) && same(m.owners,p.owners)) return p;
    });
  }
  function ready(m) {
    return m===table() && m?.phase==='reserva' && members().every(Boolean);
  }
  return {seat,peers,waiting,receive,packet,members,ready,join,start,cancel,remove:from=>peers.delete(from),
    get table(){return table();},get host(){return inventory.mesa?.host;},get id(){return id;},
    create(){ if (!id) id=crypto.randomUUID(); },
  };
}
