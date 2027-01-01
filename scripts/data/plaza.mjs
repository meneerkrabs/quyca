// Uso desde la raíz: node scripts/data/plaza.mjs
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { abrirAlturas, leerIndice } from '../../src/teselas.js';
import indice from '../../data/teselas/indice.json' with { type: 'json' };
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const lon = -74.0721, lat = 4.5981;
const ficha = leerIndice(indice).teselaEn(lon,lat);
const { archivo } = ficha;
const bytes = await readFile('data/teselas/'+archivo);
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256, ficha.sha256);
const t = await abrirAlturas(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
assert.equal(`${t.ix}_${t.iz}`,ficha.id);
const { KX,KZ,lon0,lat0 } = indice.marco;
const x = KX * (lon - lon0), z = KZ * (lat0 - lat);
const filas = [];
for (let j = -40; j <= 40; j += 5) {
  const fila = [];
  for (let i = -40; i <= 40; i += 5) fila.push(Math.round(t.altura(x+i,z+j)*100));
  filas.push(fila);
}
// Conservar literalmente el aviso para modificaciones del art. 6 b.
const aviso = indice.bron.match(/produced using Copernicus WorldDEM-30 .*?all rights reserved/)?.[0];
assert.ok(aviso);
const datos = {
  bron: 'Copernicus DEM GLO-30, recorte QTS1 de Bogotá, remuestreado en centímetros',
  licentie: 'https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf',
  aviso,
  exencion: 'Las organizaciones encargadas del programa Copernicus por ley o por delegación no incurren en responsabilidad alguna por ningún uso del Copernicus WorldDEM-30.',
  archivo, sha256, lon, lat, paso: 5, cm: filas,
};
await mkdir('data/bogota', { recursive: true });
await writeFile('data/bogota/plaza.json', JSON.stringify(datos)+'\n');
console.log(filas[8]);
