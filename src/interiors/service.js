import { pay } from '../game/state.js';
import { token, roster, phases } from './mesa.js';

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

// Una invitación y una ficha por visita. Solo el organizador elegido puede
// cerrar la lista. Después cada puesto comunica únicamente su propio pedido.
export function group(saved) {
  const seat=saved?.seat ?? crypto.randomUUID(), peers=new Map();
  let id=saved?.id, host, hostSeat, table=saved && {id,seats:saved.seats};
  function waiting() {
    const list=new Set([seat]);
    for (const p of peers.values()) if (p.id===id && p.kind==='join' && list.size<6) list.add(p.seat);
    return [...list];
  }
  function packet(meal) {
    if (!id) return null;
    if (!table) return {kind:host?'join':'open',id,seat};
    return {kind:'table',id,seat,seats:table.seats,dish:meal?.dish??null,phase:meal?.phase??null};
  }
  function receive(from,p) {
    if (!p) return peers.delete(from);
    if (!token(p.id) || !token(p.seat) || p.seat===seat) return;
    if (p.kind==='table') {
      if (!roster(p.seats) || !p.seats.includes(p.seat) ||
          !(p.phase===null && p.dish===null || phases.includes(p.phase) && [0,1].includes(p.dish))) return;
      if (!table && from===host && id===p.id && p.seat===hostSeat && p.seats[0]===hostSeat && p.seats.includes(seat))
        table={id,seats:[...p.seats]};
    } else if (!['join','open'].includes(p.kind)) return;
    peers.set(from,p);
  }
  function members(meal) {
    const rows=new Map([[seat,packet(meal)]]);
    for (const p of peers.values()) if (p.kind==='table' && p.id===id && p.seats.join()===table.seats.join()) rows.set(p.seat,p);
    return table.seats.map(s=>rows.get(s));
  }
  return {seat,peers,waiting,receive,packet,members,remove:from=>peers.delete(from),
    get table(){return table;},get host(){return host;},get id(){return id;},
    create(){ if (!id) id=crypto.randomUUID(); },
    join(from){ if (!id && peers.get(from)?.kind==='open') { host=from; id=peers.get(from).id; hostSeat=peers.get(from).seat; } },
    start(){ if (id && !host && !table) table={id,seats:waiting()}; },
  };
}
