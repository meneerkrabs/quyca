import test from 'node:test';
import assert from 'node:assert/strict';
import { region, adaptar } from '../src/continente/region.js';
test('Materiales regionales y acceso bajo en la fachada de la ladera', () => {
  for (const [lon, lat, h, nombre] of [
    [-73.525, 5.633, 2150, 'cal'],
    [-76.606, 2.441, 1750, 'cal'],
    [-74.073, 4.596, 2600, 'ladrillo'],
    [-75.568, 6.248, 1500, 'valle'],
    [-75.571, 4.638, 1900, 'cafe'],
    [-75.548, 10.421, 10, 'caribe'],
    [-69.941, -4.212, 90, 'selva'],
  ])
    assert.equal(region((lon + 81.9) * 110585.9, (13.5 - lat) * 111195.1, h), nombre);
  const s = {
    area: 90,
    ground: 100,
    floor: 104,
    levels: 1,
    outline: [
      [0, 0],
      [0, 9],
      [10, 9],
      [10, 0],
    ],
  };
  adaptar(s, 'cal');
  assert.ok(s.floor <= 100.55 && s.floor >= 100);
  assert.ok(s.rise > 0);
  assert.ok(s.floor + s.levels * 3.3 > 104);
});
import { dividir, terreno, calles } from '../src/continente/malla.js';
import { W, H } from '../src/continente/mundo.js';
test('Suelo urbano, andenes a ambos lados y parque con prioridad', () => {
  const t = { X0: 0, Z0: 0, dx: W / 20, dz: H / 20, height: () => 500 };
  const r = {
    kind: 'residential',
    line: [
      [1, 15],
      [90, 15],
    ],
    width: 5,
  };
  const [g] = dividir(t, { roads: [r], buildings: [], trees: [], areas: [] });
  const color = (areas) => terreno(t, 0, 0, true, areas, g.densidad).color.slice(0, 3);
  const campo = terreno(t, 0, 0, true).color.slice(0, 3);
  assert.notDeepEqual(color([]), campo);
  assert.notDeepEqual(
    color([
      {
        kind: 'park',
        ring: [
          [0, 0],
          [40, 0],
          [40, 40],
          [0, 40],
        ],
      },
    ]),
    color([]),
  );
  const z = calles(t, g, 0, 0).position.filter((_, i) => i % 3 === 2);
  assert.ok(Math.min(...z) < 12 && Math.max(...z) > 18);
});
test('Cada bloque atravesado conserva su tramo aunque el punto medio quede fuera', () => {
  const t = { X0: 0, Z0: 0, dx: W / 20, dz: H / 20 };
  const r = {
    kind: 'primary',
    width: 6,
    line: [
      [W - 75, 20],
      [W + 10, 20],
    ],
  };
  const [a, b] = dividir(t, { roads: [r], trees: [], areas: [], buildings: [] });
  assert.equal(b.roads[0], r);
  assert.equal(a.tramos[0][2][0], W);
  assert.deepEqual(a.tramos[0][2], b.tramos[0][1]);
});
import { limitar } from '../src/continente/mundo.js';
test('Un paso oblicuo no salta una esquina ausente de menos de un metro', () => {
  const d = { dx: 0.1, dz: 0.1 },
    p = { x: -0.05, z: -0.15, speed: 17 };
  assert.ok(limitar(p, d, (x, z) => x < 0 || z > 0));
  assert.equal(d.dx, 0);
});
