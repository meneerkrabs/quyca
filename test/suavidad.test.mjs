import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext } from '../src/context.js';
import { controller } from '../src/drive/control.js';
import { DT } from '../src/drive/physics.js';

for (const hz of [60, 90, 120, 144]) test(`Paso fijo y dibujo a ${hz} Hz`, () => {
  const ctx = makeContext({ buildings: [], areas: [], roads: [], height: () => 1, onLand: () => true,
    spawn: { x: 0, z: 0, yaw: 0, vehicle: 'voet', mode: 'voet' } });
  const drive = controller(ctx);
  ctx.input.throttle = 1;
  ctx.player.speed = 1.85;
  drive.update(DT);
  let anterior = drive.pose?.z ?? ctx.player.z;
  for (let i = 0; i < hz * 4; i++) {
    const dt = (i % 2 ? 1.21 : .79) / hz;
    drive.update(dt);
    const z = drive.pose?.z ?? ctx.player.z;
    assert.ok(Math.abs(anterior - z - dt * 1.85) < 1e-8);
    anterior = z;
  }
  assert.ok(Math.abs(ctx.player.z + (4 + DT) * 1.85) < 1e-8);
  ctx.bus.emit('teleport', { x: 20, z: 30 });
  assert.equal(drive.pose.z, ctx.player.z);
});
import * as THREE from 'three';
import { follow } from '../src/drive/camera.js';

test('La cámara salva el escalón de Bogotá y respeta la pared al retroceder', () => {
  const camera = new THREE.PerspectiveCamera();
  const player = { x: 0, y: 1.34, z: 3, yaw: 0, vehicle: 'motor', speed: 14 };
  const ground = (x, z) => z > 0 ? 1.34 : 0;
  const mirar = follow({ THREE, camera, player, input: {} }, { ground, wall: (x,z,r) => z+r >= 11 });
  let previa;
  for (let i = 0; i < 240; i++) {
    player.z -= player.speed * DT;
    if (i === 85) player.speed = -12;
    player.y = ground(0, player.z);
    mirar(DT);
    const distancia = camera.position.z - player.z;
    assert.ok(camera.position.z < 11);
    assert.ok(distancia > 1 && (!previa || Math.abs(distancia - previa) <= .25), `${i}: ${previa} a ${distancia}`);
    previa = distancia;
  }
});
import { plataforma } from '../src/continente/vias.js';

test('Una acera superpuesta no sustituye la calzada de la carrera en Bogotá', () => {
  const via = { kind: 'tertiary', width: 6.5, line: [[0,0],[0,30]], cotas: [2639.39,2639.39] };
  const anden = { kind: 'footway', width: 2, line: [[2,0],[2,30]], cotas: [2638.04,2638.04] };
  const h = plataforma([via, anden], () => 2638, { x: 2, z: 10, yaw: 0 });
  for (let x = 0; x <= 3.25; x += .05) assert.equal(h(x, 10, false, 2639.52), 2639.39);
});
import { despejar } from '../src/lugares/fachadas.js';
test('Salida de la calzada 49628822 al sendero 99977046 en Cartagena', () => {
  const via = { width: 8, line: [[702405.6,342347.25],[702394.6,342358.5]], cotas: [4.687,5.245] };
  const senda = { width: 2, line: [[702398.3,342347.75],[702391.4,342355]], cotas: [4.536,4.997] };
  const p = { x: 702392.912, z: 342354.551, yaw: .719 };
  const h = plataforma([via, senda], () => 5, p);
  let y = h(p.x, p.z, false, 5.187);
  assert.equal(h.via(p.x,p.z,y), via);
  for (let i=0; i<30; i++) {
    p.x -= .044;
    p.z -= .049;
    const siguiente = h(p.x, p.z, false, y);
    const distancia = Math.abs((p.x-702391.4)*7.25 + (p.z-342355)*6.9) / Math.hypot(7.25,6.9);
    assert.equal(h.via(p.x,p.z,y), distancia <= 1 ? senda : undefined);
    assert.ok(Math.abs(siguiente-y) < .15, `${y} a ${siguiente}`);
    y = siguiente;
  }
  assert.ok(Math.abs(y-4.927) < .01);
});
import { arbolado, plantar } from '../src/continente/arbolado.js';

test('Un lote por bloque, sin árboles en la calzada y sin recursos al salir', () => {
  const trees = Array.from({ length: 100 }, (_, x) => ({ x, z: 5, r: .21 }));
  const visibles = [];
  const datos = plantar({ height: () => 2600 }, { trees, tramos: [[{ width: 6 }, [20,0], [20,10]]] }, 0, 0, visibles);
  assert.equal(datos.length / 3, 93);
  assert.equal(trees.length, 100);
  const vivero = arbolado();
  const m = vivero.bloque(datos, 0, 0);
  assert.ok(m.isInstancedMesh && m.count === 93);
  assert.ok(m.geometry.index.count / 3 <= 72);
  const especies = new Set();
  for (let i = 0; i < m.count; i++) especies.add(m.geometry.attributes.especie.getX(i));
  assert.ok(especies.size >= 5);
  const originales = m.instanceMatrix.array.slice();
  const bloques = [{ datos: { trees, visibles }, meshArboles: m }];
  despejar(bloques, [{ frente: { x: 29, z: 5, yaw: 0, ancho: 4 } }]);
  assert.ok(trees[29].oculto);
  assert.ok(m.instanceMatrix.array.slice(22*16, 23*16).every(v => v === 0));
  assert.deepEqual(m.instanceMatrix.array.slice(29*16, 30*16), originales.slice(29*16, 30*16));
  despejar(bloques, []);
  assert.deepEqual(m.instanceMatrix.array, originales);
  let bajas = 0;
  for (const o of [m, m.geometry, m.material, m.material.map]) o.addEventListener('dispose', () => bajas++);
  vivero.quitar(m);
  vivero.dispose();
  assert.equal(bajas, 4);
});
import { dividir, calles } from '../src/continente/malla.js';

test('La franja de desgaste conserva el ancho de la vía y deja las marcas intactas', () => {
  const r = { line: [[0,0],[0,10]], width: 6, kind: 'primary', cotas: [8,8] };
  const g = calles({}, { tramos: [[r,...r.line,0]], trees: [] }, 0, 0);
  assert.equal(g.position[0], -3);
  assert.equal(g.position[6], 3);
  assert.deepEqual([...g.borde.slice(0, 4)], [-1,-1,1,1]);
  assert.ok(g.borde.slice(4).every(k => k === 0));
});
test('El desgaste del acceso 403090395 no cruza la Avenida Carrera 68', () => {
  const nodo = [861450.9,984557.6];
  const roads = [
    { line: [[861453.6,984545.4],nodo], kind: 'service', width: 4 },
    { line: [[861460.2,984548.1],[...nodo]], kind: 'primary', width: 9 },
    { line: [[...nodo],[861424.9,984583.8]], kind: 'primary', width: 9 },
  ];
  for (const r of roads) r.cotas = [2550,2550];
  const t = { X0: 861000, Z0: 984200, dx: 30, dz: 30 };
  const bloques = dividir(t, { roads, buildings: [], areas: [], trees: [] });
  const g = calles(t, bloques.find(b => b.tramos.length), t.X0, t.Z0);
  assert.ok(g.borde.slice(0, 4).every(k => k === 0));
});
test('Una fachada paralela fuera del brazo no acerca la cámara a la cabeza', () => {
  const camera = new THREE.PerspectiveCamera();
  const player = { x: 0, y: 0, z: 0, yaw: 0, vehicle: 'motor', speed: 8 };
  const mirar = follow({ THREE, camera, player, input: {} }, {
    ground: () => 0, wall: (x,z,r) => x+r > .84,
  });
  for (let i=0; i<120; i++) {
    player.z -= player.speed*DT;
    mirar(DT);
    assert.ok(camera.position.z-player.z > 5);
  }
});

test('Un cambio de destino externo y una caída descartan la muestra anterior', () => {
  const ctx = makeContext({ buildings: [], areas: [], roads: [], height: () => 1, onLand: () => true,
    spawn: { x: 0, z: 0, yaw: 0, vehicle: 'motor', mode: 'voertuig' } });
  const drive = controller(ctx);
  ctx.input.throttle = 1;
  drive.update(2*DT);
  ctx.player.fall = .4;
  assert.equal(drive.pose, ctx.player);
  ctx.player.fall = 0;
  ctx.player.z = 800000;
  drive.update(DT/2);
  assert.equal(drive.pose.z, ctx.player.z);
});
import { geometria } from '../src/continente/carga.js';

test('Tres bytes por normal de superficie sin perder la pendiente', () => {
  const g = geometria({ position: new Float32Array([0,0,0, 0,0,1, 1,.1,0]),
    color: new Uint8Array(9), index: new Uint16Array([0,1,2]) });
  const normal = g.attributes.normal;
  assert.equal(normal.array.byteLength, 9);
  assert.ok(Math.abs(normal.getX(0) + .0995) < .004);
  assert.ok(Math.abs(normal.getY(0) - .995) < .004);
  g.dispose();
});

test('Entre un talud y una pared la cámara queda por encima del suelo', () => {
  for (const borde of [.2, .36, .6]) for (const muro of [.72, 1, 1.4, 1.9]) for (const alto of [1, 2.5, 3.5]) {
    const camera = new THREE.PerspectiveCamera();
    const player = { x: 0, y: 0, z: 0, yaw: 0, vehicle: 'motor', speed: 0 };
    const ground = (x, z) => z >= borde ? alto : 0;
    const mirar = follow({ THREE, camera, player, input: {} }, { ground, wall: (x,z,r) => z+r >= muro });
    for (let i = 0; i < 120; i++) {
      mirar(DT);
      const { x, y, z } = camera.position;
      assert.ok(z < muro);
      assert.ok(y >= ground(x, z) + .3, `talud ${borde}/${alto}, pared ${muro}: cámara ${y.toFixed(2)}`);
    }
  }
});

test('Tras un salto de lugar la cámara no arrastra el brazo recogido', () => {
  const camera = new THREE.PerspectiveCamera();
  const player = { x: 0, y: 0, z: 0, yaw: 0, vehicle: 'voet', speed: 0 };
  const mirar = follow({ THREE, camera, player, input: {} }, { ground: () => 0, wall: (x,z,r) => x < 50 && z+r >= 1.2 });
  for (let i = 0; i < 60; i++) mirar(DT);
  assert.ok(camera.position.z < 1.2);
  player.x = 100;
  mirar(DT);
  const largo = camera.position.z;
  assert.ok(largo > 3, `brazo ${largo}`);
  for (let i = 0; i < 60; i++) mirar(DT);
  assert.ok(Math.abs(camera.position.z - largo) < .1);
});
