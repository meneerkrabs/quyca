import { ancho, alto, extremos } from './datos.js';
import { plataforma } from './vias.js';
import { makeSpace } from '../drive/space.js';
export const N = 18,
  W = ancho / N,
  H = alto / N;
export const origen = ({ x, z }) => ({ x: 512 * Math.round(x / 512), z: 512 * Math.round(z / 512) });
export const idEn = (x, z) => `${Math.floor(x / ancho) - 819}_${134 - Math.floor(z / alto)}`;
export const clave = (x, z) => Math.floor(x / W) * 10000 + Math.floor(z / H);
export function unicas(roads) {
  const vistas = new Set();
  return roads.filter((r) => {
    const k = `${r.id}:${r.line.join(';')}`;
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}
// Distancia de parada a 4 m/s². La última comprobación protege incluso un paso oblicuo.
export function limitar(p, d, listo) {
  const l = Math.hypot(d.dx, d.dz);
  if (!l) return false;
  if (!listo(p.x + d.dx, p.z + d.dz)) {
    p.speed = d.dx = d.dz = 0;
    return true;
  }
  const u = d.dx / l,
    v = d.dz / l;
  const mirar = 4 + p.speed ** 2 / 8;
  for (let m = 0; m <= mirar + 1; m++) {
    if (listo(p.x + u * m, p.z + v * m)) continue;
    const max = Math.sqrt(8 * Math.max(0, m - 4)),
      f = Math.min(1, max / (Math.abs(p.speed) || 1));
    p.speed *= f;
    d.dx *= f;
    d.dz *= f;
    return true;
  }
  return false;
}
export function mundo(spawn) {
  const tiles = new Map(),
    blocks = new Map();
  const buscar = (x, z) => tiles.get(idEn(x, z))?.relieve;
  const listo = (x, z) => !!blocks.get(clave(x, z))?.datos;
  const dem = (x,z) => buscar(x,z)?.height(x,z) ?? NaN;
  let conductor;
  let localAltura, nivel, local,
    anterior = '',
    aviso = 0;
  const world = {
    spawn,
    tiles,
    blocks,
    listo,
    roads: [],
    buildings: [],
    areas: [],
    height(x,z) {
      const h=localAltura ? localAltura(x,z,false,nivel) : dem(x,z);
      return world.parque ? world.parque.altura(x,z,h) : h;
    },
    onLand: (x, z) => listo(x, z) && buscar(x, z)?.tierra(x, z),
    distancia: (x, z) => buscar(x, z)?.distancia(x, z),
    limitar(p, d) {
      if (limitar(p, d, listo)) aviso = performance.now() + 1800;
      if (!localAltura || !(d.dx || d.dz)) return;
      const x=p.x+d.dx,z=p.z+d.dz;
      const a=localAltura.via(p.x,p.z,nivel), b=localAltura.via(x,z,nivel);
      if (a===b || !(a?.bridge || a?.tunnel || b?.bridge || b?.tunnel)) return;
      // No confundir una salida lateral con una boca o una junta de la obra.
      const salto=Math.abs(world.height(p.x,p.z)-world.height(x,z));
      if (salto>.45+.21*Math.hypot(d.dx,d.dz)) p.speed=d.dx=d.dz=0;
    },
    get esperando() {
      return performance.now() < aviso;
    },
    actualizar(p) {
      if (conductor!==p) anterior='';
      conductor=p;
      nivel = Number.isFinite(p.y) ? p.y - (p.vehicle ? .13 : 0) : undefined;
      const zona = [];
      for (const b of blocks.values())
        if (b.datos && Math.abs(b.x + W / 2 - p.x) < W / 2 + 200 && Math.abs(b.z + H / 2 - p.z) < H / 2 + 200)
          zona.push(b);
      const firma = zona.map((b) => b.key + (b.ampliado ? '+' : '')).join(',');
      if (local && firma === anterior) return;
      anterior = firma;
      world.roads = unicas(zona.flatMap((b) => b.datos.roads));
      localAltura = plataforma(world.roads, dem, conductor);
      world.enlaces = extremos(world.roads);
      world.areas = zona.flatMap(b => b.datos.areas ?? []);
      world.buildings = zona.flatMap((b) => b.datos.buildings);
      local = makeSpace(
        world,
        { *[Symbol.iterator]() {
          for (const par of world.dynamic ?? [])
            if (!(Math.abs(par[1].y-conductor.y)>2.8)) yield par;
        } },
        zona.flatMap((b) => b.datos.trees),
      );
      if (localAltura) {
        const at=local.at;
        local.at=(x,z)=>localAltura.via(x,z,nivel) ?? at(x,z);
      }
    },
    space: new Proxy({}, { get: (_, k) => local[k] }),
  };
  return world;
}
