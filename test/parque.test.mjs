import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const archivo = 'data/parques/23592328.json';
test('Parque Central: geometrías medidas y procedencia', () => {
  assert.ok(existsSync(archivo));
  const d = JSON.parse(readFileSync(archivo));
  assert.equal(d.id, 23592328);
  assert.match(d.licentie, /ODbL/);
  for (const tipo of [
    'agua',
    'isla',
    'senda',
    'puente',
    'cancha',
    'juego',
    'arbol',
    'edificio',
    'reja',
    'entrada',
    'plaza',
  ]) {
    assert.ok(d[tipo].length, tipo);
    for (const [id, puntos] of d[tipo]) {
      assert.ok(Number.isInteger(id));
      assert.ok(puntos.flat().every(Number.isFinite));
    }
  }
});
import { parque, superficie } from '../src/continente/parque.js';
const d = JSON.parse(readFileSync(archivo));
const [X, Z] = d.origen;
test('Lago: agua horizontal, isla seca, fondo inferior y colisión en la orilla', () => {
  const a = parque(d);
  assert.ok(a.contacto(X - 76, Z + 114, 0.32));
  assert.ok(a.contacto(X - 126, Z + 150, 0.32)); // A 27 cm del borde.
  assert.ok(!a.contacto(X - 196, Z + 213, 0.32));
  const g = superficie(
    d.agua[0][1],
    d.isla.map((e) => e[1]),
    a.nivel,
  );
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getY(i) - a.nivel) < 0.001);
  assert.ok(a.terreno(X - 76, Z + 114, 2557) < a.nivel);
});
test('Troncos medidos y estimados: fuera de agua, canchas y caminos', () => {
  const a = parque(d);
  assert.ok(d.arbol.some(([id]) => id < 0) && d.arbol.some(([id]) => id > 0));
  for (const [, [[x, z]]] of d.arbol) {
    assert.equal(a.contacto(X + x, Z + z, 0.32)?.kind, 'tree');
    for (const [, p, w] of [...d.senda, ...d.puente]) assert.ok(distancia(x, z, p) > w / 2);
    for (const [, p] of [...d.agua, ...d.cancha]) assert.ok(!inside(x, z, p));
  }
});
import { distancia } from '../src/continente/parque.js';
import { inside } from '../src/world.js';
import { vistaParque } from '../src/continente/parque-vista.js';
import { Scene } from 'three';
test('Rejas abiertas, huellas y descarga de la escena', () => {
  const a = parque(d),
    scene = new Scene();
  const v = vistaParque(a, { scene, origen: { x: X, z: Z }, player: { x: X, z: Z } });
  v.actualizar();
  for (const [, [[x, z]]] of d.reja) assert.equal(a.contacto(X + x, Z + z, 0.32)?.kind, 'reja');
  const m = scene.getObjectByName('Equipamiento');
  assert.ok(m);
  scene.traverse((o) => {
    if (o.geometry) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  });
  v.dispose();
  assert.equal(scene.children.length, 0);
});
import { afluencia, recorrido } from '../src/continente/parque-vida.js';
test('Más familias el domingo y recorrido continuo de ida y vuelta', () => {
  assert.ok(afluencia(0, 14) > afluencia(1, 7));
  assert.equal(afluencia(2, 2), 0);
  const ruta = recorrido([
    [0, 0],
    [3, 0],
    [3, 4],
  ]);
  assert.equal(ruta(5).z, 2);
  assert.equal(ruta(9).z, 2);
});
import { comprar, accion } from '../src/continente/parque-acciones.js';
test('Venta en efectivo de la visita y actividades a pie', () => {
  const saldo = { cash: 3000 };
  assert.ok(comprar(saldo));
  assert.equal(saldo.cash, 0);
  assert.ok(!comprar(saldo));
  const p = { mode: 'voet', x: X + 82, z: Z - 24 };
  assert.equal(accion(parque(d), p, 1, 7).banca[0], 82);
  assert.ok(!accion(parque(d), { ...p, mode: 'voertuig' }, 1, 7));
});
import { makeSpace } from '../src/drive/space.js';
test('A pie y en bicicleta, ni atravesar ni saltar obstáculos en pasos largos', () => {
  const espacio = makeSpace(
    { roads: [], areas: [], buildings: [], parque: parque(d), height: () => 2551, onLand: () => true },
    [],
  );
  for (const bici of [false, true])
    for (const [x, z, dx, dz, tipo] of [
      [362.8, -377, 8, 0, 'tree'],
      [85.2, -22.7, -35, 0, 'agua'],
      [460, -480, 12, 0, 'reja'],
    ]) {
      const p = { x: X + x, z: Z + z, yaw: Math.PI / 2, vehicle: 'voet', bici };
      assert.ok(espacio.free(p));
      assert.equal(espacio.move(p, dx, dz)?.kind, tipo);
      assert.ok(espacio.free(p));
      assert.ok(Math.abs(p.x - X - x) < Math.abs(dx));
    }
});
test('Control independiente en grados del primer vértice OSM y de la malla, tolerancia 3 m', () => {
  const scene = new Scene(),
    v = vistaParque(parque(d), { scene, origen: { x: X, z: Z }, player: { x: X, z: Z } });
  for (const [tipo, id, lon, lat] of [
    ['agua', 23592329, -74.0937048, 4.6616522],
    ['edificio', 24237094, -74.0942437, 4.6608534],
    ['cancha', 24546983, -74.0896975, 4.6620062],
    ['senda', 61758927, -74.093161, 4.6618722],
  ]) {
    const x = (lon + 81.9) * 110585.9 - X,
      z = (13.5 - lat) * 111195.1 - Z;
    const [u, w] = d[tipo].find((e) => e[0] === id)[1][0];
    assert.ok(Math.hypot(x - u, z - w) < 0.08);
    const b = scene.getObjectByName(tipo === 'agua' ? 'Lago' : 'Equipamiento').geometry.attributes.position;
    let min = Infinity;
    for (let i = 0; i < b.count; i++) min = Math.min(min, Math.hypot(x - b.getX(i), z - b.getZ(i)));
    assert.ok(min < 3, tipo);
  }
  v.dispose();
});

test('Las curvas unen sus dos cintas en el vértice medido, sin cuñas de pasto', () => {
  const scene = new Scene();
  const v = vistaParque(parque(d), { scene, origen: { x: X, z: Z }, player: { x: X, z: Z } });
  const b = scene.getObjectByName('Equipamiento').geometry.attributes.position;
  const curva = d.senda.find((e) => e[0] === 61758927)[1][14];
  let juntas = 0;
  for (let i = 0; i < b.count; i++)
    if (Math.hypot(b.getX(i) - curva[0], b.getZ(i) - curva[1]) < 0.001) juntas++;
  assert.ok(juntas >= 2);
  v.dispose();
});
test('Árboles de la orilla: ramas reales y follaje recortado en vez de sólidos', () => {
  const scene = new Scene(),
    v = vistaParque(parque(d), { scene, origen: { x: X, z: Z }, player: { x: X + 75, z: Z - 20 } });
  v.actualizar();
  const ramas = scene.getObjectByName('Ramas'),
    copa = scene.getObjectByName('Bosque');
  const cerca = scene.getObjectByName('Troncos'),
    lejos = scene.getObjectByName('Troncos lejanos');
  assert.equal(cerca.count + lejos.count, d.arbol.length);
  assert.ok(lejos.count > cerca.count && lejos.geometry.index.count < cerca.geometry.index.count);
  assert.ok(ramas?.count > 10);
  assert.ok(copa.material.alphaTest > 0.1 && copa.count > 0);
  for (const m of [ramas, copa]) assert.ok(m.instanceMatrix.array.every(Number.isFinite));
  v.dispose();
});
import { compactar, abrirBloque } from '../src/continente/compactar.js';
test('El trabajador recupera segmentos partidos, edificios con patio y precisión nacional', () => {
  const r = {
    line: [
      [863142.125, 983120.1],
      [863146.9, 983122.7],
      [863155, 983129],
    ],
  };
  const b = {
    roads: [r],
    tramos: [
      [r, r.line[0], r.line[1], 0],
      [r, r.line[1], [863150, 983125], 1],
    ],
    buildings: [{ id: 42, n: 2, levels: 3, ring: r.line, holes: [r.line.slice().reverse()] }],
  };
  const esperado = structuredClone(b);
  compactar(b);
  assert.ok(!b.tramos && !b.buildings);
  assert.deepEqual(abrirBloque(b).tramos, esperado.tramos);
  assert.deepEqual(abrirBloque(b).buildings, esperado.buildings);
});
import { panorama } from '../src/continente/horizonte.js';
test('El horizonte conserva la pendiente aparente del DEM y la pradera se renueva al andar', () => {
  const datos = panorama((x, z) => (x >= X + 6000 ? 3151.5 : 2551.5), X, Z, 2551.5);
  assert.ok(Math.abs(datos[512 * 4] / 1600 - 0.1) < 0.002);
  const scene = new Scene(),
    ctx = { scene, origen: { x: X, z: Z }, player: { x: X + 75, z: Z - 20 } };
  const v = vistaParque(parque(d), ctx);
  v.actualizar();
  const pasto = scene.getObjectByName('Hierba');
  assert.ok(pasto.count > 100);
  const antes = pasto.instanceMatrix.version;
  ctx.player.x += 10;
  v.actualizar();
  assert.ok(pasto.instanceMatrix.version > antes);
  v.dispose();
});
import { alquilar, navegar, devolver, navegable, paseos } from '../src/continente/pedales.js';
test('Pedales: alquilar, impulsar, girar, detenerse ante obstáculos y volver a tierra', () => {
  const a = parque(d);
  for (const plazas of [2, 4]) {
    const p = { x: X + 76, z: Z - 19, y: a.suelo, yaw: 0, mode: 'voet', vehicle: 'voet' },
      estado = { cash: 30000 };
    assert.ok(!alquilar(a, p, estado, plazas, 3));
    assert.equal(estado.cash, 30000);
    assert.ok(alquilar(a, p, estado, plazas, 14));
    assert.equal(p.bote.plazas, plazas);
    assert.equal(estado.cash, plazas === 2 ? 10000 : 5000);
    assert.ok(!alquilar(a, p, estado, plazas, 14));
    const x = p.x,
      yaw = p.yaw;
    for (let i = 0; i < 100; i++) navegar(a, p, { throttle: 1, steer: 0.08 }, 0.1);
    assert.ok(p.x < x - 9 && p.yaw !== yaw && p.speed < 3);
    for (let i = 0; i < 600; i++) navegar(a, p, { throttle: 1 }, 0.1);
    assert.ok(navegable(a, p.x - X, p.z - Z, plazas));
    assert.equal(p.speed, 0);
    devolver(p);
    assert.equal(p.x, X + 76);
    assert.equal(p.z, Z - 19);
    assert.ok(!a.contacto(p.x, p.z, 0.32) && !p.busy);
  }
  assert.ok(!navegable(a, -196, 213, 2));
  assert.ok(!navegable(a, -212, 152, 2));
  assert.ok(!navegable(a, 75, -20, 2));
  assert.ok(paseos(0, 14, 0).length > paseos(1, 7, 0).length);
  for (let t = 0; t < 1200; t += 3)
    for (const b of paseos(0, 14, t)) assert.ok(navegable(a, b.x, b.z, b.plazas));
});
import { espejo } from '../src/continente/reflejo.js';
test('Orilla y dosel del agua se derivan de anillos y árboles locales', () => {
  const tex = espejo(d),
    { data, width } = tex.image;
  const indice = (x, z) => 4 * (Math.floor((z + 400) / 2) * width + Math.floor((x + 512) / 2));
  assert.ok(data[indice(72.6, -18.1) + 1] > 160);
  assert.equal(data[indice(31, -32) + 1], 0);
  assert.ok(data[indice(79, -20.1)] > 0);
  tex.dispose();
});
import { reparto, concierto } from '../src/continente/parque-vida.js';
test('Domingo completo: ningún cruce de peatones, carros, patinadores y ciclistas', () => {
  const a = parque(d),
    visita = reparto(a);
  let solapes = 0,
    contados = 0;
  const tipos = new Set();
  for (let minuto = 0; minuto < 1440; minuto++) {
    const personas = visita(0, minuto / 60, minuto * 60);
    for (let i = 0; i < personas.length; i++) {
      const p = personas[i];
      tipos.add(p.tipo);
      contados++;
      for (let j = 0; j < i; j++) {
        const q = personas[j];
        if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < (p.radio + q.radio) ** 2) solapes++;
      }
    }
  }
  for (const tipo of ['carro', 'ciclista', 'niño', 'peatón', 'patinador']) assert.ok(tipos.has(tipo));
  assert.ok(contados > 100000);
  assert.equal(solapes, 0);
  assert.ok(concierto(6, 20, true) && !concierto(0, 14, true) && !concierto(6, 20, false));
});
import { amarres } from '../src/continente/pedales.js';
import { silueta } from '../src/continente/horizonte.js';
test('Amarres separados del muelle, de otros cascos y del tráfico', () => {
  for (const plazas of [2, 4]) {
    const [x, z] = amarres[plazas];
    assert.ok(navegable({ d }, x, z, plazas));
    for (let i = 0; i < 1200; i++)
      for (const b of paseos(0, 13, i)) assert.ok(Math.hypot(x - b.x, z - b.z) > 4.3);
  }
  assert.ok(Math.hypot(amarres[2][0] - amarres[4][0], amarres[2][1] - amarres[4][1]) > 4.3);
});
test('La silueta solo recibe las huellas orientales y respeta sus pisos', () => {
  const casas = [
    {
      ring: [
        [1600, -8],
        [1610, 8],
        [1600, 8],
      ],
      levels: 12,
    },
  ];
  const perfil = silueta(casas, () => 0, 0, 0, 0);
  assert.equal(perfil[512], 36);
  assert.equal(perfil[12], 0);
});
test('las lámparas ocupan el ancho de su poste y no el del reflector',()=>{
  const p=parque(d);
  for(const [,[[x,z]]] of d.luz) assert.ok(p.contacto(x+X,z+Z,.32));
});
