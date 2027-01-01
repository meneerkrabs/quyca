import perfil from './perfil.json' with { type: 'json' };

const rad = Math.PI / 180;
const { sin, cos, tan, asin, atan2 } = Math;
const phi = perfil.lat * rad;

// USNO, coordenadas aproximadas. El tiempo de entrada siempre es Unix en ms.
export function posicion(utc) {
  const d = (utc - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const g = rad * (357.529 + 0.98560028*d);
  const lambda = rad * (280.459 + 0.98564736*d + 1.915*sin(g) + 0.020*sin(2*g));
  const e = rad * (23.439 - 0.00000036*d);
  const decl = asin(sin(e)*sin(lambda));
  const ra = atan2(cos(e)*sin(lambda), cos(lambda));
  const h = rad * (280.46061837 + 360.98564736629*d + perfil.lon) - ra;
  const azimut = (360 + atan2(-sin(h), tan(decl)*cos(phi) - sin(phi)*cos(h))/rad) % 360;
  const elevacion = asin(sin(phi)*sin(decl) + cos(phi)*cos(decl)*cos(h))/rad;
  const radio = 0.2666 / (1.00014 - 0.01671*cos(g) - 0.00014*cos(2*g));
  const refraccion = elevacion < -1 ? 0 : 1.02 / (60*tan(rad*(elevacion + 10.3/(elevacion + 5.11))));
  return { utc, azimut, elevacion, borde: elevacion + radio + refraccion };
}

export function altura(azimut, valores) {
  if (!(azimut >= 50 && azimut <= 130)) throw Error('Sin cobertura');
  const x = (azimut - 50)*10, i = Math.floor(x);
  return valores[i] + (x-i)*(valores[Math.ceil(x)] - valores[i]);
}

export function salida(mes, valores) {
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw Error('Mes inválido');
  if (!Array.isArray(valores) || valores.length !== 801 || !Array.from(valores).every(Number.isFinite))
    throw Error('Perfil incompleto');
  const dia = mes === 3 ? 20 : mes === 9 ? 23 : 21;
  const inicio = Date.UTC(2026, mes-1, dia, 10);
  // Barrido cronológico: una cresta puede ocultar otra vez el disco.
  for (let t = inicio; t < inicio + 3*3600000; t += 1000) {
    const sol = posicion(t);
    if (sol.borde >= altura(sol.azimut, valores)) return sol;
  }
  throw Error('Sin salida en el intervalo');
}

export const margen = 1; // Supuesto de juego por dirección, no precisión garantizada.
export function comparar(a,b) {
  if (![a,b].every(Number.isFinite)) throw Error('Falta una dirección');
  return Math.abs(a-b) <= 2*margen;
}
