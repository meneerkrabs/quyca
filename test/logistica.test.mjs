import test from 'node:test';
import assert from 'node:assert/strict';
import * as carga from '../src/carga/logistica.js';

test('la venta no puede agotar la reserva de misión aunque se corte toda entrada', () => {
  const tienda = carga.abrirTienda('tienda', 'café', 2);
  const lote = carga.despachar(pedido);
  const aislado = carga.avanzar(lote, red, 10, ['campo']);
  assert.throws(() => carga.recibir(tienda, aislado), /pendiente/);
  assert.throws(() => carga.retirar(tienda, 1), /insuficiente/);
  const recibido = carga.recibir(tienda, carga.avanzar(lote, red, 5));
  assert.equal(recibido.venta, 12);
  assert.deepEqual(carga.recibir(recibido, carga.avanzar(lote, red, 5)), recibido);
  const agotado = carga.retirar(recibido, 12);
  assert.equal(agotado.venta, 0);
  assert.equal(agotado.reserva, 2);
  assert.throws(() => carga.retirar(agotado, 1), /insuficiente/);
  const cumplida = carga.retirar(agotado, 2, 'mision');
  assert.equal(cumplida.reserva, 0);
  assert.throws(() => carga.retirar(cumplida, 1, 'mision'), /insuficiente/);
  assert.equal(carga.recibir(cumplida, carga.avanzar(lote, red, 5)).venta, 0);
  assert.equal(tienda.venta, 0);
});

test('no admite cantidades negativas, fraccionarias ni lotes ajenos', () => {
  const tienda = carga.abrirTienda('tienda', 'papa', 1);
  for (const cantidad of [-1, 0, 0.5, Infinity, NaN]) {
    assert.throws(() => carga.despachar({ ...pedido, cantidad }), RangeError);
    assert.throws(() => carga.retirar(tienda, cantidad), RangeError);
  }
  const entrega = carga.avanzar(carga.despachar(pedido), red, 5);
  assert.throws(() => carga.recibir(tienda, entrega), /ajena/);
  assert.throws(() => carga.recibir(carga.abrirTienda('otra', 'café', 1), entrega), /ajena/);
});

// Red ficticia. Los tiempos se expresan en turnos, no en horas reales.
const red = [
  { id: 'campo', de: 'finca', a: 'acopio', turnos: 2 },
  { id: 'puente', de: 'acopio', a: 'tienda', turnos: 3 },
  { id: 'loma', de: 'acopio', a: 'alto', turnos: 4 },
  { id: 'bajada', de: 'alto', a: 'tienda', turnos: 2 },
  { id: 'regreso', de: 'alto', a: 'acopio', turnos: 1 },
];
const pedido = { id: 'A', producto: 'café', cantidad: 12, origen: 'finca', destino: 'tienda' };

test('el desvío encarece el flete y retrasa la entrega; al reabrir se recupera la tarifa', () => {
  const inicial = carga.despachar(pedido);
  const normal = carga.cotizar(pedido, red, 1000);
  const cierre = ['puente'];
  const desvio = carga.cotizar(pedido, red, 1000, cierre);
  assert.deepEqual(normal, { turnos: 5, precio: 1000 });
  assert.equal(desvio.turnos, 8);
  assert.ok(desvio.precio > normal.precio);
  const camino = carga.avanzar(inicial, red, 1);
  const tarde = carga.avanzar(camino, red, 20, cierre);
  assert.deepEqual(tarde.recorrido, ['finca', 'acopio', 'alto', 'tienda']);
  assert.equal(tarde.llegada, desvio.turnos);
  const antes = carga.avanzar(camino, red, 1, cierre);
  assert.equal(carga.avanzar(antes, red, 10).llegada, normal.turnos);
  assert.deepEqual(carga.cotizar(pedido, red, 1000, []), normal);
  const cruzando = carga.avanzar(inicial, red, 3);
  assert.equal(carga.avanzar(cruzando, red, 2, cierre).llegada, 5);
});

test('aislamiento total: espera en acopio sin vender la carga en tránsito', () => {
  const cierres = ['puente', 'loma'];
  const espera = carga.avanzar(carga.despachar(pedido), red, 9, cierres);
  assert.deepEqual(espera.recorrido, ['finca']);
  const acopio = carga.avanzar(carga.despachar(pedido), red, 2);
  const detenido = carga.avanzar(acopio, red, 7, cierres);
  assert.equal(detenido.recorrido.at(-1), 'acopio');
  assert.equal(carga.proyectar([detenido]).entregas.length, 0);
  assert.equal(carga.avanzar(detenido, red, 3).llegada, 12);
  assert.equal(carga.cotizar(pedido, red, 1000, cierres), null);
});

test('la tienda recibe el lote original una sola vez, incluso en un salto largo', () => {
  const inicial = carga.despachar(pedido);
  const copia = structuredClone(inicial);
  const acopio = carga.avanzar(inicial, red, 2);
  assert.deepEqual(acopio.recorrido, ['finca', 'acopio']);
  const final = carga.avanzar(acopio, red, 3);
  assert.deepEqual(final.recorrido, ['finca', 'acopio', 'tienda']);
  assert.equal(final.llegada, 5);
  assert.deepEqual(final.pedido, pedido);
  assert.deepEqual(carga.avanzar(inicial, red, 100), final);
  assert.deepEqual(carga.avanzar(final, red, 1), final);
  assert.deepEqual(inicial, copia);
});

test('la vista agrupa por tramo y producto sin duplicar camiones, espera ni entregas', () => {
  const lotes = ['café', 'café', 'pescado', 'papa', 'flores'].map((producto, i) =>
    carga.despachar({ ...pedido, producto, id: String(i) }));
  for (let turno = 0; turno <= 6; turno++) {
    const estados = lotes.map(l => carga.avanzar(l, red, turno));
    for (const cerca of [[], ['campo'], ['campo', 'puente'], [], ['puente']]) {
      const vista = carga.proyectar(estados, cerca);
      const filas = [...vista.lejos, ...vista.camiones, ...vista.enNodo, ...vista.entregas];
      assert.equal(filas.reduce((s, f) => s + f.cantidad, 0), 60);
      assert.deepEqual(filas.flatMap(f => f.ids).sort(), ['0', '1', '2', '3', '4']);
      if (turno === 1 && !cerca.includes('campo')) assert.equal(vista.lejos[0].cantidad, 24);
      if (turno === 1 && cerca.includes('campo')) {
        assert.equal(vista.camiones.length, 5);
        assert.equal(vista.camiones[0].fraccion, 0.5);
      }
      if (turno >= 5) assert.equal(vista.entregas.length, 5);
    }
  }
  assert.throws(() => carga.proyectar([lotes[0], lotes[0]], []), /duplicado/);
});
