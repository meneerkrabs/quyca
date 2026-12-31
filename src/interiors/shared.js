import { nightId } from '../net/protocol.js';
import { duration, effects } from './dormitory.js';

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
  const elapsed = () => run ? Math.max(0,(now()-run.start)/1000) : 0;
  function sync() {
    last = now(); rev++;
    for(const [id,{nonce}] of guests) send(id,{op:'sync',nonce,rev,
      ...(run ? {seed:run.seed,effect:run.effect,ms:Math.round(Math.min(duration,elapsed())*1000)} : {})});
  }
  function start(seed,effect) {
    if(closed || host || run || !valid()) return;
    run = {seed,effect,start:now(),guest:false};
    offers.clear(); sync();
  }
  function receive({type,from,data:d}) {
    if(type!=='dorm' || !d || closed || !valid() || !peers.has(from)) return;
    if(d.op==='offer' && !run && !host && nightId(d.offerId)) {
      offers.set(from,{offerId:d.offerId,end:now()+15000});
    } else if(d.op==='yes' && !host && nightId(d.nonce) && invited.get(from)?.end>now() &&
              invited.get(from).offerId===d.offerId) {
      invited.delete(from);
      guests.set(from,{nonce:d.nonce,seen:now()});
      sync();
    } else if(d.op==='leave' && guests.has(from) && guests.get(from).nonce===d.nonce) guests.delete(from);
    else if(d.op==='here' && guests.has(from) && guests.get(from).nonce===d.nonce) guests.get(from).seen=now();
    else if(host && from===host.id && d.nonce===host.nonce) {
      if(d.op==='leave') { host=null; return; }
      if(d.op!=='sync' || !Number.isSafeInteger(d.rev) || d.rev<=host.rev) return;
      if(d.ms!==undefined) {
        if(!Number.isInteger(d.ms) || d.ms<0 || d.ms>duration*1000 || !effects.includes(d.effect) ||
           !Number.isInteger(d.seed) || d.seed<0 || d.seed>0xffffffff ||
           (run && (run.seed!==d.seed || run.effect!==d.effect))) return;
        run ??= {seed:d.seed,effect:d.effect,guest:true,start:now()-d.ms};
        run.start = Math.min(run.start,now()-d.ms);
      } else if(run) return;
      host.rev=d.rev; host.seen=now();
      send(from,{op:'here',nonce:d.nonce});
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
  return {invite,join,start,update,close,receive,offers,invited,guests,elapsed,
    get host(){return host?.id;},get run(){return run;},get closed(){return closed;}};
}
