import assert from 'node:assert/strict';
import test from 'node:test';
import { inspect } from '../scripts/guard.mjs';

// Las rutas de ejemplo se montan por partes para que el guardián no las tome en serio.
const row = '| `data/modellen/x.bin` | eigen | CC0 |',
  readme = ['', '| Bestand | Bron | Licentie |', '|---|---|---|', row, ''].join('\n'),
  zonder = readme.replace(row, '| `data/anders.bin` | eigen | CC0 |'),
  station = 'i:' + '/',
  clave = 'gh' + 'p_' + 'a'.repeat(36);

test('Guard: rutas locales en texto saltan, en material binario solo las claves', () => {
  assert.ok(inspect('src/a.js', 'const p = "/Us' + 'ers/iemand/x";', readme).includes('absoluut lokaal pad'));
  assert.ok(inspect('src/b.js', 'const u = fetch("fi' + 'le:///tm' + 'p/y");', readme).includes('absoluut lokaal pad'));
  // Un modelo binario con bytes casuales como una letra de unidad no es una ruta de equipo local.
  assert.deepEqual(inspect('data/modellen/x.bin', '\u0000\u0001' + station + '\u0000\u0002', readme), []);
  assert.deepEqual(inspect('data/modellen/x.bin', '\u0000\u0001' + station + '\u0000\u0002', zonder), ['bron/licentie ontbreekt in README']);
  // Una clave larga sí se detecta también dentro de material binario.
  assert.ok(inspect('data/modellen/y.bin', '\u0000' + clave + '\u0000', readme).includes('mogelijke sleutel'));
  assert.deepEqual(inspect('README.md', 'hola', readme), []);
});
