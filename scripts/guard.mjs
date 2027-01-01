import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const keys = /gh[pousr]_[\w]{30,}|github_pat_\w{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|sk-[\w-]{24,}|(?:api[_-]?key|token|secret|password)["']?\s*[:=]\s*["']?[\w.-]{16,}/i;
const local = /(?:^|[\s"'`(=])(?:\/(?:home|Users|Volumes|opt|tmp|private|var|etc|mnt|root|usr|srv|workspace)\/|[a-z]:[\\/]|file:\/\/\/)/im;
const field = s => typeof s === 'string' && !!s.trim() && !/^(?:-|\?|tbd|onbekend)$/i.test(s.trim());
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
    const hits = !stat.isFile() || stat.size > 5e6 ? ['geen gewoon bestand tot 5 MB']
      : inspect(file, readFileSync(file, 'utf8'), readme);
    if (hits.length) { console.error(file, hits); process.exitCode = 1; }
  }
  if (!process.exitCode) console.log(`${files.length} bestanden in orde`);
}
