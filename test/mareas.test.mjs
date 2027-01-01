import test from 'node:test';
import assert from 'node:assert/strict';
import { marea, muestra } from '../src/mareas/index.js';

for (const [costa, alcance] of [['caribe', 1], ['pacifico', 16]]) {
  test(`${costa}: ciclo ficticio de doce horas, saltos y retroceso`, () => {
    assert.equal(marea(costa, 0).orilla, -alcance);
    assert.equal(marea(costa, 6).orilla, alcance);
    const referencia = marea(costa, 4.25);
    assert.ok(Math.abs(referencia.orilla) < alcance);
    for (const ciclos of [1000000, -1, -1000000, 0]) {
      assert.deepEqual(marea(costa, ciclos * 12 + 4.25), referencia);
    }
    assert.ok(Math.abs(marea(costa, -0.00001).orilla + alcance) < 1e-8);
  });

  test(`${costa}: agua, arena mojada y arena seca sin cortes`, () => {
    for (const hora of [0, 2.25, 6, 9.5]) {
      const { orilla, nivel } = marea(costa, hora);
      const punto = d => muestra(costa, hora, orilla + d);
      assert.equal(punto(0).suelo, nivel);
      assert.equal(punto(0).profundidad, 0);
      assert.equal(punto(-1).agua, 1);
      assert.equal(punto(-0.5).agua, 0.5);
      assert.equal(punto(0).agua, 0);
      assert.equal(punto(0).humedad, 1);
      assert.equal(punto(1).humedad, 0.5);
      assert.equal(punto(2).humedad, 0);
      for (const borde of [-1, 0, 2]) {
        const a = punto(borde - 1e-6), b = punto(borde + 1e-6);
        for (const clave of ['agua', 'humedad', 'profundidad', 'suelo', 'flotante']) {
          assert.ok(Math.abs(a[clave] - b[clave]) < 0.00001, clave);
        }
      }
    }
  });

  test(`${costa}: al saltar la hora el objeto fijo sigue en el suelo y el flotante encalla`, () => {
    for (const hora of [0, 6, -12, 120006]) {
      const { suelo, flotante, profundidad } = muestra(costa, hora, 0);
      assert.equal(suelo, 0);
      assert.equal(flotante, hora > 0 ? alcance / 16 : 0);
      assert.equal(profundidad, flotante - suelo);
    }
  });

  test(`${costa}: desde la bajamar se puede salir incluso en plena subida`, () => {
    const { salida } = marea(costa, 0);
    assert.ok(Number.isFinite(salida) && salida > alcance && salida < 40);
    for (let hora = 0; hora <= 12; hora += 0.25) {
      assert.equal(marea(costa, hora).salida, salida);
      let anterior = muestra(costa, hora, -alcance);
      for (let x = -alcance; x < salida; x += 0.25) {
        const paso = muestra(costa, hora, x);
        assert.ok(paso.suelo >= anterior.suelo && paso.suelo - anterior.suelo < 0.05);
        assert.ok(paso.profundidad >= 0 && paso.profundidad <= anterior.profundidad);
        anterior = paso;
      }
      const destino = muestra(costa, hora, salida);
      assert.equal(destino.profundidad, 0);
      assert.equal(destino.humedad, 0);
      assert.ok(destino.suelo > marea(costa, hora).nivel);
    }
  });
}

test('rechaza perfiles desconocidos y coordenadas u horas no numéricas o infinitas', () => {
  assert.throws(() => marea('constructor', 0), RangeError);
  for (const valor of [NaN, Infinity, -Infinity, '0', null, undefined]) {
    assert.throws(() => muestra('caribe', valor, 0), TypeError);
    assert.throws(() => muestra('pacifico', 0, valor), TypeError);
  }
});
