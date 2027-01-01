// Una sola lectura de prueba por autorización. Tiempos Unix del anfitrión en ms.
const route = [1, 'Portal Tunal', 'P1', 'Centro'];
export const sample = now => [...route, now + 240000, now];

export function validArrival(data) {
  if (!Array.isArray(data) || data.length !== 6 || !route.every((x,i) => data[i] === x)) return false;
  const [, , , , arrival, source] = data;
  return Number.isSafeInteger(source) && source > 0 && Number.isSafeInteger(arrival) &&
    arrival > source && arrival-source <= 1800000;
}

// La generación pertenece al canal, no a la lectura. Cada extremo aporta un nonce.
const token = () => crypto.randomUUID().slice(0,8);
export function validLink(type,data) {
  if (/^tunal:ping:[a-f0-9]{8}$/.test(type)) return data === null;
  if (!/^tunal:(time|offer|show|yes|clear|end):[a-f0-9]{16}$/.test(type)) return false;
  const action = type.split(':')[1];
  if (action === 'time') return Number.isSafeInteger(data) && data > 0 && data < 1e15;
  return action === 'clear' || action === 'end' ? data === null : validArrival(data);
}

// El sello se tomó entre el envío y la recepción del eco. Para generar usamos
// la cota inferior (nunca futura); para mostrar, la superior (nunca rejuvenece).
export function reference(stamp, sent, received) {
  return {
    source: tick => stamp + Math.floor(tick-received),
    now: tick => stamp + Math.ceil(tick-sent),
  };
}

export function board() {
  let latest = 0, row, clock = 0;
  return {
    receive(data, now) {
      if (!validArrival(data)) return false;
      const [, , , , arrival, source] = data;
      if (source <= latest || source > now || Math.max(clock, now) - source >= 90000 || arrival <= now) return false;
      latest = source;
      clock = Math.max(clock, now);
      row = data.slice();
      return true;
    },
    clear(now) { row = null; latest = Math.max(latest, now); },
    get cutoff() { return latest; },
    read(now) {
      clock = Math.max(clock, now);
      if (!row || clock-latest >= 90000 || clock >= row[4]) return null;
      return { data:row, age:Math.floor((clock-latest)/1000), minutes:Math.ceil((row[4]-clock)/60000) };
    },
  };
}

export function arrivals(ctx, panel, add) {
  const { net, peers, bus, t } = ctx;
  const box = add(panel,'details'); box.className = 'net-tunal';
  box.style.cssText = 'background:#031c29;padding:12px;border-radius:12px;margin-top:8px;line-height:1.5';
  const title = add(box,'summary'); title.textContent = 'Portal Tunal · Llegadas'; title.style.cursor = 'pointer';
  const badge = add(box,'strong'), line = add(box,'div'), age = add(box,'div');
  line.style.fontSize = '18px';
  const offer = add(box,'button','Proef versturen','Enviar muestra de prueba');
  const note = add(box,'div'), choices = add(box,'div');
  const pending = new Map(), channels = new Map();
  let active = board(), host, sender, offered, accepted, number = 0;
  let request, generation, clock, sent = -Infinity;
  const tick = () => performance.now();
  const origin = Date.now() - tick();
  const time = () => clock ? clock.now(tick()) : Math.floor(origin + tick());
  function drop(id) {
    const button = pending.get(id)?.button;
    if (button && document.activeElement === button) title.focus();
    button?.remove(); pending.delete(id);
  }
  function render() {
    const now = time(), row = active.read(now);
    const guest = net.id !== 'ik' && peers.has(host) && !net.host;
    if ((!guest || !clock) && document.activeElement === offer) title.focus();
    offer.hidden = !guest;
    offer.disabled = !clock;
    if (offered && (now-offered >= 90000 || (accepted && !row))) offered = null;
    if (!guest) note.textContent = net.host && peers.size ? t('Kies één proef per keer','Elige un emisor por muestra') : '';
    else if (!clock) note.textContent = t('Klok afstemmen…','Sincronizando reloj…');
    else if (!offered) note.textContent = t('De host kiest de zender','El anfitrión elige al emisor');
    else note.textContent = accepted ? t('Proef geaccepteerd','Muestra aceptada') : t('Proef verzonden, in afwachting','Muestra enviada, pendiente de aceptación');
    badge.textContent = row ? 'PRUEBA · DATOS SINTÉTICOS' : 'SIMULACIÓN · SIN ENLACE';
    badge.style.color = row ? '#77f4cf' : '#ffd584';
    const minutes = row?.minutes ?? 5 - Math.floor(now/60000)%5;
    line.textContent = `P1 · Centro · en ${minutes} min`;
    age.textContent = row ? `Antigüedad: ${row.age} s` : 'Sin datos reales';
    for (const [id,p] of pending) {
      const reading = p.board.read(now);
      if (!reading || reading.data[5] <= active.cutoff || !peers.has(id)) drop(id);
      else p.button.textContent = `${t('Kies zender','Elegir emisor')} ${p.number} · ${reading.age} s`;
    }
  }
  function reset() {
    // Si solo este extremo detectó el corte, el otro también debe renegociar.
    for (const [id,key] of channels) net.direct?.(id,`tunal:end:${key}`,null);
    for (const id of pending.keys()) drop(id);
    channels.clear(); active = board(); host = net.hostId;
    sender = offered = accepted = request = generation = clock = null;
    sent = -Infinity;
    render();
  }
  function publish(action,data) {
    for (const [id,key] of channels) {
      const kind = action === 'show' && id === sender ? 'yes' : action;
      net.direct(id,`tunal:${kind}:${key}`,data);
    }
  }
  function lost(id) {
    if (channels.has(id)) net.direct?.(id,`tunal:end:${channels.get(id)}`,null);
    drop(id); channels.delete(id);
    if (sender === id) {
      active.clear(time()); sender = null;
      if (net.host) publish('clear',null);
    }
    render();
  }
  offer.onclick = () => {
    if (!clock || net.host || !peers.has(host)) return;
    const source = clock.source(tick());
    if (net.direct(host,`tunal:offer:${generation}`,sample(source))) {
      offered = source; accepted = false;
    }
    render();
  };
  bus.on('net:msg', ({from,type,data}) => {
    if (!type.startsWith('tunal:') || !peers.has(from) || !validLink(type,data)) return;
    const [,kind,key] = type.split(':'), now = time();
    if (net.host && kind === 'ping') {
      const next = key + token();
      lost(from);
      channels.set(from,next);
      net.direct(from,`tunal:time:${next}`,now);
    } else if (net.host && kind === 'offer' && channels.get(from) === key) {
      const b = pending.get(from)?.board ?? board();
      if (!b.receive(data,now) || data[5] <= active.cutoff) return;
      drop(from);
      const button = add(choices,'button');
      pending.set(from,{board:b,button,number:++number});
      button.onclick = () => {
        if (!net.host || !peers.has(from) || pending.get(from)?.button !== button) return;
        drop(from);
        if (active.receive(data,time())) {
          sender = from;
          publish('show',data);
        }
        render();
      };
    } else if (!net.host && from === host) {
      if (kind === 'time' && !clock && request && key.startsWith(request)) {
        clock = reference(data,sent,tick()); generation = key;
      } else if (key !== generation) return;
      else if (kind === 'end') return reset();
      else if (kind === 'clear') { active.clear(now); offered = null; }
      else if ((kind === 'show' || kind === 'yes') && active.receive(data,now)) {
        if (kind === 'yes' && data[5] === offered) accepted = true;
        else if (offered <= data[5]) offered = null;
      }
    } else return;
    render();
  });
  bus.on('net:leader',reset);
  bus.on('net:lost',lost);
  box.ontoggle = render;
  bus.on('lang',render);
  render();
  let next = 0;
  return () => {
    if (tick() < next) return;
    next = tick()+100;
    if (box.open && !net.host && !clock && peers.has(host) && tick()-sent >= 3000) {
      request = token(); sent = tick();
      net.direct(host,`tunal:ping:${request}`,null);
    }
    if (box.open || pending.size) render();
  };
}
