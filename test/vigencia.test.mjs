import test from 'node:test';
import assert from 'node:assert/strict';
import { fichaVigencia } from '../src/vigencia/index.js';

// Tanto las referencias como los objetos son ficticios.
const corte = '2040-02-29';
const mapa = { fuente: 'Atlas ficticio M', fecha: '2039-10-12' };
const lugar = { tipo: 'lugar', id: 'ficcion-7', mapa };
const parte = { tipo: lugar.tipo, id: lugar.id, fuente: 'Parte ficticio A', fecha: corte,
  estado: 'daños', verificado: true };
const consultar = (...partes) => fichaVigencia({ ...lugar, partes }, corte);

test('una discrepancia en el corte no se resuelve por mayoría ni por orden', () => {
  const otro = { ...parte, fuente: 'Parte ficticio B', estado: 'reparación' };
  const ficha = consultar(otro, parte, parte);
  assert.equal(ficha.estado, 'por confirmar');
  assert.equal(ficha.resumen, 'Estado al 2040-02-29: fuentes en conflicto (Parte ficticio A; Parte ficticio B).');
  assert.equal(ficha.historial.length, 2);
  assert.deepEqual(ficha, consultar(parte, otro));
});

test('una misma fuente puede contradecirse incluso con acentos descompuestos', () => {
  const ficha = consultar(parte, { ...parte, estado: 'reparación'.normalize('NFD') });
  assert.equal(ficha.estado, 'por confirmar');
  assert.match(ficha.resumen, /información en conflicto/);
  assert.deepEqual(ficha, consultar(parte, { ...parte, estado: 'reparación' }));
});

test('la ficha es reproducible, sin modificar ni compartir el historial', () => {
  const otro = Object.freeze({ ...parte, fuente: 'Parte ficticio B' });
  const entrada = Object.freeze({ ...lugar, partes: Object.freeze([otro, Object.freeze(parte)]) });
  const ficha = fichaVigencia(entrada, corte);
  assert.equal(ficha.resumen, 'Estado al 2040-02-29: daños (Parte ficticio A; Parte ficticio B).');
  assert.deepEqual(ficha, consultar(parte, otro, otro));
  ficha.historial.length = 0;
  assert.equal(fichaVigencia(entrada, corte).historial.length, 2);
});

test('conserva los daños como antecedente y atribuye la reparación solo al día observado', () => {
  const anterior = { ...parte, fecha: '2040-02-28' };
  assert.equal(consultar(anterior).estado, 'por confirmar');
  const ficha = consultar({ ...parte, estado: 'reparación', fuente: 'Acta ficticia B' }, anterior);
  assert.equal(ficha.mapa, 'Mapa: Atlas ficticio M · 2039-10-12');
  assert.deepEqual(ficha.historial, ['2040-02-28 · daños · Parte ficticio A', '2040-02-29 · reparación · Acta ficticia B']);
  assert.equal(ficha.estado, 'reparación');
  assert.equal(ficha.resumen, 'Estado al 2040-02-29: reparación (Acta ficticia B).');
});

test('descarta referencias incompletas, ajenas o sin verificación explícita', () => {
  for (const cambio of [{ fuente: ' ' }, { fuente: 1 }, { id: 'ficcion-8' }, { tipo: 'capa' },
    { verificado: undefined }, { verificado: 'sí' }, { estado: 'seguro' }, { fecha: null }]) {
    assert.deepEqual(consultar(null, { ...parte, ...cambio }), consultar());
  }
  assert.equal(fichaVigencia({ tipo: 'capa', id: lugar.id, partes: [{ ...parte, tipo: 'capa' }] }, corte).estado, 'daños');
});

test('no normaliza fechas imposibles, parciales ni posteriores al corte', () => {
  for (const fecha of ['2039-02-29', '2040-02-30', '2040-2-9', '2040-03-01', '2040-02-29T00:00Z', '0000-01-01']) {
    assert.deepEqual(consultar({ ...parte, fecha }), consultar());
    assert.equal(fichaVigencia({ mapa: { ...mapa, fecha } }, corte).mapa, 'Mapa: Atlas ficticio M · fecha por confirmar');
  }
  assert.equal(fichaVigencia({}, corte).mapa, 'Mapa: fuente por confirmar · fecha por confirmar');
  for (const fecha of [undefined, '2100-02-29', '2040-13-01']) {
    assert.throws(() => fichaVigencia(lugar, fecha), RangeError);
  }
});

test('la fecha del mapa no confirma el estado ni siquiera en el día del corte', () => {
  for (const tipo of ['capa', 'lugar']) {
    const ficha = fichaVigencia({ ...lugar, tipo, mapa: { ...mapa, fecha: corte } }, corte);
    assert.equal(ficha.mapa, 'Mapa: Atlas ficticio M · 2040-02-29');
    assert.equal(ficha.estado, 'por confirmar');
    assert.equal(ficha.resumen, 'Estado al 2040-02-29: por confirmar.');
    assert.deepEqual(ficha.historial, []);
  }
});
