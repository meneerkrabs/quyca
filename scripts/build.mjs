import { bosque, precalcular } from './bosque.mjs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { language } from '../src/language.js';
import { transform } from '../src/compact.js';
import plaza from '../data/bogota/plaza.json' with { type: 'json' };
const hash = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);
await rm('dist', { recursive: true, force: true });
await mkdir('dist/p2p', { recursive: true });
const options = {
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'linked',
  outdir: 'dist',
};
const {
  metafile: { outputs },
} = await build({
  ...options,
  entryPoints: { continente: 'src/continente/worker.js', main: 'src/entrada.js', bouw: 'src/buildings/worker.js', calles: 'src/calles.worker.js' },
  plugins: [precalcular, {
    name: 'calles',
    setup(build) {
      build.onResolve({ filter: /props\/place\.js$/ }, ({ importer }) => {
        if (importer.endsWith('/modules/props.js')) return { path: resolve('src/carga.js') };
      });
    },
  }],
  splitting: true,
  metafile: true,
  entryNames: '[name]-[hash]',
  chunkNames: 'deel-[hash]',
});
await build({ ...options, entryPoints: { 'p2p/main': 'src/p2p/main.js' } });
await cp('src/p2p/index.html', 'dist/p2p/index.html');
await cp('data', 'dist/data', { recursive: true });
await cp('src/ico.svg', 'dist/ico.svg');
// Fuera de las precargas y del inventario del trabajador: solo a petición de la portada.
await cp('tomas', 'dist/tomas', { recursive: true });
const manifest = JSON.parse(await readFile('src/app.webmanifest', 'utf8'));
for (const lang of ['es', 'nl'])
  await writeFile(`dist/app${lang === 'es' ? '' : '-nl'}.webmanifest`, JSON.stringify({ ...manifest, lang }));
// Dezelfde taalkeuze vóór het laden van de bundel en op statische foutpagina's.
const locale = `document.documentElement.lang = (${language.toString()})(new URLSearchParams(location.search),navigator.language);`;
await writeFile('dist/404.html', (await readFile('src/404.html', 'utf8')).replace('/* locale */', locale));
const files = Object.keys(outputs)
  .filter((k) => k.endsWith('.js'))
  .map((k) => k.slice(5));
const main = files.find((k) => k.startsWith('main-')),
  worker = files.find((k) => k.startsWith('bouw-'));
const icon = await readFile('src/ico.svg');
let html = (await readFile('src/index.html', 'utf8')).replace(
  './ico.svg',
  'data:image/svg+xml;base64,' + icon.toString('base64'),
);
const plants = await bosque();
const forest = `bosque-${hash(plants)}.bin`;
files.push(forest);
await writeFile('dist/' + forest, plants);
const preload = new Set();
function dependencies(path) {
  if (preload.has(path)) return;
  preload.add(path);
  for (const entry of outputs[path].imports) if (entry.kind === 'import-statement') dependencies(entry.path);
}
dependencies('dist/' + main);
const links = [...preload].map((k) => `<link rel="modulepreload" href="./${k.slice(5)}">`);
links.push(`<meta name="continente" content="./${files.find((f) => f.startsWith('continente-'))}">`,
  `<meta name="calles" content="./${files.find((f) => f.startsWith('calles-'))}">`,
  `<meta name="bosque" content="./${forest}">`);
links.push('<template id="isla">');
for (const file of ['osm.json', 'hoogte.bin', 'gebouwen.json', 'style.css', 'eiland.webp']) {
  const source = ['style.css', 'eiland.webp'].includes(file);
  let bytes = await readFile((source ? 'src/' : 'data/san-andres/') + file);
  if (file.endsWith('.json')) bytes = JSON.stringify(transform(JSON.parse(bytes), true));
  const path = file.replace('.', `-${hash(bytes)}.`);
  files.push(path);
  await writeFile('dist/' + path, bytes);
  if (source) html = html.replace('./' + file, './' + path);
  else links.push(`<link rel="preload" as="fetch" crossorigin="anonymous" data-file="${file}" href="./${path}">`);
}
html = html
  .replace('<!-- copdem -->', plaza.exencion)
  .replace('/* locale */', locale)
  // El arrecife sí bloquea la conducción. El modelo humano se pide al iniciar el vehículo.
  .replace('./data/modellen/mensen.bin', './data/san-andres/rif.png')
  .replace('./main.js', './' + main)
  .replace('./bouw.js', './' + worker)
  .replace('<!-- preload -->', links.join('\n'));
// Un crédito por panorama, aunque figure en varios recortes.
const lecturas = JSON.parse(await readFile('data/fachadas/-741_45.json','utf8'));
const fotos = new Map(lecturas.fichas.flatMap(f => f.fotos.map(v => [v.foto,v])));
const creditos = [...fotos.values()].map(({autor,fecha,foto}) => {
  if (!/^\d+$/.test(foto) || /[<>&]/.test(autor)) throw Error('Crédito de fachada inválido');
  return `<a href="https://www.mapillary.com/app/?pKey=${foto}">${foto}</a> ${autor}, ${new Date(fecha).toISOString().slice(0,10)}`;
});
html = html.replace('<!-- fotos-candelaria -->', `<details><summary>Mapillary, Bogotá (CC BY-SA 4.0)</summary>${creditos.join('; ')}</details>`);
await writeFile('dist/index.html', html);
const sw = (await readFile('src/sw.js', 'utf8')).replace('ASSETS', JSON.stringify(files));
await writeFile('dist/sw.js', sw.replace('VERSION', hash(html + sw)));
