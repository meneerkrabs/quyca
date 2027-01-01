import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function comprobar(html, sw) {
  const enlaces = html.match(/<link\b[^>]*\b(?:module)?preload\b[^>]*>/gi) ?? [];
  const recursos = JSON.parse(sw.match(/new Set\((\[[^\]]*\])\.map\(/)[1]);
  assert.ok(enlaces.some(e => e.includes('hoogte.bin')));
  assert.ok(recursos.some(r => r.startsWith('hoogte-')));
  for (const ruta of [...enlaces, ...recursos]) assert.doesNotMatch(ruta, /teselas?\/|\.tesela\b|indice\.json/i);
}

test('San Andrés no precarga teselas ni las añade al service worker', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const sw = readFileSync('dist/sw.js', 'utf8');
  comprobar(html, sw);
});
