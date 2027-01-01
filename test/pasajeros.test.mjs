import test from 'node:test';
import assert from 'node:assert/strict';
import * as modelo from '../src/pasajeros/viaje.js';
const { crearViaje, actuar, reanudar } = modelo;

const copia = viaje => JSON.parse(JSON.stringify(viaje));
const pasos = ['reservar', 'entregar', 'irASala', 'abordar', 'despegar', 'aterrizar', 'desembarcar', 'recoger', 'salir'];
const opciones = { origen: 'Nubelia', destino: 'Soluna', saldos: [80] };

test('la maleta se entrega antes de abordar y se recupera al desembarcar', () => {
  let viaje = crearViaje(opciones);
  const fases = ['mostrador', 'equipaje', 'sala', 'aBordo', 'vuelo', 'enDestino', 'banda', 'salida', 'fin'];
  for (const [i, paso] of pasos.entries()) {
    const antes = copia(viaje);
    for (const otro of [...pasos, 'saltar']) {
      if (otro !== paso) assert.equal(actuar(viaje, 0, otro), viaje);
    }
    const siguiente = actuar(viaje, 0, paso);
    assert.deepEqual(viaje, antes);
    assert.equal(siguiente.fase, fases[i]);
    assert.deepEqual(siguiente.saldos, [40]);
    assert.equal(siguiente.equipaje, i === 0 || i >= 7 ? 'enMano' : i < 6 ? 'entregado' : 'enBanda');
    viaje = reanudar(copia(siguiente));
    assert.deepEqual(viaje, siguiente);
    assert.equal(actuar(viaje, 0, 'reservar'), viaje);
  }
  for (const paso of pasos) assert.equal(actuar(viaje, 0, paso), viaje);
});

const pareja = { ...opciones, saldos: [40, 95] };
const sala = 'invitacion';

test('la niebla y la tormenta aplazan la salida sin perder la primera confirmación', () => {
  let viaje = crearViaje(pareja, sala);
  for (const paso of pasos.slice(0, 4)) {
    viaje = actuar(actuar(viaje, 0, paso, sala), 1, paso, sala);
  }
  const listo = actuar(viaje, 1, 'despegar', sala);
  for (const clima of ['niebla', 'tormenta']) {
    assert.equal(modelo.cambiarClima(listo, clima, 'publica'), listo);
    const demora = modelo.cambiarClima(listo, clima, sala);
    assert.equal(demora.demora, clima);
    assert.equal(actuar(demora, 0, 'despegar', sala), demora);
    const vuelta = reanudar(copia(demora), sala);
    assert.deepEqual(vuelta, demora);
    assert.equal(actuar(vuelta, 0, 'despegar', sala), vuelta);
    assert.equal(modelo.cambiarClima(vuelta, 'otro', sala), vuelta);
    const despejado = modelo.cambiarClima(vuelta, 'despejado', sala);
    assert.deepEqual(despejado, listo);
    const vuelo = actuar(despejado, 0, 'despegar', sala);
    assert.equal(vuelo.fase, 'vuelo');
    assert.deepEqual(vuelo.saldos, [0, 55]);
    assert.equal(modelo.cambiarClima(vuelo, clima, sala), vuelo);
    assert.throws(() => reanudar({ ...vuelo, demora: clima }, sala));
  }
});

test('en pareja cada paso necesita dos confirmaciones distintas, incluso al volver', () => {
  let viaje = crearViaje(pareja, sala);
  for (const [i, paso] of pasos.entries()) {
    const primero = i % 2;
    for (const intruso of [-1, 2, '0', null]) assert.equal(actuar(viaje, intruso, paso, sala), viaje);
    const pendiente = actuar(viaje, primero, paso, sala);
    assert.equal(pendiente.esperandoA, 1 - primero);
    assert.equal(pendiente.fase, viaje.fase);
    assert.deepEqual(pendiente.saldos, viaje.saldos);
    const vuelta = reanudar(copia(pendiente), sala);
    assert.deepEqual(vuelta, pendiente);
    assert.equal(actuar(vuelta, primero, paso, sala), vuelta);
    assert.equal(actuar(vuelta, 1 - primero, paso, 'publica'), vuelta);
    viaje = actuar(vuelta, 1 - primero, paso, sala);
    assert.notEqual(viaje.fase, pendiente.fase);
    assert.deepEqual(viaje.saldos, [0, 55]);
    assert.equal(actuar(viaje, primero, paso, sala), viaje);
  }
  assert.equal(viaje.fase, 'fin');
});

test('la sala pública no inicia ni recupera viajes de dos', () => {
  assert.throws(() => crearViaje(pareja));
  assert.throws(() => crearViaje(pareja, 'publica'));
  assert.throws(() => reanudar(copia(crearViaje(pareja, sala)), 'publica'));
});

test('solo trayectos ficticios válidos con fondos para todo el grupo', () => {
  for (const saldos of [[], [39], [80, 39], [40, 40, 40], [NaN], [Infinity], [40.5], ['40'], Array(1)]) {
    assert.throws(() => crearViaje({ ...opciones, saldos }, sala));
  }
  for (const destino of ['Nubelia', 'desconocido', null]) {
    assert.throws(() => crearViaje({ ...opciones, destino }));
  }
});

test('un guardado incoherente no inicia otra reserva ni concede saldo', () => {
  const pagado = actuar(crearViaje(opciones), 0, 'reservar');
  for (const cambio of [{ fase: 'reserva' }, { fase: 'otra' }, { saldos: [80] }, { iniciales: [0] },
    { esperandoA: 0 }, { accion: 'reservar' }, { equipaje: 'enBanda' }]) {
    assert.throws(() => reanudar({ ...pagado, ...cambio }));
  }
});
