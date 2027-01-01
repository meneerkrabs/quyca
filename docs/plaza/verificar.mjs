// Comprueba la cobertura del diseño. Con --enlaces consulta además cada fuente externa.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { inspect } from '../../scripts/guard.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const files = ['DISENO.md', 'PRODUCTOS.md'];
const [design, products] = files.map(read);
const all = design + '\n' + products;

function table(text, heading) {
  const section = text.split(/^## /m).find(s => s.startsWith(heading + '\n'));
  assert(section, `Falta la sección: ${heading}`);
  // Solo la primera tabla: las subsecciones pueden tener otras.
  return section.match(/(?:^\|.*\n)+/m)[0].trimEnd().split('\n').slice(2)
    .map(l => l.split('|').slice(1, -1).map(c => c.trim()));
}
const number = s => Number(s.replace(/[^\d]/g, ''));
const ids = s => [...s.matchAll(/\[(F\d+)\]/g)].map(m => m[1]);

for (const [i, text] of [design, products].entries()) {
  assert(!/[\u2014\u2013]/.test(text), `Raya larga en ${files[i]}`);
  assert.deepEqual(inspect('docs/plaza/' + files[i], text, ''), []);
}

// Fuentes: cada una definida una vez, con autor, fecha y condiciones, y usada en el texto.
const sources = table(products, 'Fuentes y condiciones');
const defined = sources.map(r => r[0]);
assert.equal(new Set(defined).size, defined.length, 'Fuente repetida');
for (const r of sources) {
  assert(r.length === 5 && r.every(Boolean), `Fuente incompleta: ${r[0]}`);
  assert(/\]\(https:\/\//.test(r[1]), `Fuente sin enlace: ${r[0]}`);
}
const used = new Set(ids(all));
for (const id of used) assert(defined.includes(id), `Fuente sin definir: ${id}`);
for (const id of defined) assert(used.has(id), `Fuente sin usar: ${id}`);

// Ocho regiones, dos productos cada una, todos con fuente y precio ficticio separado del real.
const rows = table(products, 'Productos por región');
const regions = Map.groupBy(rows, r => r[0]);
assert.equal(regions.size, 8);
for (const [region, list] of regions) {
  assert(list.length >= 2, `${region}: menos de dos productos`);
  for (const [, , product, , real, game, source] of list) {
    assert(ids(source).length, `${product}: sin fuente`);
    assert(/^\$[\d.]+\/kg/.test(real) || real.startsWith('Sin dato'), `${product}: referencia real sin unidad`);
    assert(/^\$[\d.]+ del juego$/.test(game), `${product}: precio del juego sin marcar`);
    if (real.startsWith('$')) assert.notEqual(number(real.split('/')[0]), number(game), `${product}: precio copiado`);
  }
}
const baskets = [...regions.values()].map(list => list.map(r => r[2]).sort().join());
assert.equal(new Set(baskets).size, 8, 'Dos regiones tienen el mismo surtido');

// El lote se conserva y la reventa tiene margen el primer día y riesgo después.
const lot = table(design, 'Reparto del lote').map(r => number(r[1]));
assert.equal(lot.slice(0, -1).reduce((a, b) => a + b, 0), lot.at(-1));
const cost = 24000;
const profit = table(design, 'Comprar para revender').map(([, good, price, result]) => {
  const expected = number(good) * number(price) - cost;
  assert.equal(number(result) * (result.startsWith('-') ? -1 : 1), expected);
  return expected;
});
assert(profit[0] > 0 && profit.at(-1) < 0 && profit.every((p, i) => !i || p < profit[i - 1]));

// Las horas avanzan y los minutos reales corresponden a clock.rate = 24.
const minutes = t => t.split(':').reduce((h, m) => h * 60 + Number(m), 0);
const day = table(design, 'Un día en la plaza').map(r => minutes(r[0]));
assert(day.every((t, i) => !i || t > day[i - 1]));
const chain = table(design, 'Del camión al plato');
for (const r of chain) {
  const real = (minutes(r[0]) - minutes(chain[0][0])) * 60 / 24;
  assert.equal(minutes(r[1]), real, `Tiempo real incorrecto a las ${r[0]}`);
}

const links = [...new Set([...all.matchAll(/\]\(([^)\s]+)\)/g)].map(m => m[1]))];
for (const link of links.filter(l => !l.startsWith('https://') && !l.startsWith('#')))
  assert(existsSync(new URL(link.split('#')[0], import.meta.url)), `Enlace local roto: ${link}`);
console.log(`${regions.size} regiones, ${rows.length} productos, ${defined.length} fuentes, ${links.length} enlaces: cobertura en orden`);

if (process.argv.includes('--enlaces')) {
  for (const url of links.filter(l => l.startsWith('https://'))) {
    let result;
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (revision de enlaces de Quyca)' }, signal: AbortSignal.timeout(45000) });
      await r.body?.cancel();
      result = r.status;
    } catch (e) { result = e.cause?.code ?? e.name; }
    console.log(result, url);
    if (result !== 200) process.exitCode = 1;
  }
}
