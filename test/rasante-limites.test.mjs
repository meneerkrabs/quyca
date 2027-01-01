import test from 'node:test';
import assert from 'node:assert/strict';
import { rasante, unir } from '../src/drive/rasante.js';
import { muestra } from './rasante-qts.mjs';
import { comprobar } from './rasante-malla.mjs';

test('QTS1: un solo eje al pasar el borde entre dos teselas', async () => {
  const este = await muestra('-755_46'), oeste = await muestra('-756_46');
  const clave = '738273284:7077498:9825423'; // Sendero, no carretera.
  const a = este.roads.find(r => r.fin === clave);
  const b = oeste.roads.find(r => r.inicio === clave);
  assert.deepEqual(a.line.at(-1), b.line[0]);
  assert.equal(unir(b, a), null);
  assert.equal(unir(a, { ...b, sentido: 1 }), null);
  assert.equal(unir(a, { ...b, id: 1n }), null);
  const r = unir(a, b);
  assert.equal(r.line.length, a.line.length + b.line.length - 1);
  const [x,z] = b.line[0];
  const line = r.line.slice(a.line.length - 2, a.line.length + 1);
  const p = rasante({ ...r, line }, (u,v) => (u >= x ? este : oeste).altura(u,v));
  const s = Math.hypot(x-line[0][0], z-line[0][1]);
  assert.ok(p);
  const via = unir(este.roads.find(v => v.id === 396814219n), oeste.roads.find(v => v.id === 396814219n));
  const i = via.line.findIndex(([u]) => u === x);
  assert.ok(i > 0);
  // El DEM da una pendiente excesiva en este recorte. No habilitar el paso.
  assert.equal(rasante({ ...via, line: via.line.slice(i-1, i+2) }, (u,v) => (u >= x ? este : oeste).altura(u,v)), null);
  // Con dos vértices más, el filtro ya tiene contexto al oeste del corte.
  const tramo = via.line.slice(i-1, i+4);
  const perfil = rasante({ ...via, line: tramo }, (u,v) => (u >= x ? este : oeste).altura(u,v));
  assert.ok(perfil && perfil.largo > 35);
  const borde = Math.hypot(tramo[0][0]-x, tramo[0][1]-tramo[1][1]);
  assert.ok(comprobar(perfil).error < 0.001);
  for (const dir of [-1, 1]) {
    const paso = dir === 1 ? borde : perfil.largo - borde;
    const antes = perfil.pose(paso-0.01, dir), despues = perfil.pose(paso+0.01, dir);
    assert.ok((antes.x-x)*(despues.x-x) < 0);
    assert.ok(Math.abs(antes.y-despues.y) < 0.004);
    const m = dir === 1 ? s : p.largo - s;
    assert.ok(Math.abs(p.pose(m,dir).y - p.piso(x,z,p.pose(m,dir).tramo)) < 1e-6);
    assert.ok(Math.abs(p.pose(m+0.01,dir).y - p.pose(m-0.01,dir).y) < 0.004);
  }
});

const recta = { line: [[0,0],[10,0]], width: 6, bridge: true };
test('rechaza pendientes excesivas y cambios bruscos', () => {
  assert.equal(rasante(recta, x => x), null);
  assert.equal(rasante({ ...recta, tunnel: true, bridge: false }, x => -x), null);
  assert.equal(rasante({ width: 6, line: [[0,0],[160,0]] }, x => 0.18 * Math.abs(x - 80)), null);
});

test('cotas estimadas y empalmes en ambos sentidos', () => {
  const a = rasante(recta, x => x / 10);
  assert.equal(a.estimada, true);
  assert.equal(a.pose(5).estimada, true);
  const salida = (x, y, g) => rasante({ ...recta, line: [[x,0],[x+10,0]] }, m => y + (m-x)*g);
  assert.ok(a.empalma(1, salida(10, 1, 0.1), 1));
  assert.ok(salida(10, 1, 0.1).empalma(-1, a, -1));
  assert.equal(a.empalma(1, salida(11, 1, 0.1), 1), false);
  assert.equal(a.empalma(1, salida(10, 2, 0.1), 1), false);
  assert.equal(a.empalma(1, salida(10, 1, -0.1), 1), false);
  assert.equal(a.empalma(1, rasante({ ...recta, line: [[10,0],[0,0]] }, x => 2-x/10), 1), false);
  assert.equal(a.empalma(1, salida(10, 1, 0.1), 0), false);
  assert.equal(a.transitable(1, null), false);
  assert.equal(a.transitable(0, { ancho: 10, alto: 10, celda: () => ({ suelo: true, dibujo: true, colision: true }) }), false);
});

test('dirección y pendiente de salida antes, en y después del giro con cuatro ruedas', () => {
  const p = rasante({ width: 6, line: [[0,0],[30,0],[30,10],[0,10]] }, (x,z) => x*0.06 + z*0.03);
  for (const dir of [-1, 1]) {
    const m = dir > 0 ? 30 : 40;
    const [antes, en, despues] = [-0.01, 0, 0.01].map(d => p.pose(m+d, dir));
    assert.equal(en.yaw, despues.yaw);
    assert.equal(en.pendiente, despues.pendiente);
    assert.notEqual(en.pendiente, antes.pendiente);
    assert.ok(Math.abs(Math.cos(en.yaw - antes.yaw)) < 1e-8);
    assert.ok(comprobar(p, [antes, en, despues]).error < 0.001);
  }
});

test('QTS1: respeta las vías de sentido único', async () => {
  const { roads, altura } = await muestra('-741_45');
  for (const id of [117825956n, 743190391n]) {
    const r = roads.find(v => v.id === id);
    assert.equal(r.sentido, 1);
    assert.equal(r.oneway, true);
    const p = rasante(r, altura);
    assert.ok(p.pose(0, 1));
    assert.equal(p.pose(0, -1), null);
  }
});
