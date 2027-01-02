import test from 'node:test';
import assert from 'node:assert/strict';
import { centro } from '../scripts/fachadas/huellas.mjs';
test('centro de la caja, independiente del primer vértice',()=>{
  assert.deepEqual(centro([[1,2],[5,2],[5,8]]),[3,5]);
});
