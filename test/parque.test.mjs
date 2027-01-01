import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const archivo = 'data/parques/23592328.json';
test('Parque Central: geometrías medidas y procedencia', () => {
  assert.ok(existsSync(archivo));
  const d = JSON.parse(readFileSync(archivo));
  assert.equal(d.id, 23592328);
  assert.match(d.fuente, /ODbL/);
  for (const tipo of ['agua','isla','senda','puente','cancha','juego','arbol','edificio','reja','entrada','plaza']) {
    assert.ok(d[tipo].length, tipo);
    for (const [id, puntos] of d[tipo]) {
      assert.ok(Number.isInteger(id));
      assert.ok(puntos.flat().every(Number.isFinite));
    }
  }
});
