import test from 'node:test';
import assert from 'node:assert/strict';
import { zona } from '../src/salud/zonas.js';

test('La altura sola no determina el riesgo', () => {
  for (const [x,y] of [[-74.07,4.61],[-75.57,6.25],[-75.51,10.4],[-81.71,12.54],[-81.37,13.35]])
    assert.equal(zona(x,y,1),null);
  assert.equal(zona(-76.661,5.692,42),'Chocó');
  assert.equal(zona(-76.661,5.692,1700),null);
  assert.equal(zona(-76.661,5.692,NaN),null);
});
