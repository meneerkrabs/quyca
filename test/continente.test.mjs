import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leerIndice } from '../src/teselas.js';
import { validar, limitado } from '../src/continente/red.js';
const indice = leerIndice(JSON.parse(await readFile('data/teselas/indice.json')));
const cargar = async (t) => new Uint8Array(await readFile('data/teselas/' + t.archivo)).buffer;
test('longitud, identidad, versión y suma antes de descomprimir', async () => {
  const t = indice.teselas[1],
    b = await cargar(t);
  await validar(b, t);
  await assert.rejects(validar(b, { ...t, ix: t.ix + 1 }));
  await assert.rejects(validar(b.slice(1), t));
  new Uint8Array(b)[120] ^= 1;
  await assert.rejects(validar(b, t));
  new Uint8Array(b)[4] = 1;
  await assert.rejects(validar(b, t), /Cabecera/);
  await assert.rejects(limitado(new Response(b), 1024));
  await assert.rejects(limitado(new Response(null, { status: 404 }), 1024), /404/);
});

import { vectores, extremos } from '../src/continente/datos.js';
async function capas(t) {
  return vectores(await cargar(t), { x: 0, z: 0 });
}
test('propietarios, vías y árboles de las cinco muestras', async () => {
  for (const t of indice.teselas) {
    const v = await capas(t);
    assert.equal(v.buildings.length, t.edificios);
    assert.equal(v.trees.length, t.arboles);
    assert.equal(v.areas.length, t.zonas);
    assert.ok(v.roads.length && typeof v.roads[0].id === 'bigint');
  }
});
test('Salento enlaza solo por extremo e identidad', async () => {
  const a = await capas(indice.mapa.get('-756_46')),
    b = await capas(indice.mapa.get('-755_46'));
  const enlaces = extremos([...a.roads, ...b.roads]);
  assert.ok([...enlaces.values()].some(([u, v]) => u.owner !== v.owner));
});

test('subdirectorio por grado, sin rutas ascendentes', () => {
  const t = indice.teselas[0];
  const con = (archivo) => leerIndice({ ...indice, teselas: [{ ...t, archivo }] });
  assert.ok(con('-75_4/' + t.archivo));
  assert.throws(() => con('../' + t.archivo));
});
