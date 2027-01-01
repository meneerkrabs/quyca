import { distance } from './map.js';

// Acuerdo bilateral. No depende de quién simule el tráfico de la sala.
export function sharing(ctx, {button,close,show}) {
  const {net,bus,peers,player:p,drive,t} = ctx;
  let pending, active, leaving, serial = crypto.getRandomValues(new Uint32Array(1))[0];
  // El controlador puede actualizarse antes de que se procese el vencimiento.
  ctx.loanValid = () => active?.kind === 'loan' && !active.owner && peers.has(active.to) &&
    performance.now() < active.until;
  const near = o => o && distance(p,o) < 6 && Math.abs(o.speed) < 1 && Math.abs(p.speed) < 1 && !p.busy;
  const label = kind => kind === 'loan' ? t('Lenen','Pedir prestado') : t('Meerijden','Viajar de pasajero');
  function menu() {
    if (active || p.mode !== 'voet' || ctx.lent) return;
    for (const [to,o] of peers) {
      if (!near(o) || o.mode !== 'voertuig') continue;
      for (const kind of ['guest','loan']) {
        button(label(kind)+' · '+o.name, () => {
          close();
          if (pending || active) return;
          const request = { to, kind, token:++serial, vehicle:o.vehicle };
          pending = {...request, until:performance.now()+20000, x:o.x,z:o.z,yaw:o.yaw};
          net.send('ride:request',request);
        }).classList.add('game-'+kind);
      }
    }
  }
  function end(notify = true) {
    if (!active) return;
    const {to,token,owner,kind} = active;
    active = null;
    if (notify) net.send('ride:end',{to,token});
    ctx.lent = false;
    ctx.driver = null;
    if (!owner) { leaving = kind; leave(); }
  }
  // Durante una caída no se puede bajar: termina al levantarse, antes de volver a conducir.
  function leave() {
    if (leaving && drive.source === leaving) drive.toggle();
    if (drive.source !== leaving) leaving = null;
  }
  bus.on('exit', ({source}) => {
    if (active && (active.owner ? active.kind === 'guest' : source === active.kind)) end();
    pending = null;
  });
  bus.on('net:msg', ({from,type,data}) => {
    if (data?.to !== net.id || !Number.isSafeInteger(data.token)) return;
    const {kind,token,vehicle} = data, other = peers.get(from);
    if (type === 'ride:end' && active?.to === from && active.token === token) return end(false);
    if (!['guest','loan'].includes(kind)) return;
    const reply = {to:from,kind,token,vehicle};
    const same = active?.to === from && active.token === token && active.kind === kind && active.vehicle === vehicle;
    if (type === 'ride:alive' && same && performance.now() < active.until) {
      active.until = performance.now() + (active.owner ? 7000 : 4000);
      if (active.owner) net.send('ride:alive',reply);
      return;
    }
    if (type === 'ride:request') {
      const until = performance.now()+15000;
      const allowed = () => !active && !drive.source && p.mode === 'voertuig' && p.vehicle === vehicle &&
        near(peers.get(from)) && peers.get(from).mode === 'voet' && performance.now() < until;
      if (ctx.paused || !allowed()) return;
      show(other.name+' · '+label(kind)+'?');
      button(t('Weigeren','Rechazar'),close);
      button(t('Toestaan','Aceptar'), () => {
        close();
        if (!allowed()) return;
        if (kind === 'loan') {
          drive.toggle();
          if (p.mode !== 'voet') return;
          ctx.lent = true;
        }
        active = {...reply,owner:true,until:performance.now()+7000};
        if (!net.send('ride:accept',reply)) end(false);
      });
    } else if (type === 'ride:accept') {
      if (same) return;
      if (active || pending?.to !== from || pending.token !== token || pending.kind !== kind ||
          pending.vehicle !== vehicle || !near(other) || performance.now() > pending.until ||
          !drive.start(kind,pending)) return net.send('ride:end',{to:from,token});
      pending = null;
      active = {...reply,owner:false,until:performance.now()+4000,next:0};
      update();
      if (kind === 'guest') { ctx.driver = from; p.passenger = true; }
    }
  });
  function update() {
    const now = performance.now();
    if (leaving) leave();
    if (pending && now >= pending.until) pending = null;
    if (!active) return;
    const {to,kind,vehicle,token,owner,until,next} = active;
    if (!peers.has(to) || now >= until) return end();
    if (!owner && now >= next) {
      active.next = now+1000;
      net.send('ride:alive',{to,kind,vehicle,token});
    }
  }
  return {menu,update};
}