import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { inspect } from '../scripts/guard.mjs';

const kwaliteit = 'kwaliteit in de simulatie: alleen tekenen mag van ctx.gfx afhangen';
const leest = (path, text) => inspect(path, text, '').includes(kwaliteit);

test('la calidad solo la leen los módulos de dibujo, nunca una regla ni una colisión', () => {
  assert.ok(leest('src/life/traffic.js', 'const n = ctx.gfx?.crowd ?? 1;'));
  assert.ok(leest('src/modules/game.js', 'export function create({ gfx }) { return gfx.level; }'));
  assert.ok(leest('src/police/model.js', '// aquí entra gfx'));
  assert.ok(!leest('src/modules/props.js', 'const view = ctx.gfx?.view;'));
  assert.ok(!leest('src/drive/camera.js', 'gfx?.depth'));
  assert.ok(!leest('src/gfx/monitor.js', 'renderer.setPixelRatio(gfx.ratio)'));
  // El perfil del equipo (ctx.quality) sí puede fijar cuánto se simula: no cambia con el nivel elegido.
  assert.ok(!leest('src/life/wildlife.js', 'const count = ctx.quality === "laag" ? 24 : 58;'));
});

test('en el árbol real ningún módulo de simulación lee ctx.gfx', () => {
  const src = readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => 'src/' + f);
  assert.ok(src.length > 40);
  assert.deepEqual(src.filter((f) => leest(f, readFileSync(f, 'utf8'))), []);
});
