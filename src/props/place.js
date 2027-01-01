import { inside } from '../world.js';
import { centro } from '../buildings/style.js';
import { randomSource } from '../nature/forest.js';
import { smoothLine } from '../roads/geometry.js';

const cell = (x) => Math.floor(x / 24);
function distance(x, z, [a, b], [c, d]) {
  const u = c - a,
    v = d - b,
    t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
  return (x - a - u * t) ** 2 + (z - b - v * t) ** 2;
}
// Indexeer zowel de bronlijnen als de vloeiende bochten uit roads.
export function clearance(world, trunks = [], lamps = [], reserved = []) {
  const grid = new Map(),
    rows = new Map();
  function index(points, r, item) {
    let l = Infinity,
      h = -Infinity,
      t = l,
      b = h;
    for (const [x, z] of points) {
      l = Math.min(l, x);
      h = Math.max(h, x);
      t = Math.min(t, z);
      b = Math.max(b, z);
    }
    if (item.ring) {
      item.left = l;
      item.right = h;
      item.top = t;
      item.bottom = b;
    }
    for (let i = cell(l - r); i <= cell(h + r); i++)
      for (let j = cell(t - r); j <= cell(b + r); j++) {
        const k = i * 65536 + j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(item);
      }
  }
  function reserve(p) {
    const { x, z, r } = p,
      pad = r + 5;
    for (let i = cell(x - pad); i <= cell(x + pad); i++)
      for (let j = cell(z - pad); j <= cell(z + pad); j++) {
        const k = i * 65536 + j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(p);
      }
  }
  for (const p of trunks) reserve(p);
  for (const p of lamps) reserve({ ...p, r: 3 });
  // Zonas reservadas del juego (ctx.reserved: { x, z, r }), como la cancha de fútbol: sin accesorios dentro.
  for (const p of reserved) reserve(p);
  const seen = new Set(),
    fixed = new Set();
  for (const { line } of world.roads)
    for (const p of line) {
      const k = p.join();
      if (seen.has(k)) fixed.add(k);
      seen.add(k);
    }
  for (const { line, width, kind, name } of world.roads) {
    const smooth = smoothLine(line, fixed);
    for (const points of smooth.length === line.length && smooth.every((p, i) => p === line[i])
      ? [line]
      : [line, smooth])
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          r = width / 2 + (kind === 'runway' ? 10 : name?.includes('Circunvalar') ? 1 : 0.25);
        index([a, b], r + 5, { a, b, r });
      }
  }
  for (const { ring } of world.buildings) index(ring, 5, { ring, building: true });
  for (const { ring, kind } of world.areas)
    if (/^(aeroway=|natural=(water|wetland)|leisure=(swimming_pool|pitch))/.test(kind)) index(ring, 5, { ring });
  for (const ring of world.land) {
    let a = ring.at(-1);
    for (const b of ring) {
      const edge = { a, b, r: 0 };
      index([a, b], 14, edge);
      for (let j = cell(Math.min(a[1], b[1])); j <= cell(Math.max(a[1], b[1])); j++) {
        if (!rows.has(j)) rows.set(j, []);
        rows.get(j).push(edge);
      }
      a = b;
    }
  }
  function clear(x, z, r, water = false, wire = false) {
    for (const p of grid.get(cell(x) * 65536 + cell(z)) || []) {
      if (wire && !p.building) continue;
      if (p.ring) {
        if (x + r < p.left || x - r > p.right || z + r < p.top || z - r > p.bottom) continue;
        if (inside(x, z, p.ring)) return false;
        let a = p.ring.at(-1);
        for (const b of p.ring) {
          if (distance(x, z, a, b) < r * r) return false;
          a = b;
        }
      } else if (water && p.r === 0 && p.a && distance(x, z, p.a, p.b) < 196) return false;
      else if ((p.a ? distance(x, z, p.a, p.b) : (p.x - x) ** 2 + (p.z - z) ** 2) < (r + p.r) ** 2) return false;
    }
    if (wire) return true;
    let land = false;
    for (const {
      a: [a, b],
      b: [c, d],
    } of rows.get(cell(z)) || [])
      if (b > z !== d > z && x < a + ((c - a) * (z - b)) / (d - b)) land = !land;
    return water ? !land : land && world.height(x, z) > 0.12;
  }
  return { clear, reserve };
}
const radius = {
  fruit: 1.6,
  coco: 1.6,
  cart: 1.52,
  cafe: 1.85,
  board: 0.65,
  pot: 0.57,
  bench: 1.1,
  bin: 0.46,
  bike: 1.2,
  crate: 0.8,
  pole: 0.95,
  fence: 1.6,
  wall: 1.6,
  laundry: 2,
  hammock: 2,
  shade: 2.2,
  tent: 2.4,
  volley: 4.2,
  surf: 1.5,
  towel: 1.45,
  canoe: 2.1,
  boat: 2.55,
  pier: 2.65,
  net: 1.3,
};
const solid = { fruit: 1, coco: 1, cart: 0.8, pole: 0.18, boat: 1, canoe: 0.6, wall: 0.85, pier: 1, tent: 1 };
export function place(world, trunks = [], lamps = [], reserved = []) {
  const { clear, reserve } = clearance(world, trunks, lamps, reserved),
    random = randomSource(),
    items = [];
  const pick = (list) => list[Math.floor(random() * list.length)];
  function add(kind, x, z, yaw, water = false) {
    const r = radius[kind] ?? 0.56;
    if (!clear(x, z, r, water)) return;
    const y = water ? 0 : world.height(x, z);
    if (!water)
      for (const d of [-r, r])
        if (Math.abs(world.height(x + d, z) - y) > 0.26 || Math.abs(world.height(x, z + d) - y) > 0.26) return;
    const item = {
      kind,
      x,
      y,
      z,
      yaw,
      r,
      water,
      solid: solid[kind] ?? (kind.startsWith('sign') ? 0.07 : 0),
      estimated: true,
      d: Infinity,
    };
    reserve(item);
    items.push(item);
    return item;
  }
  // Zoek de oever bij het OSM-punt, niet de vaak buitengaats gelegen marker zelf.
  for (const m of world.places.filter((p) => p.kind === 'leisure=marina')) {
    let dock;
    for (let d = 0; d <= 85 && !dock; d += 3)
      for (let i = 0; i < 16 && !dock; i++) {
        const a = (i * Math.PI) / 8,
          x = m.x + d * Math.sin(a),
          z = m.z + d * Math.cos(a);
        if (!clear(x, z, radius.pier)) continue;
        for (let j = 0; j < 16 && !dock; j++) {
          const yaw = (j * Math.PI) / 8,
            u = Math.sin(yaw),
            v = Math.cos(yaw);
          for (let l = 17; l <= 21; l += 2) {
            if (!clear(x + l * u, z + l * v, radius.boat, true)) continue;
            dock = add('pier', x, z, yaw);
            if (!dock) break;
            dock.moored = [
              add('boat', x + l * u, z + l * v, yaw + Math.PI / 2, true),
              add('boat', x + l * u + 6 * v, z + l * v - 6 * u, yaw + 1.45, true),
            ].filter(Boolean);
            add('net', x - 4 * v, z + 4 * u, yaw);
            break;
          }
        }
      }
  }
  for (const { kind, ring } of world.areas)
    if (kind === 'natural=beach') {
      const xs = ring.map((p) => p[0]),
        zs = ring.map((p) => p[1]),
        right = Math.max(...xs),
        bottom = Math.max(...zs);
      for (let z = Math.min(...zs); z < bottom; z += 10)
        for (let x = Math.min(...xs); x < right; x += 10) {
          const a = x + random() * 5,
            b = z + random() * 5;
          if (inside(a, b, ring))
            add(
              pick(['shade', 'shade', 'shade', 'towel', 'tent', 'volley', 'surf', 'canoe', 'boat', 'towel']),
              a,
              b,
              (b < -4800 ? Math.PI : Math.PI / 2) + random() * 0.45 - 0.2,
            );
        }
    }
  // Lokale accenten langs de oostelijke stoep in Centro en de woonerven
  // aan de wegen bij San Luis en La Loma. Geen uitzondering op de vrije ruimte.
  for (const [kind, x, z, yaw] of [
    ['fruit', 1879, -4752, -1.2],
    ['laundry', 710, 1042, 2],
    ['hammock', -158, -2478, 2],
  ]) {
    let made;
    for (let d = 0; d < 14 && !made; d += 1.5)
      for (let i = 0; i < 12 && !made; i++)
        made = add(kind, x + d * Math.cos(i * 0.524), z + d * Math.sin(i * 0.524), yaw);
  }
  const shops = ['fruit', 'cart', 'coco', 'cafe', 'cafe', 'board', 'bench', 'pot', 'bike', 'bin', 'crate'];
  const homes = ['wall', 'laundry', 'fence', 'hammock', 'pot', 'pot', 'bench', 'bin'];
  const schools = world.places.filter((p) => p.kind === 'amenity=school');
  for (const road of world.roads) {
    if (!/^(residential|tertiary|trunk|unclassified|pedestrian|service)$/.test(road.kind) || road.bridge) continue;
    const line = road.line;
    let next = 5,
      power = 10,
      previous,
      sign = false;
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        dx = line[i][0] - x,
        dz = line[i][1] - z,
        len = Math.hypot(dx, dz);
      if (!len) continue;
      const u = dz / len,
        v = -dx / len;
      const side = (kind, d, s, offset, angle = Math.atan2(-s * u, -s * v)) =>
        add(
          kind,
          x + (dx * d) / len + s * u * (road.width / 2 + offset),
          z + (dz * d) / len + s * v * (road.width / 2 + offset),
          angle,
        );
      if (road.kind === 'residential')
        for (; power < len; power += 32) {
          const pole = side('pole', power, 1, 1.65, Math.atan2(dx, dz));
          if (!pole) continue;
          if (previous) {
            const a = pole.x - previous.x,
              b = pole.z - previous.z,
              n = Math.ceil(Math.hypot(a, b));
            let ok = n < 49 && n > 15;
            for (let k = 1; ok && k < n; k++)
              ok = clear(previous.x + (a * k) / n, previous.z + (b * k) / n, 0.85, false, true);
            if (ok) previous.to = pole;
          }
          previous = pole;
        }
      for (; next < len; next += centro(x, z) ? 10 + random() * 8 : 20 + random() * 17) {
        if (!sign && road.kind !== 'pedestrian' && road.kind !== 'service') {
          const type = schools.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 10000)
            ? 'school'
            : road.oneway
              ? 'arrow'
              : pick(['stop', 'yield', 'speed']);
          sign = !!side('sign' + type, next, -1, 1.05, Math.atan2(-dx, -dz));
        }
        const town = centro(x, z),
          s = random() < 0.5 ? 1 : -1;
        for (const dir of [s, -s]) {
          const kind = pick(town ? shops : homes);
          if (!side(kind, next, dir, radius[kind] + (town ? 0.6 : 2 + random() * 2)) && town)
            side(pick(['bin', 'board', 'pot']), next, dir, 1.05);
          if (!town || random() < 0.45) break;
        }
      }
      next -= len;
      power -= len;
    }
  }
  // Los motores no redondean igual el último bit de seno y coseno.
  // Fijar solo el desplazamiento de los adornos sin colisión, no el punto de apoyo.
  const offset = n => Math.round(n * 1e9) / 1e9;
  for (const p of items.slice()) {
    const beside = (kind, d, front = 0) =>
      add(
        kind,
        p.x + offset(d * Math.cos(p.yaw) + front * Math.sin(p.yaw)),
        p.z + offset(front * Math.cos(p.yaw) - d * Math.sin(p.yaw)),
        p.yaw + 0.13,
      );
    if (['fruit', 'cart', 'coco'].includes(p.kind)) {
      beside('board', 2.45, 0.58);
      beside('crate', -2.52);
      beside('cafe', 4.98);
    } else if (p.kind === 'laundry' || p.kind === 'hammock') {
      beside('pot', 2.72);
      beside('fence', -3.84);
    }
  }
  // Paradas del bus de la vía circunvalar: un poste con letrero junto a la vía, mirando a la calzada.
  // Un poste fino puede estar en una pendiente, pero no en la calzada ni dentro de un edificio.
  const pole = (kind, x, z, yaw) => {
    // El letrero mide 0,84 m de ancho: se pide sitio para el poste y el cartel.
    const r = 0.45;
    if (!clear(x, z, r)) return false;
    const item = { kind, x, y: world.height(x, z), z, yaw, r, water: false, solid: 0.07, estimated: true, d: Infinity };
    reserve(item);
    items.push(item);
    return true;
  };
  const ring = world.roads.find((r) => /Circunvalar/i.test(r.name || ''));
  for (const s of world.stops ?? []) {
    if (!ring) break;
    let best;
    for (let i = 1; i < ring.line.length; i++) {
      const [ax, az] = ring.line[i - 1], [bx, bz] = ring.line[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.z - az) * dz) / l2));
      const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(s.x - px, s.z - pz);
      if (d < 30 && (!best || d < best.d)) best = { d, px, pz };
    }
    if (best) {
      const dx = best.px - s.x,
        dz = best.pz - s.z,
        l = Math.hypot(dx, dz) || 1,
        yaw = Math.atan2(dx, dz);
      // Mirando a la calzada; busca sitio alrededor de la parada, primero a un lado de la vía,
      // luego más lejos, en cualquier dirección hasta 7 m.
      const toward = Math.atan2(dx, dz);
      let done = false;
      outer: for (const r of [0.9, 1.8, 3, 4.5, 6, 7])
        for (let k = 0; k < 12; k++) {
          const a = toward + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6),
            x = s.x + Math.sin(a) * r,
            z = s.z + Math.cos(a) * r;
          if (Math.hypot(x - best.px, z - best.pz) < 1.2) continue;
          if (pole('signparada', x, z, yaw)) {
            done = true;
            break outer;
          }
        }
    }
  }
  return items;
}
