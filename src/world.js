import { transform } from './compact.js';
// Laadt de vaste wereldgegevens. Meters: x naar het oosten, y omhoog, z naar het zuiden.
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
export function inside(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
  }
  return c;
}

export async function loadWorld(base = './data/san-andres/', assets={}, progress=()=>{}) {
  const get = async (f, kind) => { const r = await fetch(assets[f] ?? base + f); if (!r.ok) throw Error(`${f}: HTTP ${r.status}`); const data=await r[kind](); progress(); return data.delta ? transform(data,false) : data; };
  const [osm, geb, h] = await Promise.all([get('osm.json', 'json'), get('gebouwen.json', 'json'), get('hoogte.bin', 'arrayBuffer')]);
  const raw = new Int16Array(h), land = osm.land.map(pairs);
  return {
    base, raw, NX, NZ, STEP, X0, Z0, land,
    height: makeHeight(raw),
    onLand: (x, z) => land.some((r) => inside(x, z, r)),
    roads: osm.wegen.map((r) => ({ id: r.id, kind: r.k, width: r.w, name: r.n, oneway: r.o, bridge: !!r.b, surface: r.s, line: pairs(r.p) })),
    places: osm.plekken.map((p) => ({ id: p.id, kind: p.k, name: p.n, x: p.x, z: p.z })),
    areas: osm.vlakken.map((a) => ({ kind: a.k, name: a.n, ring: pairs(a.p) })),
    trees: pairs(osm.bomen),
    stops: (osm.paradas ?? []).map((s) => ({ id: s.id, kind: s.k, name: s.n, x: s.x, z: s.z })),
    buildings: geb.gebouwen.map((b, id) => ({ id, levels: b[0], ring: pairs(b.slice(1)) })),
    credits: [osm.bron, geb.bron, 'Copernicus DEM GLO-30', 'Allen Coral Atlas (CC BY 4.0)'],
  };
}