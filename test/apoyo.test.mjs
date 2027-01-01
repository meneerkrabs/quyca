import test from 'node:test';
import assert from 'node:assert/strict';
import { elegirApoyo } from '../src/apoyo/elegir.js';

const tramo = (desde, hasta, tiempo, trafico = 0, cerrado = false) =>
  ({ desde, hasta, tiempo, trafico, cerrado });

// Anillo ficticio: cada municipio tiene dos vecinos y un nodo propio de destino.
const municipios = Array.from({ length: 20 }, (_, i) => `M${i}`);
const siguiente = i => municipios[(i + 1) % municipios.length];
const red = municipios.flatMap((id, i) => [
  tramo(id, `d${id}`, 6), tramo(siguiente(i), `x${id}`, 2),
  tramo(`x${id}`, `d${id}`, 1), tramo(siguiente(i), id, 9),
  tramo(siguiente(i + 1), `d${id}`, 1), // Más rápido, pero no es vecino.
]);

for (const [i, municipio] of municipios.entries()) {
  test(`${municipio}: compara tiempos completos y solo admite vecinos directos`, () => {
    const solicitud = { municipio, destino: `d${municipio}`, tramos: red,
      vecinos: [siguiente(i), municipios.at(i - 1)], disponibles: municipios };
    assert.deepEqual(elegirApoyo(solicitud), { municipio: siguiente(i), tiempo: 3 });
    assert.deepEqual(elegirApoyo({ ...solicitud, vecinos: [] }), { municipio, tiempo: 6 });
  });
}

const elegir = (tramos, vecinos = ['B', 'A']) =>
  elegirApoyo({ municipio: 'Z', destino: 'D', vecinos, tramos, disponibles: ['Z', 'B', 'A'] });

test('sin estación propia, un vecino llega al municipio por otro sin estación', () => {
  const solicitud = { municipio: '1', destino: '1', vecinos: ['01', 'B'],
    tramos: [tramo('01', 'B', 2), tramo('B', '1', 3), tramo('C', '1', 1)] };
  assert.deepEqual(elegirApoyo({ ...solicitud, disponibles: ['01', 'C'] }),
    { municipio: '01', tiempo: 5 });
  assert.equal(elegirApoyo({ ...solicitud, disponibles: ['C'] }), null);
  assert.equal(elegirApoyo({ ...solicitud, disponibles: [] }), null);
  assert.deepEqual(elegirApoyo({ ...solicitud, disponibles: ['1'] }), { municipio: '1', tiempo: 0 });
});

test('exige listas explícitas y códigos de texto no vacíos en municipios y nodos', () => {
  const base = { municipio: 'Z', destino: 'Z', vecinos: ['A'], disponibles: ['Z'], tramos: [] };
  for (const valor of [undefined, 'A', null]) {
    assert.throws(() => elegirApoyo({ ...base, disponibles: valor }), TypeError);
    assert.throws(() => elegirApoyo({ ...base, vecinos: valor }), TypeError);
  }
  for (const codigo of ['', '  ', 1, null, undefined]) {
    for (const cambio of [{ municipio: codigo }, { destino: codigo }, { vecinos: [codigo] },
      { disponibles: ['Z', codigo] }, { tramos: [tramo(codigo, 'X', 1)] },
      { tramos: [tramo('X', codigo, 1, 0, true)] }]) {
      assert.throws(() => elegirApoyo({ ...base, ...cambio }), TypeError);
    }
  }
});

test('el tráfico acumulado cambia la elección y al despejarse vuelve la opción local', () => {
  const libre = [tramo('Z', 'X', 1), tramo('X', 'D', 1), tramo('A', 'D', 5)];
  const copia = structuredClone(libre);
  assert.deepEqual(elegir(libre), { municipio: 'Z', tiempo: 2 });
  const lento = libre.map(t => t.desde === 'A' ? t : { ...t, trafico: 2 });
  assert.deepEqual(elegir(lento), { municipio: 'A', tiempo: 5 });
  assert.deepEqual(elegir(lento, []), { municipio: 'Z', tiempo: 6 });
  assert.deepEqual(elegir(libre), { municipio: 'Z', tiempo: 2 });
  assert.deepEqual(libre, copia);
});

test('un cierre permite un desvío, pero no invertir un tramo ni atravesar un corte', () => {
  const corte = [tramo('A', 'D', 1, 0, true), tramo('D', 'Z', 1),
    tramo('A', 'X', 2), tramo('X', 'A', 1)];
  assert.deepEqual(elegir([...corte, tramo('X', 'D', 2)]), { municipio: 'A', tiempo: 4 });
  assert.equal(elegir(corte), null);
  assert.equal(elegir([]), null);
});

test('en empate gana el municipio propio y luego el menor código, sin depender del orden', () => {
  const iguales = [tramo('B', 'D', 4), tramo('A', 'D', 4)];
  assert.deepEqual(elegir([...iguales, tramo('Z', 'D', 4)]), { municipio: 'Z', tiempo: 4 });
  assert.deepEqual(elegir(iguales), { municipio: 'A', tiempo: 4 });
  assert.deepEqual(elegir(iguales.toReversed(), ['A', 'B']), { municipio: 'A', tiempo: 4 });
});

test('rechaza tiempos no positivos y demoras inválidas', () => {
  for (const valor of [-1, NaN, Infinity, '2']) {
    assert.throws(() => elegir([tramo('A', 'D', valor)]), RangeError);
    assert.throws(() => elegir([tramo('A', 'D', 1, valor)]), RangeError);
  }
  assert.throws(() => elegir([tramo('A', 'D', 0)]), RangeError);
});
