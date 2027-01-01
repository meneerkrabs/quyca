import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { leerIndice } from '../src/teselas.js';
import { MAPA, limitado, validar } from '../src/continente/red.js';
const dir = process.argv[2];
if (!dir) throw Error('Indique el directorio de trabajo');
const corredores = [
  [
    [-74.073, 4.596],
    [-74.45, 4.92],
    [-74.8, 5.2],
    [-74.73, 5.93],
    [-75.568, 6.248],
  ],
  [
    [-76.532, 3.451],
    [-76.48, 3],
    [-76.606, 2.441],
  ],
  [
    [-75.548, 10.421],
    [-75.35, 10.75],
    [-74.781, 10.968],
  ],
];
function cerca({ ix, iz }) {
  const x = (ix + 0.5) / 10,
    y = (iz + 0.5) / 10;
  return corredores.some((linea) =>
    linea.slice(1).some(([c, d], i) => {
      const [a, b] = linea[i],
        u = c - a,
        v = d - b,
        t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v)));
      return Math.hypot(x - a - t * u, y - b - t * v) < 0.18;
    }),
  );
}
async function descargar(archivo, limite) {
  return new Uint8Array(
    await limitado(await fetch(MAPA + archivo, { signal: AbortSignal.timeout(30000) }), limite),
  );
}
await mkdir(dir, { recursive: true });
const bytes = await descargar('indice.json', 6000000);
const indice = leerIndice(JSON.parse(new TextDecoder().decode(bytes)));
await writeFile(dir + '/indice.json', bytes);
const cola = indice.teselas.filter(cerca);
console.log(
  cola.length,
  cola.reduce((n, t) => n + t.bytes, 0),
);
async function bajar() {
  while (cola.length) {
    const t = cola.pop(),
      ruta = dir + '/' + t.archivo;
    const local = await readFile(ruta).catch(() => null);
    if (local) {
      await validar(Uint8Array.from(local).buffer, t);
      continue;
    }
    const datos = await descargar(t.archivo, t.bytes);
    await validar(datos.buffer, t);
    await mkdir(dirname(ruta), { recursive: true });
    await writeFile(ruta, datos);
  }
}
await Promise.all([bajar(), bajar()]);
