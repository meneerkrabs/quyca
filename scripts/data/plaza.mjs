// Uso: node scripts/data/plaza.mjs <directorio de la muestra QTS1> <licencia.pdf>
import { execFileSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const raiz = resolve(process.argv[2] ?? '.');
const { abrirAlturas } = await import(pathToFileURL(resolve(raiz, 'src/teselas.js')));
const archivo = 't-741_45.tesela';
const bytes = await readFile(resolve(raiz, 'data/teselas', archivo));
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256, '40acf46750d556b70f386182c5e9c0c2b5a6400bc53b06ccbfcda5cf7abe63ab');
const t = await abrirAlturas(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const lon = -74.0721, lat = 4.5981;
const x = 110585.9 * (lon + 81.9), z = 111195.1 * (13.5 - lat);
const filas = [];
for (let j = -40; j <= 40; j += 5) {
  const fila = [];
  for (let i = -40; i <= 40; i += 5) fila.push(Math.round(t.altura(x+i,z+j)*100));
  filas.push(fila);
}
// Conservar literalmente el aviso para modificaciones del art. 6 b.
const pdf = await readFile(process.argv[3]);
assert.equal(createHash('sha256').update(pdf).digest('hex'), '9cd37d37ea654bbcaf0a2e059e6a3a5b5f76072824d8dd860ccf274ada8951bd');
const licencia = execFileSync('pdftotext',['-','-'],{input:pdf,encoding:'utf8'}).replace(/\s+/g,' ');
const aviso = licencia.match(/produced using Copernicus WorldDEM-30 .*?all rights reserved/)?.[0];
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
