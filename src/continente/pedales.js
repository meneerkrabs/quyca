import { inside } from '../world.js';
import { distancia } from './parque.js';

export const muelle = [
  [76, -19],
  [69, -24],
];
export const amarres = { 2: [65, -20], 4: [65, -27] };
export const tarifas = { 2: 20000, 4: 25000 };
export const abierto = (hora) => hora >= 7 && hora < 17;
export function cercaMuelle(a, p) {
  return Math.hypot(p.x - a.d.origen[0] - 76, p.z - a.d.origen[1] + 19) < 5;
}
export function navegable(a, x, z, plazas) {
  const r = plazas === 4 ? 2.15 : 1.76;
  const agua = a.d.agua[0][1];
  return (
    inside(x, z, agua) &&
    distancia(x, z, agua) > r &&
    distancia(x, z, muelle) > r + 1.15 &&
    !a.d.isla.some(([, p]) => inside(x, z, p) || distancia(x, z, p) <= r) &&
    !a.d.puente.some(([, p, w]) => distancia(x, z, p) <= w / 2 + r)
  );
}
export function alquilar(a, p, estado, plazas, hora) {
  if (
    !a ||
    p.busy ||
    p.mode !== 'voet' ||
    p.bici ||
    p.sentado ||
    !cercaMuelle(a, p) ||
    !abierto(hora) ||
    ![2, 4].includes(plazas) ||
    estado.cash < tarifas[plazas]
  )
    return false;
  const [X, Z] = a.d.origen;
  if (a.contacto(p.x, p.z, 0.32) || !navegable(a, ...amarres[plazas], plazas)) return false;
  estado.cash -= tarifas[plazas];
  // Siempre se sale por el mismo punto seco, incluso tras agotar el tiempo lejos del muelle.
  const regreso = { x: p.x, z: p.z, y: p.y, yaw: p.yaw };
  Object.assign(p, {
    x: X + amarres[plazas][0],
    z: Z + amarres[plazas][1],
    y: a.nivel,
    yaw: 1.4,
    speed: 0,
    trote: false,
    busy: 'pedales',
    bote: { regreso, plazas, tiempo: 0, fase: 0 },
  });
  return true;
}
export function devolver(p) {
  if (p.bote) Object.assign(p, p.bote.regreso, { bote: null, busy: false, speed: 0 });
}
export function navegar(a, p, input, dt) {
  const { throttle = 0, steer = 0, brake = 0 } = input,
    b = p.bote,
    [X, Z] = a.d.origen;
  b.tiempo += dt;
  if (input.enter || input.reset || b.tiempo >= 1200) {
    devolver(p);
    return;
  }
  const objetivo = (throttle - 0.55 * brake) * (b.plazas === 2 ? 2.1 : 1.72);
  p.speed += (objetivo - p.speed) * (1 - Math.exp(-dt * 1.1));
  p.yaw -= steer * dt * (0.44 + 0.24 * Math.abs(p.speed));
  const pasos = Math.max(1, Math.ceil((Math.abs(p.speed) * dt) / 0.22));
  for (let i = 0; i < pasos; i++) {
    const x = p.x - (Math.sin(p.yaw) * p.speed * dt) / pasos,
      z = p.z - (Math.cos(p.yaw) * p.speed * dt) / pasos;
    if (
      Math.hypot(x - X - amarres[6 - b.plazas][0], z - Z - amarres[6 - b.plazas][1]) < 4.3 ||
      !navegable(a, x - X, z - Z, b.plazas)
    ) {
      p.speed = 0;
      break;
    }
    p.x = x;
    p.z = z;
  }
  b.fase += dt * (throttle - brake) * 5;
  p.y = a.nivel + 0.046 * Math.sin(b.tiempo * 2.2) + 0.019 * Math.cos(p.x * 0.64 + p.z * 0.45);
}
const centros = [
  [31, -32],
  [60, -70],
  [19, 22],
  [-57, 108],
  [-50, 216],
  [-20, 300],
  [100, -117],
  [44, -98],
];
export function paseos(dia, hora, t) {
  if (!abierto(hora)) return [];
  return centros.slice(0, dia === 0 || dia === 6 ? 8 : 2).map(([x, z], i) => {
    const ang = i * 2.37 + t * (0.068 + i * 0.002);
    return { x: x + 16 * Math.cos(ang), z: z + 16 * Math.sin(ang), yaw: -ang, plazas: i % 2 ? 4 : 2 };
  });
}
