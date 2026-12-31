export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function chart(bytes) {
  if (bytes.length !== 4 + 768 * 1024 || new TextDecoder().decode(bytes.subarray(0, 4)) !== 'QW1\0')
    throw Error('diepte.bin');
  bytes = bytes.subarray(4);
  const get = (i, j) => bytes[clamp(i, 0, 767) + 768 * clamp(j, 0, 1023)];
  return {
    habitat: (x, z) => get(Math.floor(x / 16 + 384), Math.floor(z / 16 + 512)) >> 6,
    depth(x, z) {
      const u = x / 16 + 383.5,
        v = z / 16 + 511.5,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j;
      return (
        ((get(i, j) & 63) * (1 - a) + (get(i + 1, j) & 63) * a) * (1 - b) +
        ((get(i, j + 1) & 63) * (1 - a) + (get(i + 1, j + 1) & 63) * a) * b
      );
    },
  };
}
// Versnelde spelwaarden, geen duiktabel.
export const dive = () => ({ depth: 0, air: 200, peak: 0, rate: 0, stop: 0, rescue: false, started: false });
export function breathe(d, dt, axis, bottom) {
  const before = d.depth;
  if (before > 0) d.air = Math.max(0, d.air - dt * (0.55 + before * 0.06));
  if (!d.air) d.rescue = true;
  let next = before + (d.rescue ? -1.25 : axis > 0 ? 2 : axis < 0 ? -1 : 0) * dt;
  if (d.peak >= 12 && d.stop > 0 && next <= 5) {
    next = 5;
    d.stop = Math.max(0, d.stop - dt);
  }
  d.depth = clamp(next, 0, Math.max(0.35, Math.min(bottom - 0.65, 38)));
  if (d.depth >= 12 && d.peak < 12) d.stop = 6;
  d.peak = Math.max(d.depth, d.peak);
  d.started ||= d.depth > 0;
  d.rate = dt ? (before - d.depth) / dt : 0;
}
// Conservatieve spelgrens, geen juridische gebiedskaart.
export const bay = (x, z) => x > 350 && x < 4450 && z < -350 && z > -5900;
export const closed = (k, m) =>
  ['parrot', 'turtle', 'shark'].includes(k) ||
  (k === 'conch' && m >= 6 && m <= 10) ||
  (['lobster', 'crab'].includes(k) && m >= 4 && m <= 7);
export function cast(id, rod, depth, hour, x, month, rng = Math.random) {
  const pool = [
    depth > 10 ? 'snapper' : 'grunt',
    hour >= 18 || hour < 6 ? 'snapper' : x < 0 ? 'jack' : 'grunt',
    rod ? 'jack' : 'grunt',
    'parrot',
    'turtle',
    'shark',
  ];
  const kind = pool[Math.floor(rng() * pool.length)];
  return {
    id,
    rod,
    kind,
    protected: closed(kind, month),
    phase: 'wait',
    time: 2 + 4 * rng(),
    tension: 0.32,
    progress: 0,
    amount: rod ? 8500 : 5500,
  };
}
export function line(f, dt, pull) {
  f.time -= dt;
  if (f.phase === 'wait' && f.time <= 0) {
    f.phase = 'bite';
    f.time = 1.8;
  } else if (f.phase === 'bite') {
    if (f.time <= 0) f.phase = 'lost';
    else if (pull && !f.held) f.phase = 'fight';
  } else if (f.phase === 'fight') {
    f.tension += dt * ((pull ? (f.rod ? 0.44 : 0.61) : -0.39) + 0.23 * Math.sin(5 * f.time));
    if (f.tension <= 0 || f.tension >= 1) f.phase = 'lost';
    else if (pull && f.tension > 0.23 && f.tension < 0.82) f.progress += dt * 0.36;
    if (f.progress >= 1) f.phase = 'caught';
  }
  f.held = pull;
}
export function settle(f, sell, earn) {
  if (f.phase !== 'caught' || (sell && f.protected)) return false;
  f.phase = 'done';
  if (sell) earn({ id: f.id, amount: f.amount, reason: f.kind });
  return true;
}
export function nearby(world, p, land, min = 0, accept = () => true) {
  for (let r = min; r <= 600; r += r < 48 ? 3 : 12)
    for (let i = 0; i < 32; i++) {
      const x = p.x + r * Math.sin((i * Math.PI) / 16),
        z = p.z + r * Math.cos((i * Math.PI) / 16);
      if (world.onLand(x, z) === land && accept(x, z)) return { x, z };
    }
}
// Lokale reliefdetails bij de duikboei vervagen naar de regionale diepte.
export function profile(sea, origin, name = '') {
  const wall = /Wall|Cantil/.test(name),
    wreck = name === 'Barco Hundido';
  const type = wall
    ? 'wall'
    : wreck
      ? 'wreck'
      : /Esponjas/.test(name)
        ? 'sponge'
        : /Tortuga/.test(name)
          ? 'grass'
          : /Palacio/.test(name)
            ? 'arches'
            : /Dedos/.test(name)
              ? 'pillars'
              : 'reef';
  function bottom(x, z) {
    const u = x - origin.x,
      v = z - origin.z,
      r = Math.hypot(u, v),
      h = sea.depth(x, z);
    const local = wall
      ? 22 + 15 * Math.tanh((u + 4 + 0.8 * Math.sin(v * 0.4)) / 1.6)
      : wreck
        ? 16
        : type === 'grass'
          ? 7
          : name
            ? clamp(h, 10, 25)
            : clamp(h, 3.8, 6);
    return Math.max(
      1,
      h +
        (local - h) * clamp((75 - r) / 46, 0, 1) +
        0.22 * Math.sin(x * 0.9) * Math.cos(z * 0.6) +
        0.29 * Math.cos(z * 0.32 + x * 0.37),
    );
  }
  return { type, bottom };
}
export function navigable(sea, x, z) {
  const depth = sea.depth(x, z);
  return depth > 1.55 && !(sea.habitat(x, z) === 3 && depth < 3.5);
}
