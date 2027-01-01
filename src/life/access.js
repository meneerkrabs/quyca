export function model(c) {
  if (c.kind === 'auto') return ['auto','suv','auto','pickup'][c.id % 4];
  if (c.kind === 'golfkar' && c.id % 2) return 'golfkar-lang';
  return c.kind;
}

export function available(c, p) {
  return p?.mode === 'voet' && !p.busy && !c.reserved && !c.pass && c.type >= 0 && c.type < 9 && !c.fall &&
    Math.abs(c.speed ?? Math.hypot(c.vx,c.vz)) <= 1 && Math.hypot(c.x-p.x,c.z-p.z) <= 4.5;
}

export function witness(c, actors, wall) {
  for (const a of actors) {
    if (a.kind !== 'mens') continue;
    const dx = a.x-c.x, dz = a.z-c.z, d = Math.hypot(dx,dz);
    if (d > 24) continue;
    let clear = true;
    for (let i = .2; i < d; i += .4) {
      if (wall(c.x+dx*i/d,c.z+dz*i/d,.21)) { clear = false; break; }
    }
    if (clear) return true;
  }
  return false;
}

// La oferta solo sale cuando las posibles sucesoras ya conocen la reserva.
const same = (a,b) => a && a.host===b.host && a.to===b.to && a.id===b.id && a.token===b.token && a.taxi===b.taxi;
export function access(ctx, cars, remove) {
  const { bus, player, dynamic } = ctx;
  // El préstamo local no necesita confirmaciones ni comparte identificadores.
  const net = ctx.localTraffic ? {host:true,id:'local',send(){}} : ctx.net;
  const peers = ctx.localTraffic ? new Map() : ctx.peers;
  const drivers = [], holds = new Map(), done = new Map(), last = new Map();
  const receipts = new Map();
  const host = () => net.host ? net.id : net.hostId;
  let pending, leader = host(), serial = crypto.getRandomValues(new Uint32Array(1))[0];
  function release(d) {
    const h = holds.get(d.id);
    if (!same(h?.data,d)) return;
    h.car.reserved = false;
    holds.delete(d.id);
  }
  function finish(d) {
    if (done.has(d.id)) return;
    release(d);
    done.set(d.id,d);
    const i = cars.findIndex(c=>c.id===d.id);
    if (i < 0) return;
    const {dx,dz} = cars[i], {id,x,z} = d;
    remove(i);
    if (!d.taxi) drivers.push({id:'salida:'+id,x:x+dz,z:z-dx,dx:dz,dz:-dx,vx:1.5*dz,vz:-1.5*dx,kind:'mens',time:6});
  }
  function confirm(d) {
    finish(d);
    if (net.host) net.send('drive:done',d);
    else {
      receipts.set(d.id,{data:d,next:performance.now()+750,until:performance.now()+5500});
      net.send('drive:confirm',d);
    }
  }
  function board(d) {
    if (!same(pending?.data,d)) return;
    const {until,pickup} = pending;
    pending = null;
    const c = holds.get(d.id)?.car;
    if (performance.now() < until && c && !ctx.report && !ctx.drive.source &&
        available({...c,reserved:false},player) && (d.taxi ? pickup() : ctx.drive.start('theft',d))) {
      confirm(d);
      if (d.report && !d.taxi) bus.emit('police:theft');
    } else {
      release(d);
      net.send('drive:cancel',d);
    }
  }
  function offer(h) {
    if (h.wait.size || h.offered || performance.now() >= h.until) return;
    h.offered = true;
    if (h.data.to === net.id) board(h.data);
    else net.send('drive:offer',h.data);
  }
  function hold(c,data) {
    c.reserved = true;
    c.speed = c.vx = c.vz = 0;
    const h = {car:c,data,until:performance.now()+6000};
    holds.set(c.id,h);
    return h;
  }
  function decide(from,d) {
    if (!net.host || d.host !== net.id || d.to !== from || last.get(from) >= d.token) return;
    last.set(from,d.token);
    const c = cars.find(o=>o.id===d.id);
    if (!c || done.has(d.id) || (d.taxi && c.kind!=='taxi') || !available(c,from===net.id ? player : peers.get(from)) ||
        [...holds.values()].some(h=>h.data.to===from)) {
      if (from===net.id) pending=null;
      else net.send('drive:deny',d);
      return;
    }
    const data = {id:c.id,host:net.id,to:from,token:d.token,taxi:d.taxi,x:c.x,z:c.z,yaw:Math.atan2(-c.dx,-c.dz),vehicle:model(c),
      report:!d.taxi && witness(c,dynamic.values(),ctx.drive.space.wall)};
    const h = hold(c,data);
    h.wait = new Set([...peers.keys()].filter(id=>peers.get(id).extended!==false));
    if (from!==net.id) h.wait.add(from);
    if (h.wait.size) net.send('drive:hold',data);
    offer(h);
  }
  if (!ctx.localTraffic) bus.on('net:msg', ({from,type,data:d}) => {
    if (!d || !Number.isSafeInteger(d.id) || !Number.isSafeInteger(d.token) || typeof d.taxi!=='boolean' ||
        typeof d.host!=='string' || typeof d.to!=='string') return;
    if (type==='drive:reserve') return decide(from,d);
    if (type==='drive:deny' && from===host() && same(pending?.data,d)) pending=null;
    const h = holds.get(d.id);
    if (type==='drive:hold' && !net.host && from===host() && from===d.host) {
      const c = cars.find(o=>o.id===d.id);
      if (!c || c.type===9 || model(c)!==d.vehicle || (d.taxi && c.kind!=='taxi') || typeof d.report!=='boolean' ||
          ![d.x,d.z,d.yaw].every(Number.isFinite) || Math.hypot(c.x-d.x,c.z-d.z)>6 ||
          (h && !same(h.data,d)) || (d.to===net.id && !same(pending?.data,d))) return;
      if (!h) hold(c,d);
      net.send('drive:ready',d);
      return;
    }
    if (same(done.get(d.id),d)) {
      if (type==='drive:done' && from===host()) receipts.delete(d.id);
      if (type==='drive:confirm' && from===d.to && net.host) net.send('drive:done',done.get(d.id));
      return;
    }
    if (!same(h?.data,d)) return;
    if (type==='drive:cancel' && from===d.to) release(d);
    if (type==='drive:confirm' && from===d.to) {
      finish(h.data);
      if (net.host) net.send('drive:done',h.data);
    }
    if (type==='drive:done' && from===host()) finish(h.data);
    if (d.host!==host() || performance.now()>=h.until) return;
    if (type==='drive:ready' && net.host && h.wait?.delete(from)) offer(h);
    if (type==='drive:offer' && from===d.host) board(h.data);
  });
  function take(c,pickup) {
    if (pending || !available(c,player) || ctx.drive.source || ctx.report) return;
    const data = {taxi:!!pickup,id:c.id,token:++serial,host:host(),to:net.id};
    pending = {data,pickup,until:performance.now()+4000};
    if (net.host) decide(net.id,data);
    else net.send('drive:reserve',data);
  }
  function walk(dt) {
    const now = performance.now();
    if (leader !== host()) {
      leader = host();
      for (const d of done.values()) if (d.to===net.id) net.send('drive:confirm',d);
    }
    for (const [id,r] of receipts) {
      if (now>=r.until || net.host) receipts.delete(id);
      else if (now>=r.next) {
        r.next=now+750;
        net.send('drive:confirm',r.data);
      }
    }
    if (pending && (now>=pending.until || pending.data.host!==leader)) {
      net.send('drive:cancel',pending.data);
      release(pending.data);
      pending=null;
    }
    for (const {data,until,offered} of holds.values()) {
      // Los demás esperan 3 s más la decisión del anfitrión, por si toman el relevo.
      if (now<until+(net.host ? 0 : 3000) && !(net.host && data.to!==net.id && !peers.has(data.to))) continue;
      // Tras la oferta, o si reservó otro anfitrión, alguien pudo subir: se retira y nunca se entrega de nuevo.
      if (net.host && (offered || data.host!==net.id)) { finish(data); net.send('drive:done',data); }
      else release(data);
    }
    for (let i = drivers.length-1; i >= 0; i--) {
      const a = drivers[i];
      if ((a.time -= dt) <= 0) { drivers.splice(i,1); continue; }
      const x = a.x+a.vx*dt, z = a.z+a.vz*dt;
      if (ctx.drive.space.wall(x,z,.3)) { a.vx = a.vz = 0; continue; }
      a.x = x; a.z = z;
    }
  }
  return { drivers, walk, take, done };
}