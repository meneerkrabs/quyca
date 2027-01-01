import cruces from '../data/san-andres/cruces.json' with { type: 'json' };
import { transform } from './compact.js';
// Laadt de vaste wereldgegevens. Meters: x naar het oosten, y omhoog, z naar het zuiden.
// Selección por defecto para mapas anteriores sin selector de recorrido.
export const circuitoPrincipal=road=>/Circunvalar/i.test(road.name||'');
export const ORIGIN = { lon: -81.715, lat: 12.54 };
const NX = 385, NZ = 513, STEP = 32, X0 = -6144, Z0 = -8192;

export function makeHeight(raw) {
  return (x, z) => {
    const u = Math.min(NX - 1.001, Math.max(0, (x - X0) / STEP)), v = Math.min(NZ - 1.001, Math.max(0, (z - Z0) / STEP));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * NX + i;
    // Zelfde driehoeksverdeling als het terreinmodel, zodat niets zweeft of wegzakt.
    const h = a + b < 1
      ? raw[k] * (1 - a - b) + raw[k + 1] * a + raw[k + NX] * b
      : raw[k + NX + 1] * (a + b - 1) + raw[k + 1] * (1 - b) + raw[k + NX] * (1 - a);
    return h / 10;
  };
}
export const pairs = (flat) => { const r = []; for (let i = 0; i < flat.length; i += 2) r.push([flat[i], flat[i + 1]]); return r; };
// Anillos grandes e inmutables del mapa: solo las aristas de la misma franja
// pueden cruzar el rayo. Mantener el orden y las operaciones de la prueba original.
const bands = new WeakMap();
function indexRing(ring) {
  const rows = new Map();
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i][1], b = ring[j][1];
    for (let k = Math.floor(Math.min(a, b) / 16); k <= Math.floor(Math.max(a, b) / 16); k++) {
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(i);
    }
  }
  bands.set(ring, rows);
}
export function inside(x, z, ring) {
  const rows = ring.length > 32 && bands.get(ring);
  if (rows) {
    let hit = false;
    for (const i of rows.get(Math.floor(z / 16)) ?? []) {
      const [ax, az] = ring[i], [bx, bz] = ring[i ? i - 1 : ring.length - 1];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
    }
    return hit;
  }
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
  }
  return c;
}

export async function loadWorld(base = './data/san-andres/', assets={}, progress=()=>{}, request=fetch) {
  const get = async (file, type) => {
    const response = await request(assets[file] ?? base + file);
    if (!response.ok) throw Error(`${file}: HTTP ${response.status}`);
    const data = await response[type]();
    progress();
    return data;
  };
  const files = await Promise.all([get('osm.json', 'text'), get('gebouwen.json', 'text'), get('hoogte.bin', 'arrayBuffer')]);
  const world = unpackWorld(files, base);
  packets.set(world, files);
  return world;
}

// Clonar textos y un búfer en vez de más de cien mil pares de coordenadas.
const packets = new WeakMap();
export function packet(world, last = false) {
  const files = packets.get(world);
  if (last) packets.delete(world);
  return files;
}
export function unpackWorld([map, blocks, h], base) {
  const parse = (text) => {
    const data = JSON.parse(text);
    return data.delta ? transform(data, false) : data;
  };
  const osm = parse(map), geb = parse(blocks);
  const raw = new Int16Array(h), land = osm.land.map(pairs);
  const areas = osm.vlakken.map((a) => ({ kind: a.k, name: a.n, ring: pairs(a.p) }));
  for (const { ring } of areas) if (ring.length > 32) indexRing(ring);
  return {
    crossings:base==='./data/san-andres/'?cruces.puntos:[],
    base, raw, NX, NZ, STEP, X0, Z0, land,
    height: makeHeight(raw),
    onLand: (x, z) => land.some((r) => inside(x, z, r)),
    roads: osm.wegen.map((r) => ({ id: r.id, kind: r.k, width: r.w, name: r.n, oneway: r.o, bridge: !!r.b, surface: r.s, line: pairs(r.p) })),
    places: osm.plekken.map((p) => ({ id: p.id, kind: p.k, name: p.n, x: p.x, z: p.z })),
    areas,
    trees: pairs(osm.bomen),
    stops: (osm.paradas ?? []).map((s) => ({ id: s.id, kind: s.k, name: s.n, x: s.x, z: s.z })),
    buildings: geb.gebouwen.map((b, id) => ({ id, levels: b[0], ring: pairs(b.slice(1)) })),
    credits: [osm.bron, geb.bron, 'Copernicus DEM GLO-30', 'Allen Coral Atlas (CC BY 4.0)'],
  };
}