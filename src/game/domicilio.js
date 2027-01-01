import {pay} from './state.js';

export const brand='Domi Azul', price=16000, fee=4000;
// Vía de acceso: el centro de Puesto Nube queda dentro de una manzana.
export const dropOff={x:2004,z:-4949};
const client=['offer','cooking','ready','transit','outside'];
const rider=['accepted','waiting','pickup','carrying','arrived','return'];
const key=({peer,id},kind)=>`domi:${kind}:${peer}:${id}`;
const token=id=>typeof id==='string' && /^[a-f0-9-]{36}$/.test(id);
const identity=p=>typeof p==='string' && p.length>0 && p.length<=160 && p!=='ik';
export const customer=d=>client.includes(d.phase);
export function validDelivery(d,ledger) {
  return token(d.id) && identity(d.peer) && (customer(d)||rider.includes(d.phase)) &&
    ledger.includes(key(d,'hold'))===customer(d) &&
    !['yes','no','paid','closed','withdrawn'].some(k=>ledger.includes(key(d,k)));
}
export const near=(p,v)=>!!p && !!v && !p.busy && !p.passenger && Math.abs(p.speed??0)<1 && Math.hypot(p.x-v.x,p.z-v.z)<9;

// El cliente decide. Repetir el estado, nunca el movimiento de dinero.
// Los recibos contestan incluso después de abrir otro pedido o cambiar de anfitrión.
export function service(ctx,shop,stall,now=()=>performance.now()) {
  const {inventory:bag,peers}=ctx, offers=new Map();
  const current=()=>bag.delivery;
  const has=(d,k)=>bag.has(key(d,k));
  const send=(d,phase)=>ctx.net.direct?.(d.peer,'domi1',{id:d.id,phase});
  let last=-Infinity, cooking, started, notice='', cursor=0, settlement='';
  function save(d,phase,receipt,amount=0) {
    const ok=bag.change(s=>{
      if(receipt && !pay(s,key(d,receipt),amount)) return false;
      s.delivery=phase?{id:d.id,peer:d.peer,phase}:null;
      return true;
    },brand);
    notice=ok?receipt||'':'error';
    if(ok) offers.delete(d.peer);
    return ok;
  }
  function finish(d,yes) {
    return save(d,null,yes?'yes':'no',yes?0:price);
  }
  function archive(d) {
    const ok=bag.change(s=>{
      if(s.delivery?.id!==d.id || s.delivery.phase!=='arrived') return false;
      s.pendingDeliveries=[...s.pendingDeliveries,{...d,phase:'return'}];
      s.delivery=null;
      return true;
    },brand);
    notice=ok?'':'error';
    if(ok) settlement='';
    return ok;
  }
  // Una respuesta tardía solo puede mover el saldo y su propio recibo.
  function reconcile(req,yes) {
    const receipt=yes?'paid':'closed';
    const ok=bag.change(s=>{
      const pending=s.pendingDeliveries.filter(o=>o.id!==req.id || o.peer!==req.peer);
      if(pending.length===s.pendingDeliveries.length || !pay(s,key(req,receipt),yes?fee:0)) return false;
      s.pendingDeliveries=pending;
      return true;
    },brand);
    settlement=ok?receipt:'error';
  }
  function tick() {
    const time=now();
    if(time-last<650) return;
    last=time;
    // Una consulta por turno como máximo, sin bloquear el pedido en curso.
    const pending=bag.pendingDeliveries.filter(o=>peers.has(o.peer));
    if(pending.length) send(pending[cursor++%pending.length],'return');
    for(const [peer,o] of offers) if(!peers.has(peer)||time-o.time>4000) offers.delete(peer);
    const d=current();
    if(!d) return;
    if(d.phase==='cooking') {
      if(cooking!==d.id) { cooking=d.id; started=time; }
      if(time-started>=4000) save(d,'ready');
    }
    if(peers.has(d.peer)) send(current(),current().phase);
  }
  ctx.bus.on('net:msg',({from,type,data})=>{
    if(type!=='domi1'||!identity(from)||!peers.has(from)||!token(data?.id)) return;
    const {id,phase}=data, req={id,peer:from}, d=current();
    const archived=bag.pendingDeliveries.find(o=>o.id===id);
    if(archived) {
      if((phase==='yes'||phase==='no') && archived.peer===from) reconcile(req,phase==='yes');
      return;
    }
    // Antes del aviso de llegada no puede existir una entrega confirmada.
    // Si el cliente vuelve tarde, se le devuelve la reserva al recibir su estado.
    if(client.includes(phase) && has(req,'withdrawn')) return send(req,'return');
    if(rider.includes(phase)) {
      if(has(req,'yes')) return send(req,'yes');
      if(has(req,'no')) return send(req,'no');
    }
    if(phase==='offer' && !d && !has(req,'paid') && !has(req,'closed')) {
      const old=offers.get(from);
      if(old?.id===id) old.time=now();
      else offers.set(from,{...req,time:now()});
      return;
    }
    if(!d||d.id!==id||d.peer!==from) return;
    if(customer(d)) {
      if(phase==='return') finish(d,false);
      else if(d.phase==='offer' && phase==='accepted') save(d,'cooking');
      else if(d.phase==='ready' && phase==='pickup' && near(peers.get(from),shop)) save(d,'transit');
      else if(d.phase==='transit' && phase==='arrived' && near(peers.get(from),stall)) save(d,'outside');
    } else if(phase==='no') save(d,null,'closed');
    else if(phase==='yes' && d.phase==='arrived') save(d,null,'paid',fee);
    else if(d.phase==='accepted' && phase==='ready') save(d,'waiting');
    else if(d.phase==='pickup' && phase==='transit') save(d,'carrying');
  });
  const present=v=>near(ctx.player,v);
  function canConfirm() {
    const d=current();
    return d?.phase==='outside' && present(stall) && near(peers.get(d.peer),stall);
  }
  return {tick,offers,canConfirm,get notice(){return notice;},get settlement(){return settlement;},dismiss(){notice='';settlement='';},
    order(peer){return !current() && !!shop && identity(peer) && peers.has(peer) && save({peer,id:crypto.randomUUID()},'offer','hold',-price);},
    accept(o=offers.values().next().value){return !current() && !!shop && !!o && offers.get(o.peer)===o && peers.has(o.peer) && save(o,'accepted');},
    pick(){return current()?.phase==='waiting' && present(shop) && save(current(),'pickup');},
    arrive(){return current()?.phase==='carrying' && present(stall) && save(current(),'arrived');},
    cancel(){return ['offer','cooking','ready'].includes(current()?.phase) && finish(current(),false);},
    failed(){return ['transit','outside'].includes(current()?.phase) && finish(current(),false);},
    withdraw(){
      const d=current();
      if(!d || customer(d) || d.phase==='return') return false;
      return d.phase==='arrived'?archive(d):save(d,null,'withdrawn');
    },
    confirm(){return canConfirm() && finish(current(),true);},
  };
}
