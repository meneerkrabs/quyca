import test from 'node:test';
import assert from 'node:assert/strict';
import { crearRueda, actuar, avanzar, vista, vueltaMs } from '../src/rueda/modelo.js';

function preparar() {
  let r = crearRueda();
  for (const id of [1, 2, 3]) r = actuar(r, 'esperar', id);
  return actuar(actuar(r, 'subir', 1), 'subir', 2);
}

function salir() {
  return actuar(actuar(actuar(preparar(), 'revisar', 1), 'revisar', 2), 'partir');
}

test('rueda: fila por turno, dos puestos distintos y sin duplicados', () => {
  const inicio = crearRueda();
  const fila = actuar(actuar(inicio, 'esperar', 1), 'esperar', 2);
  assert.deepEqual(inicio.fila, []);
  assert.equal(actuar(fila, 'subir', 2), fila);
  assert.equal(actuar(fila, 'esperar', 1), fila);
  const r = preparar();
  assert.deepEqual(r.fila, [3]);
  assert.deepEqual(r.cabina, [1, 2]);
  assert.equal(actuar(r, 'esperar', 2), r);
  assert.equal(actuar(r, 'subir', 3), r);
});

test('rueda: se puede dejar la fila sin cambiar la cabina durante el viaje', () => {
  const r = salir();
  for (const id of [undefined, 0, -1, 1.5, '4', NaN]) assert.equal(actuar(r, 'esperar', id), r);
  const espera = actuar(r, 'esperar', 4);
  assert.deepEqual(espera.fila, [3, 4]);
  assert.equal(actuar(espera, 'retirarse', 1), espera);
  assert.deepEqual(actuar(espera, 'retirarse', 3), { ...r, fila: [4] });
  assert.deepEqual(r.fila, [3]);
});

test('rueda: cada ocupante requiere su propia revisión antes de partir', () => {
  const vacia = crearRueda();
  assert.equal(actuar(vacia, 'partir'), vacia);
  const r = actuar(preparar(), 'revisar', 1);
  for (const id of [1, 3]) assert.equal(actuar(r, 'revisar', id), r);
  assert.equal(actuar(r, 'partir'), r);
  const cambio = actuar(actuar(r, 'bajar', 1), 'subir', 3);
  assert.deepEqual(cambio.cabina, [2, 3]);
  assert.equal(actuar(actuar(cambio, 'revisar', 2), 'partir').fase, 'embarque');
  assert.equal(salir().fase, 'viaje');
});

test('rueda: no se baja en marcha, se detiene una sola vez y conserva la fila', () => {
  const r = avanzar(salir(), vueltaMs - 1);
  assert.equal(r.fase, 'viaje');
  for (const accion of ['bajar', 'partir', 'revisar']) assert.equal(actuar(r, accion, 1), r);
  const fin = avanzar(r, 1);
  assert.equal(fin.fase, 'desembarque');
  assert.equal(avanzar(fin, vueltaMs), fin);
  const uno = actuar(fin, 'bajar', 2);
  assert.equal(actuar(uno, 'subir', 3), uno);
  assert.equal(actuar(uno, 'partir'), uno);
  const nuevo = actuar(uno, 'bajar', 1);
  assert.deepEqual(nuevo, actuar(crearRueda(), 'esperar', 3));
  const solo = actuar(actuar(nuevo, 'subir', 3), 'revisar', 3);
  assert.equal(actuar(solo, 'partir').fase, 'viaje');
});

test('rueda: pasos de milisegundos irregulares equivalen a un solo salto', () => {
  const r = salir();
  for (const dt of [-1, NaN, Infinity, '10', 0.1]) assert.equal(avanzar(r, dt), r);
  for (const total of [1, 15237, vueltaMs - 1, vueltaMs, vueltaMs * 3]) {
    let actual = r;
    for (let t = 0; t < total;) {
      const dt = Math.min(total - t, 1 + t % 73);
      actual = avanzar(actual, dt);
      t += dt;
    }
    assert.deepEqual(actual, avanzar(r, total));
    assert.deepEqual(vista(actual), vista(avanzar(r, total)));
  }
  assert.deepEqual(avanzar(r, vueltaMs * 3), avanzar(r, vueltaMs));
});

test('rueda: una órbita continua con cámara fija opcional sin alterar el viaje', () => {
  const r = salir();
  const base = vista(r);
  let anterior = -1;
  for (let i = 0; i <= 100; i++) {
    const paso = avanzar(r, vueltaMs * i / 100);
    const v = vista(paso);
    assert.ok(v.angulo > anterior);
    anterior = v.angulo;
    assert.ok(Math.abs(Math.hypot(v.x, v.y - 8) - 8) < 1e-10);
    assert.deepEqual(vista(paso, true), { ...v, camara: vista(r, true).camara });
    if (i === 50) {
      assert.equal(v.y, 16);
      assert.notDeepEqual(v.camara, base.camara);
    }
  }
  assert.equal(anterior, 2 * Math.PI);
  assert.deepEqual(vista(avanzar(r, vueltaMs)), { ...base, angulo: anterior });
});
