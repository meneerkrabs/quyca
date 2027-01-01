import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as pais from '../src/reloj-pais/index.js';

const inicio = Date.UTC(2027, 0, 1, 5);
const dia = 86_400_000;
const fecha = '2027-01-01';

test('salta en ambos sentidos sin depender de consultas ni cambios anteriores', () => {
  const base = pais.estadoDia(fecha, 42, 2);
  const copia = structuredClone(base);
  base.regiones[0].oferta[0].precio = 0;
  for (const destino of ['9999-12-31', '0001-01-01', '2028-02-29']) {
    assert.equal(pais.estadoDia(destino, 42).fecha, destino);
    assert.deepEqual(pais.estadoDia(fecha, 42), copia);
  }
  for (const otro of [pais.estadoDia(fecha, 43), pais.estadoDia(fecha, 42, 1), pais.estadoDia('2027-01-02', 42)]) {
    assert.notDeepEqual(otro.regiones, copia.regiones);
  }
  for (const mal of ['2027-02-29', '2027-1-01', null, '2027-01-01T00:00Z']) {
    assert.throws(() => pais.estadoDia(mal, 0), RangeError);
  }
  for (const mal of [-1, 1.5, 2 ** 32, '42']) assert.throws(() => pais.estadoDia(fecha, mal), RangeError);
  assert.throws(() => pais.estadoDia(fecha, 42, 3), RangeError);
});

test('365 días de reglas 2: regiones, cierres ficticios y mercado en pesos enteros', () => {
  const resumen = createHash('sha256');
  const climas = new Set(), precios = new Set(), cantidades = new Set();
  let cierres = 0;
  for (let i = 0; i < 365; i++) {
    const estado = pais.estadoDia(pais.reloj(inicio + i * dia).fecha, 42, 2);
    resumen.update(JSON.stringify(estado) + '\n');
    assert.equal(new Set(estado.regiones.map(r => r.id)).size, 6);
    for (const r of estado.regiones) {
      climas.add(r.clima);
      for (const cierre of r.cierres) {
        assert.match(cierre.aviso, /ficticio.*juego/i);
        assert.ok(cierre.tramo.startsWith('juego:'));
        cierres++;
      }
      assert.ok(r.oferta.length > 0);
      for (const { unidades, precio } of r.oferta) {
        assert.ok(Number.isSafeInteger(unidades) && unidades >= 0);
        assert.ok(Number.isSafeInteger(precio) && precio > 0);
      }
      precios.add(r.oferta[0].precio);
      cantidades.add(r.oferta[0].unidades);
    }
  }
  assert.ok(cierres > 0 && cierres < 365 * 6);
  assert.ok(climas.size >= 3 && precios.size > 1 && cantidades.size > 1);
  assert.equal(resumen.digest('hex'), '4a775bc9ac0662e3cde1abe58df86476808cb11fdee3c3ffbe88b0ae38c56ed2');
});

test('la migración conserva compras por fecha sin alterar la base ni la partida anterior', () => {
  const compra = { fecha, region: 'andina', producto: 'arroz', unidades: 2 };
  const anterior = { semilla: 42, version: 1, cambios: [compra] };
  const original = JSON.stringify(anterior);
  const nueva = pais.migrar(anterior);
  assert.deepEqual(nueva, { ...anterior, version: 2 });
  assert.notEqual(nueva.cambios[0], compra);
  assert.deepEqual(pais.migrar(JSON.parse(JSON.stringify(nueva))), nueva);
  for (const partida of [anterior, nueva]) {
    const base = pais.estadoDia(fecha, 42, partida.version);
    const vista = pais.estadoJugador(fecha, partida);
    base.regiones[0].oferta[0].unidades -= 2;
    assert.deepEqual(vista, base);
    const otra = pais.reloj(inicio + 400 * dia).fecha;
    assert.deepEqual(pais.estadoJugador(otra, partida), pais.estadoDia(otra, 42, partida.version));
    assert.deepEqual(pais.estadoJugador(fecha, partida), vista);
  }
  assert.equal(JSON.stringify(anterior), original);
  assert.throws(() => pais.migrar({ ...anterior, version: 3 }), RangeError);
  for (const unidades of [0, -1, NaN, 1.5]) {
    assert.throws(() => pais.migrar({ ...anterior, cambios: [{ ...compra, unidades }] }), RangeError);
  }
  nueva.cambios[0].unidades = 100;
  assert.equal(pais.estadoJugador(fecha, nueva).regiones[0].oferta[0].unidades, 0);
  assert.equal(compra.unidades, 2);
});

test('la medianoche colombiana no depende de la zona del equipo', () => {
  assert.deepEqual(pais.reloj(inicio - 1), { fecha: '2026-12-31', hora: 23, minuto: 59, segundo: 59, alerta: false });
  assert.deepEqual(pais.reloj(inicio), { fecha: '2027-01-01', hora: 0, minuto: 0, segundo: 0, alerta: false });
  assert.equal(pais.reloj(Date.UTC(2028, 1, 29, 5)).fecha, '2028-02-29');
});

test('ante retroceso, salto sospechoso o lectura inválida mantiene la referencia', () => {
  for (const ms of [NaN, Infinity, null, '0', 0, 1.5, Number.MAX_SAFE_INTEGER, inicio - 1, inicio + 400 * dia]) {
    assert.deepEqual(pais.reloj(ms, inicio), { ...pais.reloj(inicio), alerta: true });
  }
  assert.equal(pais.reloj(NaN).alerta, true);
  assert.equal(pais.reloj(inicio + dia, inicio).alerta, false);
  assert.equal(pais.reloj(inicio + 400 * dia).alerta, false);
});
