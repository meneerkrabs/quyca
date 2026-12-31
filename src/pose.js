// Positie van een speler, compact en gecontroleerd: gegevens van andere spelers zijn nooit te vertrouwen.
const LIMIT = 5e6;
const fin = (v, max) => Number.isFinite(v) && Math.abs(v) <= max;

export const packPose = ({ x, y, z, yaw }) =>
  [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100, Math.round(yaw * 1000) / 1000];

export function readPose(p) {
  if (!Array.isArray(p) || p.length !== 4) return null;
  const [x, y, z, yaw] = p;
  if (!fin(x, LIMIT) || !fin(y, 2e4) || !fin(z, LIMIT) || !fin(yaw, 7)) return null;
  return { x, y, z, yaw };
}

// Een kamer per gebied: alleen spelers in dezelfde cel verbinden met elkaar.
export const cellOf = (x, z, size = 2000) => `${Math.floor(x / size)}_${Math.floor(z / size)}`;
