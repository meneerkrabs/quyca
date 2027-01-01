import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const keys = /gh[pousr]_[\w]{30,}|github_pat_\w{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|sk-[\w-]{24,}|(?:api[_-]?key|token|secret|password)["']?\s*[:=]\s*["']?[\w.-]{16,}/i;
const local = /(?:^|[\s"'`(=])(?:\/(?:home|Users|Volumes|opt|tmp|private|var|etc|mnt|root|usr|srv|workspace)\/|[a-z]:[\\/]|file:\/\/\/)/im;
const field = s => typeof s === 'string' && !!s.trim() && !/^(?:-|\?|tbd|onbekend)$/i.test(s.trim());
// La calidad (ctx.gfx) solo cambia el dibujo. Solo estos archivos de dibujo pueden leerla; una
// regla, colisión o lo que ve otro jugador nunca puede depender del nivel elegido (#44).
const drawOnly = new Set(['src/context.js', 'src/gfx.js', 'src/main.js', 'src/drive/camera.js', 'src/models/people.js', 'src/models/vehicles.js',
  'src/modules/buildings.js', 'src/modules/interiors.js', 'src/modules/nature.js', 'src/modules/props.js', 'src/modules/roads.js', 'src/modules/terrain.js',
  'src/nature/coast.js', 'src/nature/forest.js', 'src/nature/land.js', 'src/nature/sea.js']);
// Aviso textual: también puede coincidir con un comentario y no detecta alias.
export function avisoGfx(path, text) {
  return path.startsWith('src/') && path.endsWith('.js') && !path.startsWith('src/gfx/') && !drawOnly.has(path) && /\bgfx\b/.test(text);
}
export function inspect(path, text, readme) {
  const hits = [];
  if (text.length > 5e6) return ['groter dan 5 MB'];
  if (keys.test(text) || keys.test(path) || /(?:^|\/)\.env(?:\.|$)|\.(?:pem|p12|key)$/i.test(path)) hits.push('mogelijke sleutel');
  // Binair materiaal (modellen, afbeeldingen) bevat bij toeval korte reeksen die op een
  // stationsletter met dubbele punt lijken; daar telt alleen de sleutelcontrole.
  if (!text.includes('\0') && local.test(text)) hits.push('absoluut lokaal pad');
  if (!['scripts/guard.mjs', '.gitignore'].includes(path) && /portle|doornl|rijdendoor/i.test(path + '\n' + text)) hits.push('verboden bron');
  if (path.startsWith('data/')) {
    const rows = readme.split('\n').map(line => line.split('|').map(v => v.trim()));
    if (!rows.some(([, file, source, license]) => file === '`' + path + '`' && field(source) && field(license))) hits.push('bron/licentie ontbreekt in README');
    if (/\.(geo)?json$/i.test(path)) {
      const data = JSON.parse(text);
      if (!field(data?.bron) || !field(data?.licentie)) hits.push('bron/licentie ontbreekt in JSON');
    }
  }
  return hits;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const readme = readFileSync('README.md', 'utf8');
  for (const file of files) {
    const stat = lstatSync(file);
    const text = stat.isFile() && stat.size <= 5e6 ? readFileSync(file, 'utf8') : null;
    const hits = text === null ? ['geen gewoon bestand tot 5 MB'] : inspect(file, text, readme);
    if (text !== null && avisoGfx(file, text)) console.warn(file, 'Aviso: revisar el uso de gfx fuera del dibujo');
    if (hits.length) { console.error(file, hits); process.exitCode = 1; }
  }
  if (!process.exitCode) console.log(`${files.length} bestanden in orde`);
}
