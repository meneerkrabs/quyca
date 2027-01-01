import test from 'node:test';
import assert from 'node:assert/strict';
import { rasante } from '../src/drive/rasante.js';
import { casos } from './rasante-qts.mjs';
import { comprobar } from './rasante-malla.mjs';

test('QTS1: dibujo y ruedas comparten el piso en ambos sentidos', async () => {
  for (const [nombre, r, altura] of await casos()) {
    assert.equal(r.bridge, nombre === 'puente');
    assert.equal(r.tunnel, nombre === 'túnel');
    assert.equal(r.sentido, 0);
    const p = rasante(r, altura);
    assert.ok(p.largo > 1);
    assert.ok(comprobar(p).error < 0.001);
    assert.equal(p.pose(0).y, altura(...r.line[0]));
    assert.equal(p.pose(p.largo).y, altura(...r.line.at(-1)));
    for (const dir of [-1, 1]) {
      for (let m = 0; m < p.largo; m += 0.5) {
        const a = p.pose(m, dir);
        assert.ok(Math.abs(p.piso(a.x, a.z, a.tramo) - a.y) < 1e-6);
        for (const d of [-0.75, 0.75]) {
          const y = p.piso(a.x + d * Math.cos(a.yaw), a.z - d * Math.sin(a.yaw), a.tramo);
          assert.ok(Number.isFinite(y), `${nombre} ${m} ${dir}`);
        }
      }
    }
    assert.equal(p.piso(0, 0, 0), null);
    for (let i = 0; i < p.indices.length; i += 3) {
      const [a,b,c] = p.indices.slice(i, i + 3).map(j => p.vertices[j]);
      assert.ok((b.z-a.z)*(c.x-a.x) > (b.x-a.x)*(c.z-a.z));
      const y = p.piso((a.x+b.x+c.x)/3, (a.z+b.z+c.z)/3, Math.floor(i/12));
      assert.ok(Math.abs(y - (a.y+b.y+c.y)/3) < 1e-6);
    }
  }
});

test('límites, huecos, sentidos y cruces a desnivel', () => {
  assert.equal(rasante(via, () => NaN), null);
  assert.equal(rasante({ ...via, line: [[0,0],[10,0],[0,0]] }, () => 1), null);
  assert.equal(rasante({ ...via, line: [[0,0],[0.2,0],[0.2,1]] }, () => 1), null);
  const t = rasante({ ...via, tunnel: true }, () => 5);
  const completa = { suelo: true, dibujo: true, colision: true };
  const red = { ancho: 1, alto: 1, celda: () => completa };
  for (const dir of [-1, 1]) {
    assert.equal(t.transitable(dir, red), true);
    assert.equal(t.transitable(dir, () => true), false);
    for (const campo of Object.keys(completa)) {
      const celda = (i,j) => i === 3 && j === 1 ? { ...completa, [campo]: false } : completa;
      assert.equal(t.transitable(dir, { ...red, celda }), false);
    }
    const celda = (i,j) => i === -3 && j === (dir === 1 ? 10 : 0) ? null : completa;
    assert.equal(t.transitable(dir, { ...red, celda }), false);
  }
  assert.equal(rasante({ ...via, line: [[0,0],[0,0]] }, () => 1), null);
  const p = rasante({ ...via, sentido: -1 }, () => 5);
  assert.equal(p.pose(1), null);
  assert.equal(p.pose(-1, -1), null);
  assert.equal(p.pose(71, -1), null);
  assert.equal(p.pose(0, -1).z, 10);
  const cruce = rasante({ ...via, line: [[-20,0],[20,0],[20,20],[0,20],[0,-20]], bridge: true }, (x,z) => 20 + z);
  assert.ok(cruce.piso(0, 0, cruce.pose(20).tramo) > cruce.piso(0, 0, cruce.pose(100).tramo));
});

for (const tipo of ['bridge', 'tunnel']) {
  test(`${tipo}: piso por distancia entre apoyos, sin consultar el relieve interior`, () => {
    const datos = { ...via, [tipo]: true };
    const p = rasante(datos, (x, z) => x === 0 ? 100 + z : NaN);
    assert.ok(p);
    for (let m = 0; m <= 70; m++) {
      const a = p.pose(m), b = p.pose(70 - m, -1);
      assert.ok(Math.abs(a.y - (100 + m / 7)) < 1e-8);
      assert.equal(a.y, b.y);
      assert.ok(Math.abs(a.pendiente + b.pendiente) < 1e-10);
      if (m !== 30 && m !== 40) assert.ok(Math.cos(a.yaw - b.yaw) < -0.999);
    }
    assert.equal(rasante(datos, (x, z) => z ? NaN : 10), null);
  });
}

const via = { line: [[0, 0], [30, 0], [30, 10], [0, 10]], width: 6, sentido: 0 };
test('la horquilla conserva el trazado y suaviza solo la altura interior', () => {
  const p = rasante(via, (x, z) => z / 20 + (x === 30 ? 0.5 : 0));
  assert.equal(p.largo, 70);
  assert.equal(p.pose(0).y, 0);
  assert.equal(p.pose(70).y, 0.5);
  const c = p.pose(30);
  assert.equal(c.x, 30);
  assert.equal(c.z, 0);
  assert.ok(c.y < 0.5 && c.y > 0);
  assert.equal(p.pose(40, -1).y, c.y);
});
