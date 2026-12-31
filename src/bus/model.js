import { specs } from '../models/vehicles/body.js';

// Interior del bus en metros, en el marco del modelo: +Z hacia el frente, -X a la derecha.
export const FLOOR = 0.55,
  STAND_EYE = 2.25,
  SIT_EYE = 2.0,
  // Sentado: giro inicial hacia la ventanilla (radianes) y cabeza un poco hacia ella (metros).
  SEAT_LOOK = 1.0,
  SEAT_LEAN = 0.14,
  HIP = 0.47;
// La fila derecha junto a la puerta se omite: ahí se entra.
export const SEATS = specs.bus.seats.filter((s, i) => i > 0 && !(s.x < 0 && s.z === 1.48));
export const DOOR = { x: -1.04, z: 1.5 },
  RECTS = [
    { xMin: -0.33, xMax: 0.33, zMin: -3.4, zMax: 1.0 },
    { xMin: -1.0, xMax: 0.33, zMin: 1.0, zMax: 2.0 },
  ];

export const inRect = (r, p) => p.x >= r.xMin && p.x <= r.xMax && p.z >= r.zMin && p.z <= r.zMax;
export const inside = (p) => RECTS.some((r) => inRect(r, p));

// Mueve por el pasillo: cada rectángulo recorta el paso a sus bordes y queda el más cercano al destino.
export function walk(p, dx, dz) {
  const goal = { x: p.x + dx, z: p.z + dz };
  if (inside(goal)) return goal;
  let best = p;
  for (const r of RECTS) {
    if (!inRect(r, p)) continue;
    const q = { x: Math.max(r.xMin, Math.min(r.xMax, goal.x)), z: Math.max(r.zMin, Math.min(r.zMax, goal.z)) };
    if (Math.hypot(q.x - goal.x, q.z - goal.z) < Math.hypot(best.x - goal.x, best.z - goal.z)) best = q;
  }
  return best;
}

export function nearestSeat(p) {
  let best;
  for (const s of SEATS) {
    const dz = Math.abs(s.z - p.z);
    if (dz > 0.55 || (s.x > 0 ? p.x < -0.05 : p.x > 0.05)) continue;
    if (!best || dz < best.dz) best = { seat: s, dz };
  }
  return best?.seat;
}

// Punto local del bus a posición y rumbo en el mundo (rumbo 0 mira al norte, -z).
export function toWorld(bus, local, yawLocal = 0) {
  const { dx, dz } = bus;
  const yaw = Math.atan2(-(dx * Math.cos(yawLocal) + dz * Math.sin(yawLocal)), -(dz * Math.cos(yawLocal) - dx * Math.sin(yawLocal)));
  return {
    x: bus.x + local.z * dx + local.x * dz,
    z: bus.z + local.z * dz - local.x * dx,
    yaw: yaw === 0 ? 0 : yaw,
  };
}
// Dirección unitaria en el mundo de un rumbo del juego.
export const heading = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

// Nombre para mostrar: la parada de OSM no tiene nombre, así que usa el barrio más cercano.
export function stopName(stop, places) {
  if (!stop) return '';
  if (stop.n) return stop.n;
  let best;
  for (const v of places) {
    if (!/^place=/.test(v.kind) || !v.name) continue;
    const d = (v.x - stop.x) ** 2 + (v.z - stop.z) ** 2;
    if (d < 1500 ** 2 && (!best || d < best.d)) best = { d, name: v.name };
  }
  return best?.name ?? '';
}
