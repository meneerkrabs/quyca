import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCruce, actuar, avanzar, posicion } from '../src/muelles/cruce.js';

for (const medio of ['mar', 'río']) {
  for (let altura = 1; altura <= 15; altura++) {
    test(`Muelle ficticio de ${medio} ${altura}: recorrido completo sin saltos`, () => {
      const inicio = crearCruce({ medio, altura, nivel: altura });
      let estado = actuar(inicio, 'embarcar');
      assert.deepEqual(posicion(estado), { paso: 0, altura });
      assert.equal(actuar(estado, 'embarcar'), estado);
      for (let paso = 1; paso <= 4; paso++) {
        estado = avanzar(estado, altura);
        assert.deepEqual(posicion(estado), { paso, altura });
        assert.equal(estado.fase, paso === 4 ? 'barco' : 'embarque');
      }
      assert.equal(actuar(estado, 'embarcar'), estado);
      assert.equal(avanzar(estado, altura).fase, 'barco');
      estado = actuar(estado, 'volver');
      assert.equal(posicion(estado).paso, 4);
      for (let paso = 3; paso >= 0; paso--) {
        estado = avanzar(estado, altura);
        assert.equal(posicion(estado).paso, paso);
        assert.equal(estado.fase, paso === 0 ? 'muelle' : 'regreso');
      }
      assert.deepEqual(estado, inicio);
      assert.equal(inicio.fase, 'muelle');

      const signo = medio === 'mar' ? 1 : -1;
      const extremo = altura + signo * 4;
      estado = actuar(inicio, 'embarcar');
      estado = avanzar(estado, extremo);
      assert.deepEqual(posicion(estado), { paso: 1, altura: altura + signo / 4 });
      estado = avanzar(estado, extremo);
      assert.equal(estado.fase, 'muelle');
      assert.equal(actuar(estado, 'embarcar'), estado);
      estado = avanzar(estado, altura);
      estado = actuar(estado, 'embarcar');
      for (let i = 0; i < 4; i++) estado = avanzar(estado, altura);
      for (let i = 1; i <= 4; i++) {
        estado = avanzar(estado, extremo);
        assert.deepEqual(posicion(estado), { paso: 4, altura: altura + signo * i });
      }
      estado = actuar(estado, 'volver');
      for (let paso = 3; paso >= 0; paso--) {
        assert.equal(actuar(estado, 'embarcar'), estado);
        assert.equal(actuar(estado, 'volver'), estado);
        estado = avanzar(estado, extremo);
        assert.deepEqual(posicion(estado), { paso, altura: altura + signo * paso });
      }
      assert.equal(estado.fase, 'muelle');
    });
  }
}

test('La vuelta voluntaria no cambia la posición ni permite retomar el embarque', () => {
  const inicio = Object.freeze(crearCruce({ medio: 'río', altura: 2, nivel: 2 }));
  assert.equal(actuar(inicio, 'volver'), inicio);
  const salida = actuar(inicio, 'embarcar');
  assert.deepEqual(actuar(salida, 'volver'), inicio);
  const mitad = avanzar(avanzar(salida, 2), 2);
  const vuelta = actuar(mitad, 'volver');
  assert.deepEqual(posicion(vuelta), posicion(mitad));
  assert.equal(actuar(vuelta, 'embarcar'), vuelta);
  assert.equal(avanzar(vuelta, 3).paso, 1);
  assert.equal(avanzar(avanzar(vuelta, 3), 4).fase, 'muelle');
});

test('Se rechazan niveles ajenos al tablero y medios desconocidos', () => {
  const ficha = { medio: 'mar', altura: 0, nivel: 0 };
  assert.throws(() => crearCruce({ ...ficha, medio: 'otro' }), RangeError);
  assert.throws(() => crearCruce({ ...ficha, altura: NaN }), RangeError);
  for (const nivel of [NaN, Infinity, '0', 5, -5]) {
    assert.throws(() => crearCruce({ ...ficha, nivel }), RangeError);
    assert.throws(() => avanzar(crearCruce(ficha), nivel), RangeError);
  }
});
