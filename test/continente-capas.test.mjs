import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { cabecera } from '../src/teselas.js';
import { edificiosExtra } from '../src/continente/datos.js';
import { permitido } from '../src/continente/capas.js';
function muestra() {
  const t = JSON.parse(readFileSync('data/teselas/indice.json')).teselas[0];
  const b = Uint8Array.from(readFileSync('data/teselas/' + t.archivo));
  const { inicio, bytes } = cabecera(b.buffer).tabla[3];
  const datos = Uint8Array.of(1, 0, 0, 0, 0, 1, 4, 0, 20, 20, 80, 0, 0, 80, 79, 0);
  const parte = deflateSync(datos);
  const v = new DataView(b.buffer);
  v.setUint32(64, datos.length, true);
  v.setUint32(68, parte.length, true);
  return Uint8Array.from(Buffer.concat([b.slice(0, inicio), parte, b.slice(inicio + bytes)])).buffer;
}
test('Capa QTS1 sin pisos: índice compacto y límites', async () => {
  const datos = muestra(),
    { X0, Z0 } = cabecera(datos);
  const bloques = await edificiosExtra(datos, 1);
  assert.deepEqual(bloques(0)[0].ring, [
    [X0 + 1, Z0 + 1],
    [X0 + 5, Z0 + 1],
    [X0 + 5, Z0 + 5],
    [X0 + 1, Z0 + 5],
  ]);
  assert.equal(bloques(1).length, 0);
  await assert.rejects(edificiosExtra(datos, 2));
  await assert.rejects(edificiosExtra(datos.slice(0, -1), 1));
});
test('No publicar un lote encima del jugador ni del vehículo estacionado', () => {
  const cajas = [[20, 20, 30, 30]],
    cerca = { x: 25, z: 25 },
    lejos = { x: 100, z: 100 };
  assert.ok(!permitido(cajas, cerca));
  assert.ok(!permitido(cajas, lejos, cerca));
  assert.ok(permitido(cajas, lejos));
  assert.ok(permitido(cajas, { x: 17, z: 24 }));
  assert.ok(!permitido(cajas, { x: 19, z: 24 }));
});
import { indiceExtra } from '../src/continente/capas.js';
import { leerIndice } from '../src/teselas.js';
test('El índice adicional no puede mezclar versiones ni salir del directorio', () => {
  const base = leerIndice(JSON.parse(readFileSync('data/teselas/indice.json')));
  base.fecha = '2026-12-30';
  base.suma = '0b585cd03763066b5f9d71607306dff0938d12ce62ccf0c5840e014ce0df24c9';
  const { ix, iz, bytes, sha256, id } = base.teselas[0];
  const f = { id, ix, iz, bytes, sha256, edificios: 1, archivo: `W075/t${id}.tesela` };
  const datos = {
    formato: 'QTS1',
    version: 2,
    rejilla: 0.1,
    marco: base.marco,
    capa: 'edificios/v1',
    mapa: 'v' + base.fecha,
    mapa_sha256: base.suma,
    teselas: [f],
  };
  assert.equal(indiceExtra(datos, base).mapa.get(id).edificios, 1);
  assert.throws(() => indiceExtra({ ...datos, mapa: 'v2000-01-01' }, base));
  assert.throws(() => indiceExtra({ ...datos, mapa_sha256: '0'.repeat(64) }, base));
  assert.throws(() => indiceExtra({ ...datos, teselas: [{ ...f, archivo: '../archivo' }] }, base));
});
import { transporte } from '../src/continente/red.js';
test('La suma del índice publicado se comprueba antes de aceptar la capa', async (t) => {
  const anterior = globalThis.location;
  globalThis.location = { href: 'http://localhost/' };
  t.after(() => {
    if (anterior) globalThis.location = anterior;
    else delete globalThis.location;
  });
  t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  const traer = transporte('./capa', (json) => json, 'a'.repeat(64));
  await assert.rejects(traer(null, new AbortController().signal), /SHA-256/);
});
