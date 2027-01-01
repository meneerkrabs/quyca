import { MAPA } from './red.js';
export const capas = [
  { nombre: 'base', url: MAPA, obligatoria: true },
  {
    nombre: 'edificios',
    suma: '8576a692b2226a2ff60646204270481e3977be579cd929fffd159e555bd13bd7',
    url: 'https://meneerkrabs.github.io/quyca-edificios/edificios/v1/',
    obligatoria: false,
  },
];
export function permitido(cajas, ...protegidos) {
  return !cajas.some(([x, z, a, b]) =>
    protegidos.some((p) => p && Math.hypot(Math.max(x - p.x, p.x - a, 0), Math.max(z - p.z, p.z - b, 0)) <= (p.radio ?? 2.2)),
  );
}
export function caja({ ring }) {
  const xs = ring.map((p) => p[0]),
    zs = ring.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}
import { leerIndice } from '../teselas.js';
import { transporte } from './red.js';
// Adaptador aislado: no se acepta una colección sin referencia a la base.
export function indiceExtra(json, base) {
  if (
    json.capa !== 'edificios/v1' ||
    json.mapa !== 'v2026-12-30' ||
    json.mapa !== 'v' + base.fecha ||
    json.mapa_sha256 !== base.suma ||
    base.suma !== '0b585cd03763066b5f9d71607306dff0938d12ce62ccf0c5840e014ce0df24c9' ||
    !Array.isArray(json.teselas)
  )
    throw Error('Mapa incompatible');
  const teselas = json.teselas.map((f) => {
    const id = `${f.ix}_${f.iz}`,
      t = base.mapa.get(id);
    if (
      !t ||
      f.id !== id ||
      f.archivo !== `W0${-Math.floor(f.ix / 10)}/t${id}.tesela` ||
      !Number.isInteger(f.edificios) ||
      f.edificios < 1 ||
      f.edificios > 160000
    )
      throw Error('Índice de edificios inválido');
    return { ...f, id, alturas_m: t.alturas_m };
  });
  return leerIndice({ ...json, teselas });
}
// Una cola por sesión, incluso durante un viaje entre dos escenas.
export function fuentes(url, extra) {
  let activos = 0,
    indice,
    opcional;
  const cola = [];
  function turno(tarea, baja = false) {
    return new Promise((resolve, reject) => {
      function ejecutar() {
        activos++;
        tarea()
          .then(resolve, reject)
          .finally(() => {
            activos--;
            cola.shift()?.();
          });
      }
      if (activos < 2) ejecutar();
      else if (baja) cola.push(ejecutar);
      else cola.unshift(ejecutar);
    });
  }
  const principal = transporte(url);
  const traer = (f, s) => turno(() => principal(f, s));
  if (extra)
    traer.extra = async (f, base, signal) => {
      opcional ??= transporte(
        extra,
        (json) => indiceExtra(json, base),
        extra === capas[1].url ? capas[1].suma : undefined,
      );
      indice ??= turno(() => opcional(null, AbortSignal.timeout(10000)), true).catch(() => null);
      const t = (await indice)?.mapa.get(f.id);
      if (!t || signal.aborted) return;
      const buffer = await turno(() => opcional(t, signal), true);
      return { extra: buffer, cantidad: t.edificios };
    };
  return traer;
}
