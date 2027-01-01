import { joinRoom, getRelaySockets } from 'trystero';
import { accept, interval, packPose, readPose, sample } from './pose.js';
import { allow, leader, valid, syncClock } from './protocol.js';

const base = new Map([['suv', 'auto'], ['pickup', 'auto'], ['golfkar-lang', 'golfkar']]);
const limit = 12 * 1024;
const encoder = new TextEncoder();
const now = () => performance.now();

export function connect(ctx, hash, name, turn, blocked, status) {
  const params = new URLSearchParams(hash.slice(1));
  const room = joinRoom({ appId: 'meneerkrabs/quyca/v1', password: params.get('sleutel'),
    maxUsers: 20, maxReceiveBytes: limit, turnConfig: turn, identity: 'local' }, params.get('wereld'));
  const channel = room.makeAction('quyca1');
  const links = new Map(), started = now();
  let self, closed = false, start = Date.now(), lastTick = started, lastWorld = -Infinity, problem;
  const net = ctx.net;
  function elect(t) {
    const next = leader(self, start, links, t);
    const changed = next !== net.hostId, wasHost = net.host;
    net.hostId = next;
    net.host = next === self;
    if (changed) ctx.bus.emit('net:leader', next);
    if (net.host === wasHost) return;
    ctx.bus.emit('net:host', { host: net.host });
  }
  function remove(id) {
    if (closed) return;
    links.delete(id); ctx.peers.delete(id); elect(now());
    ctx.bus.emit('net:lost', id);
  }
  room.onError(({code}) => {
    if (code !== 'relay-failed') problem = code;
  });
  room.onUserJoin(({userId}) => {
    if (closed || blocked.has(userId) || links.size >= 19) return;
    links.set(userId, { q: [], sent: -Infinity, seen: now(), meter: {} });
    problem = null;
  });
  room.onUserLeave(({userId}) => remove(userId));
  channel.onReceive(({userId, byteLength, metadata}) => {
    const link = links.get(userId);
    return !!link && !closed && metadata == null && byteLength <= limit && allow(link.meter, now(), byteLength);
  });
  channel.onMessage((raw, {userId}) => {
    const link = links.get(userId), t = now();
    if (!link || closed || typeof raw !== 'string' || raw.length > limit) return;
    let a;
    try { a = JSON.parse(raw); } catch { return; }
    if (!valid(a)) return;
    const [kind, x, y, z, mode, label, epoch] = a;
    if (kind === 'p') {
      if (link.start && (epoch < link.start || label !== link.q[0].name)) return;
      if (!accept(link.q, { ...readPose(x), speed: y, vehicle: base.get(link.model) === z ? link.model : z, mode, name: label, t })) return;
      link.seen = t; link.start = epoch; elect(t);
    } else if (kind === 'm' && x === 'drive:version') link.extended = y === 2;
    else if (kind === 'm' && x === 'traffic:version') link.traffic = y === 1;
    else if (kind === 'm' && x === 'night:version') link.night = y === 1;
    else if (kind === 'm' && x === 'drive:model') link.model = base.has(y) ? y : null;
    else if (link.start && t-link.seen < 4500) {
      if (kind === 'm') ctx.bus.emit('net:msg', { from: userId, type: x, data: y });
      if (kind === 'w' && net.hostId === userId) {
        const w = ctx.weather;
        syncClock(ctx,x);
        [w.rain,w.cloud,w.wind,w.windDir,w.wet,w.live,w.fog,w.storm] = y;
        if (z !== null) ctx.life?.apply?.(z);
      }
    }
  });
  function send(a, target = [...links.keys()]) {
    if (closed || !target.length || !valid(a)) return false;
    const raw = JSON.stringify(a);
    if (encoder.encode(raw).length > limit) return false;
    channel.send(raw, {target}).catch(() => { problem = 'peer-error'; });
    return true;
  }
  function report(t) {
    if (!navigator.onLine) return status('offline');
    if (problem === 'room-full') return status(links.size ? 'ok' : problem);
    if (t-started > 8000 && !Object.values(getRelaySockets()).some(s => s.readyState === 1)) return status('relay');
    if (problem && (!ctx.peers.size || problem === 'peer-connect-failed')) return status(problem);
    status(ctx.peers.size ? 'ok' : t-started > 25000 ? 'waiting' : 'search');
  }
  function update() {
    if (closed || !self) return;
    const t = now();
    // Een hervatte tab sluit achteraan aan en verdringt de nieuwe host niet.
    // Reken ook met de laatste (maximaal één seconde oude) stilstandsmelding.
    if (t-lastTick > 3200) start = Math.max(Date.now(), start+1);
    lastTick = t;
    // El pasajero comparte la carrocería del conductor. Los clientes antiguos ya conocen buszit.
    const targets = [], p = ctx.driver ? {...ctx.player,vehicle:'bus',mode:'buszit'} : ctx.player;
    for (const [id, link] of links) {
      if (t-link.seen > 4500) {
        if (ctx.peers.delete(id)) ctx.bus.emit('net:lost',id);
      }
      else if (link.q.length) ctx.peers.set(id, {...sample(link.q, t),extended:!!link.extended});
      if (t-link.sent >= interval(p,link.last,link.q.at(-1))) {
        if (!link.last) {
          send(['m','drive:version',2],[id]);
          send(['m','night:version',1],[id]);
          send(['m','traffic:version',1],[id]);
        }
        // La pose básica sigue siendo legible para clientes anteriores.
        if (link.last?.vehicle !== p.vehicle && (base.has(p.vehicle) || base.has(link.last?.vehicle)))
          send(['m', 'drive:model', p.vehicle], [id]);
        link.sent = t; link.last = { ...p }; targets.push(id);
      }
    }
    elect(t); report(t);
    if (targets.length) send(['p',packPose(p),Math.round(p.speed*10)/10,base.get(p.vehicle) ?? p.vehicle,p.mode,name,start],targets);
    if (net.host && links.size && t-lastWorld >= 490) {
      lastWorld = t;
      const c = ctx.clock, w = ctx.weather;
      const a = ['w',[c.hours,c.day,c.rate],[w.rain,w.cloud,w.wind,w.windDir,w.wet,w.live,w.fog ?? 0,w.storm ?? false],ctx.life?.snapshot?.() ?? null];
      const full = [], current = [], modern = [], legacy = [];
      for (const [id,link] of links) (link.extended ? (link.night ? (link.traffic ? full : current) : modern) : legacy).push(id);
      for (const group of [full,current,modern,legacy]) {
        if (!group.length) continue;
        a[1] = [c.hours,c.day,c.rate];
        const m = net.morning;
        if ((group === full || group === current) && m && (c.day > m.day || (c.day === m.day && c.hours >= m.hours)))
          a[1].push(m);
        if (group !== full && a[3]) a[3] = a[3].map(row => row.slice(0,group === legacy ? 7 : 8));
        if (!send(a,group) && a[3] !== null) send([...a.slice(0,3), null],group);
      }
    }
  }
  room.getSelf().then(({userId}) => {
    if (!closed) {
      self = net.id = userId;
      net.send = (type,data) => send(['m',type,data]);
      net.direct = (id,type,data) => links.has(id) && send(['m',type,data],[id]);
      elect(now());
    }
  }).catch(() => { if (!closed) status('offline'); });
  return {
    update,
    block(id) { blocked.add(id); remove(id); },
    async leave() {
      closed = true; delete net.direct; delete net.morning; links.clear(); ctx.peers.clear();
      net.send = () => false; self = net.id = 'ik'; elect(now());
      await room.leave();
    },
    ...(ctx.test ? { room, channel } : {}),
  };
}