// Busca una cancha plana y seca en la arena de Spratt Bight, lejos del salón de baile, con el eje
// largo paralelo a la costa. Solo lee el mundo y el espacio de conducción; sin Three.js.
import { PITCH } from './model.js';

// Semilla del salón de baile (baile/floor.js): la cancha se busca desde ahí hacia afuera.
export const HALL = { x: 2149, z: -5206 };
export const SIZE = { length: PITCH.length + 4, width: PITCH.width + 4 };

// Dirección de la costa cerca de un punto: el punto de la costa más cercano y otro a unos 30 m
// a cada lado, para que un tramo con dientes no gire el eje.
export function shoreAxis(world, x, z) {
  let best = null, bd = Infinity;
  for (const ring of world.land)
    for (let i = 0; i < ring.length; i++) {
      const d = (ring[i][0] - x) ** 2 + (ring[i][1] - z) ** 2;
      if (d < bd) {
        bd = d;
        best = { ring, i };
      }
    }
  if (!best) return null;
  const { ring, i } = best, n = ring.length;
  const along = (step) => {
    let j = i, d = 0, last = ring[i];
    for (let count = 0; d < 30 && count < n; count++) {
      j = (j + step + n) % n;
      d += Math.hypot(ring[j][0] - last[0], ring[j][1] - last[1]);
      last = ring[j];
    }
    return ring[j];
  };
  const a = along(-1), b = along(1);
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  if (!dx && !dz) return null;
  return { ux: dx / l, uz: dz / l, coast: Math.sqrt(bd) };
}

// Comprueba que la cancha completa, con margen, cabe: seca, plana, de arena, sin edificios, árboles
// del mapa ni agua. Con `plants`, además sin plantas de la isla encima (es un gusto: la zona
// reservada las quita de todos modos).
function fits(space, x, z, axis, plants) {
  const { ux, uz } = axis, vx = -uz, vz = ux;
  const hl = SIZE.length / 2, hw = SIZE.width / 2;
  const points = [[0, 0], [hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw], [hl, 0], [-hl, 0], [0, hw], [0, -hw], [hl + 2, 0], [-hl - 2, 0], [0, hw + 2], [hl / 2, hw], [-hl / 2, hw], [hl / 2, -hw], [-hl / 2, -hw]];
  // También el interior: las esquinas solas no detectan un muro o un poste.
  for (let a = -hl; a <= hl; a++)
    for (let b = -hw; b <= hw; b++) points.push([a,b]);
  let low = Infinity, high = -Infinity;
  for (const [a, b] of points) {
    const X = x + ux * a + vx * b, Z = z + uz * a + vz * b;
    if (space.shore(X, Z) !== 0 || space.at(X, Z)) return null;
    if (Math.abs(a) <= hl && Math.abs(b) <= hw && space.surface(X, Z) !== 'sand') return null;
    const g = space.ground(X, Z);
    if (!(g > 0.9)) return null;
    low = Math.min(low, g);
    high = Math.max(high, g);
    if (space.wall(X, Z, 2.5)) return null;
    if (!space.free({ x: X, z: Z, yaw: 0, vehicle: 'voet' })) return null;
  }
  // Plana: menos de 60 cm de diferencia en toda la cancha.
  if (high - low > 0.6) return null;
  if (space.surface(x, z) !== 'sand') return null;
  if (plants && plants.some((p) => Math.abs((p.x - x) * ux + (p.z - z) * uz) < hl + 2 && Math.abs((p.x - x) * vx + (p.z - z) * vz) < hw + 2)) return null;
  return { low, high };
}

// Devuelve { x, z, ux, uz, vx, vz, y, r }: centro, eje largo (paralelo a la costa), eje corto hacia
// tierra adentro, altura del suelo y radio de la zona reservada. La primera opción válida, de más
// cerca a más lejos del salón. `avoid` son plantas de la isla ({ x, z }): primero se busca una cancha
// sin ninguna encima; si no la hay, se quitan las de la zona reservada.
export function findSpot(ctx, { avoid = [] } = {}) {
  const { space } = ctx.drive, { world } = ctx;
  // Las plantas cercanas a cada candidata, por celdas de 24 m.
  const grid = new Map();
  for (const p of avoid) {
    const k = Math.floor(p.x / 24) * 65536 + Math.floor(p.z / 24);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(p);
  }
  const around = (x, z) => {
    const out = [];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) out.push(...(grid.get((Math.floor(x / 24) + i) * 65536 + (Math.floor(z / 24) + j)) ?? []));
    return out;
  };
  for (const withPlants of [true, false])
    for (let r = 170; r <= 330; r += 6)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 36) {
        const x = Math.round((HALL.x + Math.cos(a) * r) * 10) / 10, z = Math.round((HALL.z + Math.sin(a) * r) * 10) / 10;
        const axis = shoreAxis(world, x, z);
        if (!axis || axis.coast < 14) continue;
        if (!fits(space, x, z, axis, withPlants ? around(x, z) : null)) continue;
        const spot = { x, z, ux: axis.ux, uz: axis.uz, vx: -axis.uz, vz: axis.ux, y: space.ground(x, z), r: 18 };
        // El eje corto apunta hacia tierra adentro: veinte metros hacia allá sigue siendo tierra.
        if (space.shore(x + spot.vx * 20, z + spot.vz * 20) !== 0) {
          spot.vx = -spot.vx;
          spot.vz = -spot.vz;
        }
        return spot;
      }
  return null;
}
