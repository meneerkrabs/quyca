import test from 'node:test';
import { fresh } from '../src/game/state.js';
import { efectuar } from '../src/lugares/compra.js';
import { mover } from '../src/lugares/paseo.js';
import { detalles } from '../src/lugares/volumen.js';

test('El saldo y el descanso son los de la partida, no contadores paralelos', () => {
  const estado = fresh(),
    reloj = { hours: 14, day: 1 };
  estado.hours = 14;
  estado.energy = 15;
  const datos = new Map();
  const almacenamiento = { getItem: (k) => datos.get(k), setItem: (k, v) => datos.set(k, v) };
  const pagar = (a) => efectuar(estado, reloj, 'partida', almacenamiento, a);
  assert.ok(pagar('Comer'));
  assert.ok(estado.energy > 15 && estado.cash < 85000);
  assert.ok(pagar('Dormir'));
  assert.equal(estado.energy, 100);
  assert.equal(reloj.hours, 7);
  assert.equal(JSON.parse(datos.get('partida')).cash, estado.cash);
  const antes = estado.cash;
  assert.equal(pagar('Tanquear'), false);
  assert.equal(estado.cash, antes);
  almacenamiento.setItem = () => {
    throw Error('sin cuota');
  };
  assert.equal(pagar('Comer'), false);
  assert.equal(estado.cash, antes);
});
test('Caminar en ambos ejes sin atravesar muebles', () => {
  const p = { x: 0, z: -1, yaw: 0 };
  const obstaculos = [[-0.5, -2.2, 0.5, -1.5]];
  mover(p, 0, 1, 1, obstaculos);
  assert.ok(p.z > -1.5);
  mover(p, 1, 0, 1, obstaculos);
  assert.ok(p.x > 1);
});
test('Variaciones estables y volumen específico por formato', () => {
  const l = { id: 'w12', formato: 'templo', cristiano: true };
  assert.deepEqual(detalles(l, 6), detalles(l, 6));
  assert.notDeepEqual(detalles(l, 6), detalles({ ...l, formato: 'hotel' }, 6));
  assert.ok(detalles(l, 6).some((b) => b[1] > 7));
});
import { plantilla, acciones } from '../src/lugares/sala.js';
import { rotulo, frente } from '../src/lugares/fachadas.js';

import { visibles } from '../src/lugares/fachadas.js';

test('Un solo nombre en la puerta y la sala, sin acceso si desaparece el volumen', () => {
  const l = {
    id: 'w1',
    nombre: 'Makro',
    formato: 'tienda',
    estado: 'registrado',
    edificio: 'a:1',
    puerta: [5, -1.2, Math.PI],
    area: 100,
  };
  assert.equal(plantilla(l).lema, rotulo(l));
  assert.deepEqual(visibles([l], new Map(), { x: 5, z: -1 }), []);
  const r = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];
  const cerca = visibles([{ ...l, id: 'w2', nombre: '' }, l], new Map([['a:1', r]]), { x: 5, z: -1 });
  assert.deepEqual(cerca.map(rotulo), ['Makro']);
});

test('Un acceso en una esquina no deja el letrero en el aire', () => {
  const l = { puerta: [10.8, 10.8, Math.PI / 4], area: 100 };
  const f = frente(l, [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ]);
  assert.ok(f && f.ancho <= 4 && Math.min(f.x, f.z) <= 10 - f.ancho / 2);
  assert.equal(frente(l, []), null);
});

test('Las salas respetan el formato y las restricciones', () => {
  for (const formato of [
    'descuento',
    'supermercado',
    'hipermercado',
    'tienda',
    'corrientazo',
    'cadena',
    'café',
    'panadería',
    'hotel',
    'hostal',
    'gasolinera',
    'templo',
    'museo',
    'farmacia',
    'estadio',
  ]) {
    const l = { formato, area: 90, estado: 'registrado', puerta: [1, 2, 0] };
    assert.ok(plantilla(l).ancho >= 6);
    assert.ok(acciones(l));
    assert.equal(acciones({ ...l, estado: 'restringido' }), null);
    assert.equal(acciones({ ...l, puerta: null }), null);
    assert.ok(rotulo(l).length);
  }
});
import assert from 'node:assert/strict';
import { barrio, buscar } from '../src/lugares/carga.js';

test('Un fallo no es una tesela vacía y se cancela al salir', async () => {
  let intentos = 0,
    señal;
  const b = barrio(async (id, signal) => {
    if (id === 'vacía') return [];
    if (id === 'tarde') {
      señal = signal;
      return new Promise(() => {});
    }
    if (!intentos++) throw Error('sin red');
    return [{ id: 'n4' }];
  });
  b.ver(['a', 'vacía', 'tarde'], 0);
  await new Promise(setImmediate);
  assert.equal(b.datos.get('a').error.message, 'sin red');
  assert.deepEqual(b.datos.get('vacía').lista, []);
  b.ver(['a'], 6000);
  await new Promise(setImmediate);
  assert.ok(señal.aborted);
  assert.equal(b.datos.size, 1);
  assert.equal(b.datos.get('a').lista[0].id, 'n4');
  b.ver([], 7000);
  assert.equal(b.datos.size, 0);
});
test('Buscar sin tildes y por municipio', () => {
  assert.equal(
    buscar([['D1', 'descuento', 'Bogotá', 1, 2, 'shop:supermarket', false]], 'bogota d1').length,
    1,
  );
});
import { vecindad } from '../src/lugares/carga.js';
test('La tesela densa solo abre las celdas que rodean la puerta', () => {
  const l = {
    id: '1',
    x: 90,
    z: 30,
    puerta: [5000, 100, 0, 5001, 100],
    nombre: 'Caja #1',
    formato: 'comercio',
    estado: 'registrado',
  };
  const ver = vecindad([l]);
  assert.equal(ver(90, 30).length, 0);
  assert.equal(ver(5100, 100)[0].nombre, l.nombre);
  assert.equal(ver(4900, 100)[0].puerta[0], 5000);
});
import { despejar, isla } from '../src/lugares/fachadas.js';
import { surtido } from '../src/lugares/comercio.js';
test('Siete montajes de comercio sin letrero de categoría', () => {
  const estilos = new Set();
  for (const f of ['ropa', 'ferretería', 'muebles', 'repuestos', 'fruver', 'peluquería', 'carnicería']) {
    const cajas = [];
    const add = (...a) => cajas.push(a);
    surtido(f, 7, 9, { box: add, round: add, sign: () => assert.fail() }, '#abc');
    estilos.add(JSON.stringify(cajas));
  }
  assert.equal(estilos.size, 7);
});
test('Respeta calzada y despeja copa, tronco y rótulo', () => {
  const frente = { x: 0, z: 0, yaw: 0, ancho: 6 };
  const t = { x: 0, z: 2 },
    m = { instanceMatrix: { array: new Float32Array(16).fill(1) } };
  const bloques = [{ datos: { trees: [t], visibles: [0] }, meshArboles: m }];
  despejar(bloques, [{ frente }]);
  assert.ok(t.oculto);
  assert.ok(m.instanceMatrix.array.every(v => v === 0));
  despejar(bloques, []);
  assert.ok(m.instanceMatrix.array.every(v => v === 1));
  const espacio = { at: () => null, free: () => true, ground: () => 0 };
  assert.ok(isla(frente, espacio, 0));
  espacio.at = (x, z) => z > 2;
  assert.ok(!isla(frente, espacio, 0));
});
import { compactar, abrirBloque } from '../src/continente/compactar.js';
test('Compactar decímetros conserva exactamente patios y esquinas', () => {
  const x = 713293.47,
    z = 923482.56;
  const b = {
    roads: [],
    tramos: [],
    buildings: [
      {
        id: 8,
        levels: 2,
        n: 2,
        ring: [
          [x + 0.3, z + 1.7],
          [x + 30, z],
          [x, z],
        ],
        holes: [
          [
            [x + 2, z],
            [x + 1, z + 0.2],
            [x, z + 0.3],
          ],
        ],
      },
    ],
  };
  const original = structuredClone(b.buildings);
  compactar(b, x, z);
  assert.ok(b.casas instanceof Int32Array);
  assert.deepEqual(abrirBloque(b).buildings, original);
});
