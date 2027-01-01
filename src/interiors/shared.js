import { nightId } from '../net/protocol.js';
import { duration, effects, score } from './dormitory.js';

const lead=2000;

// El organizador de la función no tiene autoridad sobre el reloj del mundo.
// Doble consentimiento por visita: invitación y aceptación con nonce propio.
export function shared({net,peers}, admitted, now=()=>performance.now()) {
  const offers = new Map(), invited = new Map(), guests = new Map();
  const self = net.id, direct = net.direct;
  const valid = () => admitted() && self===net.id && direct===net.direct;
  const send = (id,data) => peers.has(id) && direct?.(id,'dorm',data);
  let host, run, last = -Infinity, rev = 0, closed = false;
  function invite(id) {
    if(closed || !valid() || host || guests.has(id)) return;
    const offerId = crypto.randomUUID();
    invited.set(id,{offerId,end:now()+15000});
    send(id,{op:'offer',offerId});
  }
  function join(id) {
    const offer = offers.get(id);
    if(closed || !valid() || host || run || invited.size || guests.size || !offer || offer.end<=now()) return;
    host = {id,offerId:offer.offerId,nonce:crypto.randomUUID(),seen:now(),rev:0};
    offers.clear();
    send(id,{op:'yes',offerId:host.offerId,nonce:host.nonce});
  }
  const elapsed = () => run ? (now()-run.start)/1000 : 0;
  let events=[], cursor=0, next=-Infinity;
  function begin(seed,effect,guest,start,fromMs) {
    run={seed,effect,guest,start};
    // Solo al admitir se descarta el pasado. Una corrección posterior nunca mueve el cursor.
    events=score(seed,effect).filter(e=>e.at*1000>=fromMs);
  }
  function due() {
    const e=events[cursor];
    if(!e || elapsed()<e.at || now()<next) return null;
    cursor++;
    next=now()+1500;
    return e;
  }
  function finished() { return elapsed()>=duration && cursor===events.length && now()>=next; }
  function sync() {
    last = now(); rev++;
    for(const [id,g] of guests) {
      const ms=run?Math.min(duration*1000,Math.round(last-run.start+g.lag)):0;
      send(id,{op:'sync',nonce:g.nonce,rev,
        ...(run ? {seed:run.seed,effect:run.effect,ms,fromMs:g.fromMs} : {})});
    }
  }
  function start(seed,effect) {
    if(closed || host || run || !valid()) return;
    begin(seed,effect,false,now()+(guests.size?lead:0),0);
    offers.clear(); sync();
  }
  function receive({type,from,data:d}) {
    if(type!=='dorm' || !d || closed || !valid() || !peers.has(from)) return;
    if(d.op==='offer' && !run && !host && nightId(d.offerId)) {
      offers.set(from,{offerId:d.offerId,end:now()+15000});
    } else if(d.op==='yes' && !host && nightId(d.nonce) && invited.get(from)?.end>now() &&
              invited.get(from).offerId===d.offerId) {
      invited.delete(from);
      const fromMs=Math.min(duration*1000,Math.max(0,Math.ceil(elapsed()*1000)));
      guests.set(from,{nonce:d.nonce,seen:now(),fromMs,lag:0});
      sync();
    } else if(d.op==='leave' && guests.has(from) && guests.get(from).nonce===d.nonce) guests.delete(from);
    else if(d.op==='here' && guests.has(from) && guests.get(from).nonce===d.nonce) {
      const guest=guests.get(from);
      guest.seen=now();
      if(d.rev===rev) guest.lag=Math.min(lead/2,(now()-last)/2);
    }
    else if(host && from===host.id && d.nonce===host.nonce) {
      if(d.op==='leave') { host=null; return; }
      if(d.op!=='sync' || !Number.isSafeInteger(d.rev) || d.rev<=host.rev) return;
      if(d.ms!==undefined) {
        if(!Number.isInteger(d.ms) || d.ms< -lead || d.ms>duration*1000 || !effects.includes(d.effect) ||
           !Number.isInteger(d.fromMs) || d.fromMs<0 || d.fromMs>duration*1000 ||
           !Number.isInteger(d.seed) || d.seed<0 || d.seed>0xffffffff ||
           (run && (run.seed!==d.seed || run.effect!==d.effect))) return;
        if(!run) {
          // La primera respuesta al «sí» aún no lleva compensación de ida y vuelta.
          // Si llegó otra revisión primero, descontar la espera desde la admisión.
          const received=now(), wait=Math.max(0,d.ms-d.fromMs);
          const lag=!host.rev && d.fromMs>0 ? Math.min(lead/2,Math.max(0,received-host.seen-wait)/2) : 0;
          begin(d.seed,d.effect,true,received-d.ms-lag,d.fromMs);
        }
        run.start = Math.min(run.start,now()-d.ms);
      } else if(run) return;
      host.rev=d.rev; host.seen=now();
      send(from,{op:'here',nonce:d.nonce,rev:d.rev});
    }
  }
  function close() {
    if(closed) return;
    if(self===net.id && direct===net.direct) {
      if(host) send(host.id,{op:'leave',nonce:host.nonce});
      for(const [id,{nonce}] of guests) send(id,{op:'leave',nonce});
    }
    offers.clear(); invited.clear(); guests.clear(); host=null; closed=true;
  }
  function update() {
    if(closed) return;
    if(!valid()) return close();
    for(const set of [offers,invited,guests]) for(const [id,p] of set)
      if(!peers.has(id) || (p.end ?? p.seen+4000)<=now()) set.delete(id);
    // Tras perder al organizador sigue la última función confirmada, sin reiniciarla.
    if(host && (!peers.has(host.id) || now()-host.seen>=4000)) host=null;
    if(!host && guests.size && now()-last>=800) sync();
  }
  return {invite,join,start,update,close,receive,offers,invited,guests,elapsed,due,finished,
    get host(){return host?.id;},get run(){return run;},get closed(){return closed;}};
}
