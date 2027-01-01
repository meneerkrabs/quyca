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
import { limitar, origen, unicas } from '../src/continente/mundo.js';
test('frena al avanzar, retroceder o cruzar en diagonal sin la cuarta tesela', () => {
  for (const signo of [-1, 1]) {
    const p = { x: -20, z: -20, speed: signo * 15 };
    for (let i = 0; i < 400; i++) {
      const d = { dx: 0.1, dz: 0.1 };
      limitar(p, d, (x, z) => x < 0 || z < 0);
      p.x += d.dx;
      p.z += d.dz;
    }
    assert.ok(p.x < 0 && p.x > -6 && p.speed === 0);
  }
});
test('ancla móvil no altera las coordenadas nacionales ni la separación cámara-vehículo', () => {
  const p = { x: 1600255.98, z: 1200000.02 };
  for (let i = 0; i < 60000; i++) {
    const o = origen(p);
    assert.ok(Math.abs(Math.fround(p.x + 7.1 - o.x) - Math.fround(p.x - o.x) - 7.1) < 0.0001);
    p.x += 0.01;
  }
});
test('una vía sobre la frontera no se duplica', () => {
  const a = {
    id: 1n,
    inicio: 'a',
    fin: 'b',
    line: [
      [0, 1],
      [0, 2],
    ],
  };
  assert.equal(unicas([a, { ...a }, { ...a, id: 2n }]).length, 2);
});
import { terreno } from '../src/continente/malla.js';
import { suelo, relieve } from '../src/continente/datos.js';
import { W, H } from '../src/continente/mundo.js';
test('bordes idénticos con detalle mixto en Salento', async () => {
  const borde = async (id, i, detalle) => {
    const t = relieve(await suelo(await cargar(indice.mapa.get(id)), { x: 0, z: 0 }));
    const g = terreno(t, i, 6, detalle);
    const puntos = new Set();
    for (let k = 0; k < g.position.length; k += 3)
      if (Math.abs(g.position[k] - (i ? W : 0)) < 0.001)
        puntos.add([g.position[k + 1], g.position[k + 2]].join());
    return puntos;
  };
  const a = await borde('-756_46', 17, true);
  assert.equal(a.size, 21);
  assert.deepEqual(a, await borde('-755_46', 0, false));
});
import { retiro } from '../src/continente/retiro.js';
test('el retiro de fachada también libera la colisión', () => {
  const g = {
    buildings: [
      {
        ring: [
          [1, 0],
          [10, 0],
          [10, 10],
          [1, 10],
        ],
      },
    ],
    tramos: [[{ width: 6, kind: 'primary' }, [0, -5], [0, 20]]],
  };
  retiro(g);
  assert.equal(g.buildings.length, 1);
  assert.ok(g.buildings[0].ring.every(([x]) => x >= 3));
});
import { makeSpace } from '../src/drive/space.js';
import { carga } from '../src/continente/carga.js';
import { mundo } from '../src/continente/mundo.js';
test('un puente en el agua conserva su plataforma; la tierra ausente no es puente', () => {
  let listo = true;
  const w = {
    height: () => -2,
    onLand: () => false,
    listo: () => listo,
    areas: [],
    buildings: [],
    roads: [
      {
        kind: 'primary',
        bridge: true,
        width: 6,
        line: [
          [0, 0],
          [0, 40],
        ],
      },
    ],
  };
  const space = makeSpace(w, []),
    p = { x: 0, z: 10, vehicle: 'auto', yaw: 0 };
  assert.ok(space.dry(p));
  assert.equal(space.ground(0, 10), 0.3);
  listo = false;
  assert.ok(!space.dry(p));
});
test('mensaje tardío tras dar media vuelta no revive la tesela cancelada', async () => {
  const player = { x: 707700, z: 982503, speed: 0, yaw: 0 },
    world = mundo(player),
    workers = [];
  const crear = () => {
    const worker = {
      postMessage() {},
      terminate() {
        this.fin = true;
      },
    };
    workers.push(worker);
    return worker;
  };
  const bytes = await cargar(indice.mapa.get('-755_46'));
  const gestor = carga({ player, world, origen: {}, gfx: { view: 1 } }, indice, async () => bytes, crear);
  gestor.actualizar();
  await Promise.resolve();
  const viejo = world.tiles.get('-755_46');
  assert.ok(viejo.worker);
  player.x = 700000;
  gestor.actualizar();
  assert.ok(viejo.worker.fin);
  player.x = 707700;
  gestor.actualizar();
  viejo.worker.onmessage({ data: { error: 'respuesta antigua' } });
  assert.equal(world.tiles.get('-755_46').error, undefined);
  gestor.dispose();
});
test('Una respuesta lejana atrasada no puede retirar el suelo ya ocupado', async () => {
  const player = { x: 707700, z: 982503, speed: 0, yaw: 0 },
    world = mundo(player);
  const gestor = carga(
    { player, world, origen: {}, gfx: { view: 1 } },
    indice,
    async () => new ArrayBuffer(0),
    () => ({ postMessage() {}, terminate() {} }),
  );
  gestor.actualizar();
  await Promise.resolve();
  const tile = world.tiles.get('-756_46');
  tile.listo = true;
  gestor.actualizar();
  const bloque = [...world.blocks.values()].find((b) => b.t === tile && b.pedido);
  Object.assign(player, { x: bloque.x + 10, z: bloque.z + 10 });
  bloque.datos = { roads: [], trees: [], buildings: [] };
  bloque.nivel = 2;
  tile.worker.onmessage({ data: { key: bloque.key, nivel: 0, lotes: [] } });
  gestor.actualizar();
  assert.ok(world.listo(player.x, player.z));
  gestor.dispose();
});

test('un archivo comprimido otra vez por el servidor no se rechaza por su tamaño de transporte', async () => {
  // Pages vuelve a comprimir los .bin: content-length supera en unos bytes al archivo real.
  const b = new Uint8Array(1024).fill(7);
  const res = new Response(b, { headers: { 'content-length': '1261' } });
  assert.equal((await limitado(res, 1024)).byteLength, 1024);
  // Lo recibido sigue limitado al tamaño exacto, diga lo que diga la cabecera.
  await assert.rejects(limitado(new Response(new Uint8Array(1025), { headers: { 'content-length': '1000' } }), 1024), /grande/);
  await assert.rejects(limitado(new Response(b, { headers: { 'content-length': '900000' } }), 1024), /HTTP/);
});
