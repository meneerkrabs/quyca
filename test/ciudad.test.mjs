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
