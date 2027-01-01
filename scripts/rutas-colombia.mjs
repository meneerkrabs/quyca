import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { leerIndice } from '../src/teselas.js';
import { validar } from '../src/continente/red.js';
import { vectores } from '../src/continente/datos.js';
import { destinos } from '../src/continente/mapa.js';
import { redVial } from './red-vial.mjs';
const dir = process.argv[2],
  indice = leerIndice(JSON.parse(readFileSync(dir + '/indice.json'))),
  lugares = destinos(indice);
for (const [origen, fin, sur, norte] of [
  ['bogota', 'medellin', 43, 65],
  ['cali', 'popayan', 22, 36],
  ['cartagena', 'barranquilla', 102, 112],
]) {
  const red = redVial();
  let bytes = 0,
    n = 0;
  for (const t of indice.teselas) {
    const f = dir + '/' + t.archivo;
    if (t.iz < sur || t.iz > norte || !existsSync(f)) continue;
    const b = await validar(Uint8Array.from(readFileSync(f)).buffer, t);
    bytes += b.byteLength;
    n++;
    const { roads } = await vectores(b, { x: 0, z: 0 });
    for (const r of roads) red.agregar(r);
  }
  const punto = (id) => {
    const { x, z } = lugares.find((l) => l.id === id);
    return [x, z];
  };
  const ruta = red.ruta(punto(origen), punto(fin));
  if (!ruta) {
    console.error('Sin enlace', origen, n, bytes);
    process.exitCode = 1;
    continue;
  }
  writeFileSync(dir + '/' + origen + '.json', JSON.stringify(ruta));
  console.log(
    origen,
    n,
    bytes,
    ruta.length,
    ruta.at(-1).d,
    ...['puente', 'tunel'].map((k) => new Set(ruta.filter((v) => v[k]).map((v) => v.id)).size),
  );
}
