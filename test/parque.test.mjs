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
import { parque, superficie } from '../src/continente/parque.js';
const d = JSON.parse(readFileSync(archivo));
const [X,Z] = d.origen;
test('Lago: agua horizontal, isla seca, fondo inferior y colisión en la orilla', () => {
  const a = parque(d);
  assert.ok(a.contacto(X-76,Z+114,.32));
  assert.ok(a.contacto(X-126,Z+150,.32)); // A 27 cm del borde.
  assert.ok(!a.contacto(X-196,Z+213,.32));
  const g = superficie(d.agua[0][1],d.isla.map(e=>e[1]),a.nivel);
  const p = g.attributes.position;
  for(let i=0;i<p.count;i++) assert.ok(Math.abs(p.getY(i)-a.nivel)<.001);
  assert.ok(a.terreno(X-76,Z+114,2557)<a.nivel);
});