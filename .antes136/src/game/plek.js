import { ORIGIN } from '../world.js';
const KX = 108680,
  KZ = -110630;
const modes = ['voet', 'auto', 'scooter', 'motor', 'golfkar', 'taxi', 'suv', 'pickup', 'golfkar-lang'];

export function readSpot(q) {
  if (!q.has('plek')) return null;
  const value = q.get('plek');
  const [lat, lon] = value.split(',').map(Number);
  const direction = Number(q.get('kijk'));
  const yaw = Number.isFinite(direction) ? (-(direction % 360) * Math.PI) / 180 : 0;
  const vehicle = modes.includes(q.get('stand')) ? q.get('stand') : 'voet';
  if (!/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(value) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return { invalid: true, yaw, vehicle };
  return {
    x: (lon - ORIGIN.lon) * KX,
    z: (lat - ORIGIN.lat) * KZ,
    yaw,
    vehicle,
  };
}

export function spotURL(p, base = location.href) {
  const url = new URL(base);
  const lat = (ORIGIN.lat + p.z / KZ).toFixed(5),
    lon = (ORIGIN.lon + p.x / KX).toFixed(5);
  const angle = ((Math.round((-p.yaw * 180) / Math.PI) % 360) + 360) % 360;
  url.hash = '';
  url.search = `?plek=${lat},${lon}&kijk=${angle}&stand=${p.mode === 'voertuig' ? p.vehicle : 'voet'}`;
  return url.href;
}
export function invitation(base, hash) {
  const url = new URL(base);
  for (const key of ['plek', 'kijk', 'stand']) url.searchParams.delete(key);
  url.hash = hash;
  return url.href;
}

export function locate(ctx, space, q) {
  const { player: p, bus, world } = ctx;
  const dest = readSpot(q);
  if (dest && !location.hash) {
    const invalid = dest.invalid || !world.onLand(dest.x, dest.z) || !space.free(dest);
    const pose = invalid ? space.nearest(dest.invalid ? { ...p, vehicle: dest.vehicle } : dest) : dest;
    if (pose) {
      bus.emit('vehicle', { vehicle: dest.vehicle ?? 'voet' });
      const facing = { ...pose, yaw: dest.yaw ?? pose.yaw, vehicle: dest.vehicle ?? 'voet' };
      bus.emit('teleport', space.free(facing) ? facing : pose);
    }
    ctx.spot = { invalid };
  }
  let last = performance.now(),
    x = p.x,
    z = p.z;
  return () => {
    if (location.hash || p.busy || performance.now() - last < 3000 || Math.hypot(x - p.x, z - p.z) < 10) return;
    const url = new URL(spotURL(p));
    for (const [k, v] of q) if (!url.searchParams.has(k)) url.searchParams.set(k, v);
    history.replaceState(history.state, '', url.href.replace('%2C', ','));
    x = p.x;
    z = p.z;
    last = performance.now();
  };
}