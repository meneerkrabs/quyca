// Positie van een speler, compact en gecontroleerd: gegevens van andere spelers zijn nooit te vertrouwen.
const LIMIT = 15000;
const fin = (v, max) => Number.isFinite(v) && Math.abs(v) <= max;

export const packPose = ({ x, y, z, yaw }) =>
  [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100, Math.round((yaw % (2 * Math.PI)) * 1000) / 1000];

export function readPose(p) {
  if (!Array.isArray(p) || p.length !== 4) return null;
  const [x, y, z, yaw] = p;
  if (!fin(x, LIMIT) || !fin(y, 1000) || !fin(z, LIMIT) || !fin(yaw, 7)) return null;
  return { x, y, z, yaw };
}

export function interval(p, last, remote) {
  if (last && ['x','y','z','yaw','vehicle','mode','speed'].every(k => p[k] === last[k])) return 950;
  return remote && Math.hypot(remote.x - p.x, remote.z - p.z) > 400 ? 330 : 80;
}

export function accept(q, p) {
  // Vergelijk ook met oudere monsters zodat de speling niet per pakket optelt.
  for (const a of q) {
    if (Math.hypot(a.x-p.x, a.y-p.y, a.z-p.z) > 5 + .08 * (p.t-a.t)) return false;
  }
  q.push(p);
  if (q.length > 16) q.shift();
  return true;
}

export function sample(q, now) {
  const t = now - 150;
  if (q.length < 2 || t <= q[0].t) return q[0];
  let i = 1;
  while (i < q.length - 1 && q[i].t < t) i++;
  const a = q[i-1], b = q[i], dt = b.t - a.t;
  if (dt < 10) return b;
  const f = Math.min((t-a.t)/dt, 1 + Math.min(1,100/dt));
  const d = b.yaw - a.yaw;
  return { ...b, x: a.x + f*(b.x-a.x), y: a.y + f*(b.y-a.y), z: a.z + f*(b.z-a.z),
    yaw: a.yaw + f*Math.atan2(Math.sin(d), Math.cos(d)) };
}
