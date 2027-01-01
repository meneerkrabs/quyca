import { deflateSync } from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { leerIndice, abrirAlturas, seccion } from '../src/teselas.js';

const indice = leerIndice(JSON.parse(readFileSync('data/teselas/indice.json', 'utf8')));
const cargar = (t) => { const b = readFileSync(`data/teselas/${t.archivo}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const maximo = (a) => { let m = 0; for (const v of a.muestras) m = Math.max(m, v); return m; };

test('el índice de teselas apunta a archivos íntegros con su suma de comprobación', () => {
  assert.ok(indice.teselas.length >= 4);
  for (const t of indice.teselas) {
    const bytes = readFileSync(`data/teselas/${t.archivo}`);
    assert.equal(bytes.length, t.bytes, t.archivo);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), t.sha256, t.archivo);
    assert.ok(t.bytes < 5e6 && t.alturas_m[0] < t.alturas_m[1], t.archivo);
  }
});

test('cada punto de anclaje cae en su tesela y el mar o lo no construido no tienen tesela', () => {
  assert.equal(indice.teselaEn(-74.0721, 4.5981)?.muestra, 'ciudad');
  assert.equal(indice.teselaEn(-75.571, 4.638)?.muestra, 'pueblo');
  assert.equal(indice.teselaEn(-75.3877, 4.6637)?.muestra, 'montanas');
  assert.equal(indice.teselaEn(-75.534, 10.423)?.muestra, 'costa');
  assert.equal(indice.teselaEn(-76.5, 8.0), null);   // mar Caribe
  assert.equal(indice.teselaEn(-74.2, 4.6), null);   // Bogotá, otra tesela aún sin construir
});

test('las alturas decodificadas coinciden con las del constructor y con la cima de cada muestra', async () => {
  const { lon0, lat0, KX, KZ } = indice.marco;
  const abiertas = {};
  for (const t of indice.teselas) {
    const a = await abrirAlturas(cargar(t));
    abiertas[t.muestra] = a;
    assert.equal(a.ix, t.ix); assert.equal(a.iz, t.iz);
    assert.equal(a.rejilla, indice.rejilla);
    assert.equal(a.muestras.length, (a.nx + 1) * (a.nz + 1));
    assert.equal(a.nx, 360);
    let max = 0;
    for (const m of a.muestras) max = Math.max(max, m);
    assert.ok(Math.abs((a.base + max) / 10 - t.alturas_m[1]) < 0.06, `${t.archivo}: cima ${(a.base + max) / 10} frente a ${t.alturas_m[1]}`);
    // En los vértices de la retícula la interpolación devuelve la muestra (tolerancia de coma flotante); entre ellos queda dentro de la celda.
    const cerca = (x, z, muestra) => assert.ok(Math.abs(a.altura(x, z) - (a.base + muestra) / 10) < 1e-9, `${t.archivo}: vértice ${a.altura(x, z)} frente a ${(a.base + muestra) / 10}`);
    cerca(a.X0, a.Z0, a.muestras[0]);
    cerca(a.X0 + a.dx * a.nx, a.Z0, a.muestras[a.nx]);
    cerca(a.X0, a.Z0 + a.dz * a.nz, a.muestras[a.nz * (a.nx + 1)]);
    cerca(a.X0 + a.dx * a.nx, a.Z0 + a.dz * a.nz, a.muestras[a.muestras.length - 1]);
    const celda = [a.muestras[0], a.muestras[1], a.muestras[a.nx + 1], a.muestras[a.nx + 2]];
    const dentro = a.altura(a.X0 + a.dx * 0.3, a.Z0 + a.dz * 0.6);
    assert.ok(dentro >= (a.base + Math.min(...celda)) / 10 - 1e-6 && dentro <= (a.base + Math.max(...celda)) / 10 + 1e-6, `${t.archivo}: dentro de la celda ${dentro}`);
    assert.ok(await seccion(cargar(t), 7), 'toda muestra lleva raster de costa');
  }
  // La esquina NO de cada tesela en metros sale del marco nacional y de la rejilla (x al este, z al sur desde -81,9; 13,5).
  for (const a of Object.values(abiertas)) {
    assert.equal(Math.round(a.X0 * 10), Math.round(KX * (a.ix * indice.rejilla - lon0) * 10));
    assert.equal(Math.round(a.Z0 * 10), Math.round(KZ * (lat0 - a.iz * indice.rejilla - indice.rejilla) * 10));
  }
  // Bogotá, Plaza de Bolívar: unos 2624 m en GLO-30. El Nevado del Tolima: por encima de 4500 m. Cartagena: casi al nivel del mar.
  const punto = (a, lon, lat) => a.altura(KX * (lon - lon0), KZ * (lat0 - lat));
  assert.ok(Math.abs(punto(abiertas.ciudad, -74.0721, 4.5981) - 2623.828) < 1e-6);
  assert.ok((abiertas.montanas.base + maximo(abiertas.montanas)) / 10 > 4500);
  assert.ok(Math.abs(punto(abiertas.costa, -75.534, 10.423) - 10.52) < 1e-6);
});

test('una tesela corrupta o de otro formato se rechaza', async () => {
  const mala = new Uint8Array(104).buffer;
  await assert.rejects(abrirAlturas(mala), /QTS1/);
  assert.throws(() => leerIndice({ formato: 'OTRO', version: 1, teselas: [] }), /Formato/);
});

const original = Buffer.from(cargar(indice.teselas[0]));
const exacto = b => Uint8Array.from(b).buffer;
test('rechaza índices ambiguos o fuera del perfil nacional', () => {
  const t = indice.teselas[0];
  for (const cambio of [{ version: 99 }, { rejilla: 0 }, { marco: {} }, { teselas: [t, t] },
    ...[{ ix: 1.5 }, { id: '' }, { archivo: '../otro' }, { bytes: 5e6 }, { sha256: '?' }, { alturas_m: [5, 1] }]
      .map(c => ({ teselas: [{ ...t, ...c }] }))]) assert.throws(() => leerIndice({ ...indice, ...cambio }), /índice/);
});

test('valida cabecera y tabla completa antes de leer incluso la primera sección', async () => {
  for (const n of [-1, 8, 0.5, NaN]) await assert.rejects(seccion(exacto(original), n), /Sección/);
  for (const fin of [0, 39, 103, 105, original.length - 1])
    await assert.rejects(abrirAlturas(exacto(original.subarray(0, fin))), /QTS1/);
  for (const pos of [4, 6, 8, 12, 16, 18, 20, 24, 28, 30, 32, 39, 43, 44, 59, 96, 100]) {
    const b = Buffer.from(original); b[pos] ^= 128;
    await assert.rejects(abrirAlturas(exacto(b)), /QTS1/, `posición ${pos}`);
  }
  await assert.rejects(abrirAlturas(exacto(Buffer.concat([original, Buffer.alloc(1)]))), /QTS1/);
});

const minimo = 4 + 361 ** 2;
function sustituir(crudo, declarado = crudo.length) {
  const z = deflateSync(crudo);
  const b = Buffer.concat([original.subarray(0, 104), z, original.subarray(104 + original.readUInt32LE(44))]);
  b.writeUInt32LE(declarado, 40); b.writeUInt32LE(z.length, 44);
  return exacto(b);
}
test('detiene la salida excesiva y detecta la incompleta', async () => {
  await assert.rejects(seccion(sustituir(Buffer.alloc(8e6), minimo), 0), /excede/);
  await assert.rejects(seccion(sustituir(Buffer.alloc(minimo), minimo + 1), 0), /incompleta/);
});
test('varints truncados, no mínimos, desbordados o con muestras fuera de uint16', async () => {
  for (const fin of [[128], [128, 0], [255, 255, 8], [128, 128, 128, 0], [1]]) {
    const b = Buffer.concat([Buffer.alloc(minimo - 1), Buffer.from(fin)]);
    await assert.rejects(abrirAlturas(sustituir(b)), /varint|muestra/);
  }
  // La penúltima muestra vale 65535 y el último incremento es +1.
  const desborde = Buffer.concat([Buffer.alloc(minimo - 2), Buffer.from([254, 255, 7, 2])]);
  await assert.rejects(abrirAlturas(sustituir(desborde)), /muestra/);
});

test('retícula nacional y anclas en coordenadas mundiales', async () => {
  const a = await abrirAlturas(cargar(indice.teselas[0]));
  assert.ok(Math.abs(a.dx * a.nx - indice.marco.KX / 10) < 1e-9);
  assert.ok(Math.abs(a.dz * a.nz - indice.marco.KZ / 10) < 1e-9);
});

test('Salento comparte todo el borde este con su vecina real', async () => {
  const oeste = await abrirAlturas(cargar(indice.teselaEn(-75.571, 4.638)));
  const vecina = indice.teselaEn(-75.5, 4.638);
  assert.ok(vecina);
  const este = await abrirAlturas(cargar(vecina));
  assert.ok(Math.abs(oeste.X0 + oeste.nx * oeste.dx - este.X0) < 1e-9);
  for (let j = 0; j <= oeste.nz; j += 0.5) {
    const z = oeste.Z0 + j * oeste.dz;
    assert.equal(z, este.Z0 + j * este.dz);
    assert.equal(oeste.altura(este.X0, z), este.altura(este.X0, z));
    if (Number.isInteger(j)) assert.equal(oeste.base + oeste.muestras[j * 361 + 360], este.base + este.muestras[j * 361]);
  }
});
