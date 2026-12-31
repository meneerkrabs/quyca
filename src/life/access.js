export function model(c) {
  if (c.kind === 'auto') return ['auto','suv','auto','pickup'][c.id % 4];
  if (c.kind === 'golfkar' && c.id % 2) return 'golfkar-lang';
  return c.kind;
}

export function available(c, p) {
  return p?.mode === 'voet' && !p.busy && c.type >= 0 && c.type < 9 && !c.fall &&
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

// Solo el anfitrión retira la fila. El resto espera el recibo, incluso quien lo pidió.
export function access(ctx, cars, remove) {
  const { net, bus, player, dynamic } = ctx;
  const drivers = [];
  let pickup, pending, serial = 0;
  function grant(data) {
    const { id, to, vehicle, x, z, yaw, token, report } = data;
    const i = cars.findIndex(c => c.id === id);
    if (i < 0 || cars[i].type === 9 || model(cars[i]) !== vehicle || ![x,z,yaw].every(Number.isFinite) ||
        Math.hypot(cars[i].x-x,cars[i].z-z) > 6) return;
    const { dx, dz } = cars[i];
    remove(i);
    if (!data.taxi) drivers.push({ id:'salida:'+id, x:x+dz, z:z-dx, dx:dz, dz:-dx, vx:1.5*dz, vz:-1.5*dx, kind:'mens', time:6 });
    if (to !== net.id || pending?.token !== token || pending?.id !== id) return;
    pending = null;
    if (data.taxi) return pickup?.();
    if (ctx.drive.start('theft', {x,z,yaw,vehicle}) && report) bus.emit('police:theft');
  }
  function decide(from, { id, host, token, taxi }) {
    if (!net.host || host !== net.id || !Number.isSafeInteger(token)) return;
    const c = cars.find(o => o.id === id);
    if (!c || !available(c, from === net.id ? player : ctx.peers.get(from))) return;
    const data = { id, token, to:from, x:c.x, z:c.z, yaw:Math.atan2(-c.dx,-c.dz), vehicle:model(c),
      taxi:taxi === true && c.kind === 'taxi', report:witness(c,dynamic.values(),ctx.drive.space.wall) };
    grant(data);
    net.send('drive:taken',data);
  }
  bus.on('net:msg', ({from,type,data}) => {
    if (!data) return;
    if (type === 'drive:take') decide(from,data);
    if (type === 'drive:taken' && !net.host && from === net.hostId) grant(data);
  });
  function take(c, onTaxi) {
    if (!available(c,player) || ctx.drive.source || ctx.report) return;
    pickup = onTaxi;
    pending = { taxi:!!onTaxi, id:c.id, token:++serial, host:net.host ? net.id : net.hostId };
    if (net.host) decide(net.id,pending);
    else net.send('drive:take',pending);
  }
  function walk(dt) {
    for (let i = drivers.length-1; i >= 0; i--) {
      const a = drivers[i];
      if ((a.time -= dt) <= 0) { drivers.splice(i,1); continue; }
      const x = a.x+a.vx*dt, z = a.z+a.vz*dt;
      if (ctx.drive.space.wall(x,z,.3)) { a.vx = a.vz = 0; continue; }
      a.x = x; a.z = z;
    }
  }
  return { drivers, walk, take };
}
