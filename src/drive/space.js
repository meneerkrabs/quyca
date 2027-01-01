import { cuerpo, touches } from './cuerpo.js';
import { inside } from '../world.js';
import { clamp, profiles } from './physics.js';

// Indexeer met een marge zodat een puntquery ook de hele botscirkel dekt.
function grid() {
  const cells = new Map(), empty = [];
  const cell = x => Math.floor(x / 24);
  return {
    at: (x, z) => cells.get(cell(x) * 65536 + cell(z)) ?? empty,
    add(item, points, margin) {
      const xs = points.map(a => a[0]), zs = points.map(a => a[1]);
      const right = cell(Math.max(...xs) + margin), bottom = cell(Math.max(...zs) + margin);
      for (let i = cell(Math.min(...xs) - margin); i <= right; i++) {
        for (let j = cell(Math.min(...zs) - margin); j <= bottom; j++) {
          const key = i * 65536 + j;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(item);
        }
      }
    },
  };
}

// Dezelfde even-onevenregel als world.inside, maar alleen randen op deze breedtegraad.
function coastline(world) {
  if (!world.land) return world.onLand;
  const rows = new Map();
  for (const ring of world.land) {
    let a = ring.at(-1);
    for (const b of ring) {
      const end = Math.floor(Math.max(a[1], b[1]) / 16);
      for (let j = Math.floor(Math.min(a[1], b[1]) / 16); j <= end; j++) {
        if (!rows.has(j)) rows.set(j, new Map());
        const row = rows.get(j);
        if (!row.has(ring)) row.set(ring, []);
        row.get(ring).push([a, b]);
      }
      a = b;
    }
  }
  return (x, z) => {
    for (const edges of rows.get(Math.floor(z / 16))?.values() ?? []) {
      let land = false;
      for (const [[a, b], [c, d]] of edges) {
        if ((b > z) !== (d > z) && x < a + (z - b) * (c - a) / (d - b)) land = !land;
      }
      if (land) return true;
    }
    return false;
  };
}

function project(x, z, [a, b], [c, d]) {
  const u = c - a, v = d - b;
  const t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1), 0, 1);
  const dx = x - (a + t * u), dz = z - (b + t * v);
  return { dx, dz, d2: dx * dx + dz * dz };
}

function roads(world, aPie = false) {
  const lines = grid(), sand = grid(), segments = [];
  for (const road of world.roads) {
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1], b = road.line[i];
      const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (!length) continue;
      const seg = { a, b, length, road, yaw: Math.atan2(a[0] - b[0], a[1] - b[1]) };
      lines.add(seg, [a, b], road.width / 2);
      if (aPie || !['footway', 'path', 'pedestrian', 'steps'].includes(road.kind)) segments.push(seg);
    }
  }
  for (const a of world.areas) if (/^natural=(beach|sand)$/.test(a.kind)) sand.add(a.ring, a.ring, 0);
  const at = (x, z) => {
    let best, dist = Infinity;
    for (const { a, b, road } of lines.at(x, z)) {
      const { d2 } = project(x, z, a, b);
      if (d2 <= (road.width / 2) ** 2 && d2 < dist) {
        best = road;
        dist = d2;
      }
    }
    return best;
  };
  function surface(x, z) {
    const road = at(x, z);
    if (road) return road.surface || (['track', 'path'].includes(road.kind) ? 'dirt' : 'asphalt');
    return sand.at(x, z).some(r => inside(x, z, r)) ? 'sand' : 'grass';
  }
  return { at, surface, segments };
}

// Zo ver uit de kust kun je nog staan of rijden. Daarna begint zwemmen.
export const WADE = 12;
const depth = d => d * .11;

export function makeSpace(world, dynamic, trunks = [], bed) {
  const stems = grid(), walls = grid(), land = coastline(world), route = roads(world);
  for (const b of world.buildings) walls.add(b, b.ring, 1.2);
  function addFences(fences) {
    for (const {id,ring} of fences) walls.add({id,ring},ring,1.2);
  }
  function addTrees(trees) { for (const t of trees) stems.add(t, [[t.x, t.z]], t.r + 1.2); }
  addTrees(trunks);
  const edges = grid();
  for (const ring of world.land ?? []) {
    let a = ring.at(-1);
    for (const b of ring) { edges.add([a, b], [a, b], WADE); a = b; }
  }
  // Meters uit de kust: 0 op land, brug en landingsbaan, Infinity voorbij het ondiepe water.
  function shore(x, z) {
    if (world.listo && !world.listo(x,z)) return Infinity;
    if (land(x, z)) return 0;
    const road = route.at(x, z);
    if (road?.bridge || road?.kind === 'runway') return 0;
    let near = Infinity;
    for (const [a, b] of edges.at(x, z)) near = Math.min(near, project(x, z, a, b).d2);
    return near <= WADE * WADE ? Math.sqrt(near) : Infinity;
  }
  // Los van muren, zodat de camera niet op elke palm inzoomt.
  function stem(x, z, r) {
    for (const t of stems.at(x, z)) {
      if(t.oculto)continue;
      const dx = x - t.x, dz = z - t.z;
      if (dx * dx + dz * dz < (r + t.r) ** 2) return { kind: 'tree', id: 'tree', dx, dz };
    }
  }
  function wall(x, z, r) {
    for (const { ring, id } of walls.at(x, z)) {
      let near, a = ring.at(-1);
      for (const b of ring) {
        const q = project(x, z, a, b);
        if (q.d2 < r * r && (!near || q.d2 < near.d2)) near = q;
        a = b;
      }
      if (near || inside(x, z, ring)) return { kind: 'building', id, ...near };
    }
  }
  function contact(p, x, z, ignore) {
    const { radius, span } = p.bici ? {radius:.34,span:.55} : profiles[p.vehicle];
    const u = Math.sin(p.yaw), v = Math.cos(p.yaw);
    for (let i = span ? -1 : 0; i <= (span ? 1 : 0); i++) {
      const a = x + i * u * span, b = z + i * v * span;
      const hit = wall(a, b, radius) ?? stem(a, b, radius) ?? world.parque?.contacto(a,b,radius);
      if (hit) return hit;
      const d = shore(a, b);
      if (d > WADE || (d && ground(a, b) < -1.2)) return { kind: 'sea', id: 'sea' };
    }
    for (const [id, other] of dynamic) {
      // Una lagartija se aparta; las aves vuelan por encima y los peces nadan por debajo.
      if (other === ignore || other.small || other.air || other.water) continue;
      const ox = x - other.x, oz = z - other.z;
      if (other.end && other.dx!=null) {
        if (ox*ox+oz*oz>81 || !touches(other,cuerpo(p,x,z))) continue;
        if (ox*ox+oz*oz>(p.x-other.x)**2+(p.z-other.z)**2 && touches(other,cuerpo(p))) continue;
        return { kind:other.kind, id, dx:ox, dz:oz, vx:other.vx, vz:other.vz };
      }
      const t = clamp(ox * u + oz * v, -span, span);
      const dx = ox - u * t, dz = oz - v * t;
      const d2 = dx * dx + dz * dz;
      if (d2 >= (radius + other.r) ** 2) continue;
      // Een voorbijganger kan zelf in de speler stappen. Wegbewegen blijft mogelijk.
      const ax = p.x - other.x, az = p.z - other.z, h = clamp(ax * u + az * v, -span, span);
      if (d2 > (ax - u * h) ** 2 + (az - v * h) ** 2 + 1e-12) continue;
      return { kind: other.kind, id, dx, dz, vx: other.vx, vz: other.vz };
    }
  }
  // Zichtbare grond; voorbij de kustlijn loopt die af naar de zeebodem.
  function ground(x, z) {
    const d = shore(x, z), y = world.height(x, z);
    if (world.listo && y < 0 && route.at(x,z)?.bridge) return .3;
    // Wegen liggen op het DEM, los strand volgt het getekende zand.
    if (bed && d < Infinity && (d || !route.at(x, z))) return bed(x, z);
    return d && d < Infinity ? Math.max(0, y * (1 - d / 4)) - depth(d) : y;
  }
  const free = p => !contact(p, p.x, p.z);
  const dry = (p, ignore) => !shore(p.x, p.z) && !contact(p, p.x, p.z, ignore);
  // Kleinere stappen dan de kleinste straal. Probeer de tangentiële beweging
  // opnieuw tegen alle muren, ook wanneer twee gebouwen elkaar overlappen.
  function move(p, dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .24));
    let first;
    for (let i = 0; i < n; i++) {
      let u = dx / n, v = dz / n;
      const hit = contact(p, p.x + u, p.z + v);
      if (hit) {
        first ??= hit;
        const d2 = hit.dx ** 2 + hit.dz ** 2;
        if (!d2) break;
        const k = (u * hit.dx + v * hit.dz) / d2;
        if (k < 0) { u -= k * hit.dx; v -= k * hit.dz; }
        if (contact(p, p.x + u, p.z + v)) break;
      }
      p.x += u;
      p.z += v;
    }
    return first;
  }
  function nearest(p, start = false, aceptar) {
    const candidates = [];
    const tramos = p.vehicle === 'voet' && aceptar
      ? roads({roads:world.roads.filter(r => /footway|pedestrian|path/.test(r.kind)), areas:[]}, true).segments
      : route.segments;
    for (const s of tramos) {
      const { a, b, road, length, yaw } = s;
      if (start && (!road.name?.includes('Circunvalar') || length < 60)) continue;
      const q = project(p.x, p.z, a, b);
      const offset = start && !road.oneway ? road.width / 4 : 0;
      const x = start ? (a[0] + b[0]) / 2 + Math.cos(yaw) * offset : p.x - q.dx;
      const z = start ? (a[1] + b[1]) / 2 - Math.sin(yaw) * offset : p.z - q.dz;
      // Vermijd scheve startbeelden door hoogteverschil dwars over de rijbaan.
      const slope = start ? Math.hypot(world.height(x + 1, z) - world.height(x, z),
        world.height(x, z + 1) - world.height(x, z)) : 0;
      candidates.push({ x, z, yaw, road, score: start ? slope * 950 - length : q.d2 });
    }
    candidates.sort((a, b) => a.score - b.score);
    for (const { x, z, yaw, road } of candidates) {
      const pose = { x, z, yaw, vehicle: p.vehicle };
      if ((aceptar && !aceptar(pose, road)) || !dry(pose)) continue;
      if (start && move(pose, -35 * Math.sin(yaw), -35 * Math.cos(yaw))) continue;
      return { x, z, yaw };
    }
    if (start) return nearest(p);
  }
  return { addFences, addTrees, move, free, dry, shore, ground, wall, stem, nearest, contact, ...route };
}
