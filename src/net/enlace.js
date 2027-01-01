// Una sola lectura de prueba por autorización. Tiempos Unix en milisegundos.
const route = [1, 'Portal Tunal', 'P1', 'Centro'];
export const sample = now => [...route, now + 240000, now];

export function validArrival(data) {
  if (!Array.isArray(data) || data.length !== 6 || !route.every((x,i) => data[i] === x)) return false;
  const [, , , , arrival, source] = data;
  return Number.isSafeInteger(source) && source > 0 && Number.isSafeInteger(arrival) &&
    arrival > source && arrival-source <= 1800000;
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
  const active = board(), pending = new Map();
  let host, sender, offered = false, number = 0, last = 0, tick = performance.now();
  // No retroceder si se ajusta el reloj del equipo.
  function time() {
    const stamp = performance.now();
    last = Math.max(Date.now(), last + stamp - tick); tick = stamp;
    return Math.floor(last);
  }
  function drop(id) {
    pending.get(id)?.button.remove(); pending.delete(id);
  }
  function render() {
    const now = time(), row = active.read(now);
    const guest = net.id !== 'ik' && peers.has(host) && !net.host;
    offer.hidden = !guest;
    note.textContent = guest ? (offered ? t('Proef verzonden','Muestra enviada') : t('De host kiest de zender','El anfitrión elige al emisor')) :
      net.host && peers.size ? t('Kies één proef per keer','Elige un emisor por muestra') : '';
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
    host = net.hostId; sender = null; offered = false;
    active.clear(time()); pending.clear(); choices.replaceChildren(); render();
  }
  function lost(id) {
    drop(id);
    if (sender === id) {
      active.clear(time()); sender = null;
      if (net.host) net.send('tunal:clear',null);
    }
    render();
  }
  offer.onclick = () => {
    if (!net.host && peers.has(host)) offered = net.direct(host,'tunal:offer',sample(Date.now()));
    render();
  };
  bus.on('net:msg', ({from,type,data}) => {
    if (!type.startsWith('tunal:') || !peers.has(from)) return;
    const now = time();
    if (net.host && type === 'tunal:offer') {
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
          net.send('tunal:show',data);
        }
        render();
      };
    } else if (!net.host && from === host) {
      if (type === 'tunal:show') active.receive(data,now);
      if (type === 'tunal:clear' && data === null) active.clear(now);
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
    if (performance.now() < next) return;
    next = performance.now()+100;
    if (box.open || pending.size) render();
  };
}
