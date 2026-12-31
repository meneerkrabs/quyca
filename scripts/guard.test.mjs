import { inspect } from './guard.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

test('geen ontbrekende credits, sleutels, grote bestanden of machinepaden', () => {
  const row = '| `data/x.json` | © bijdragers | ODbL |';
  const valid = JSON.stringify({ bron: '© bijdragers', licentie: 'ODbL' });
  assert.deepEqual(inspect('data/x.json', valid, row), []);
  for (const [name, text] of [
    ['data/y.png', ''], ['data/x.json', '{}'], ['a', 'x'.repeat(5000001)],
    ['README.md', 'ghp_' + 'x'.repeat(40)], ['a', '/' + 'home/naam/bron'],
    ['b', 'C:' + '\\Users\\naam'], ['c', 'api_key=' + 'x'.repeat(22)],
  ]) assert.ok(inspect(name, text, row).length, name);
});
