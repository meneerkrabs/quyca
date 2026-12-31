// Houdt code en bestanden van derden, grote bestanden en sleutels uit deze openbare repo.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const own = new Set(['scripts/guard.mjs', '.gitignore', 'README.md']);
const bad = [/portle/i, /doornl/i, /rijdendoor/i, /gh[pousr]_[A-Za-z0-9]{30,}/, /-----BEGIN [A-Z ]*PRIVATE KEY/, /\/Users\/[a-z]+\//];
const hits = [];
for (const f of files) {
  if (statSync(f).size > 5e6) hits.push(`${f}: groter dan 5 MB`);
  if (own.has(f)) continue;
  const t = readFileSync(f, 'latin1');
  for (const r of bad) if (r.test(f) || r.test(t)) hits.push(`${f}: ${r}`);
}
if (hits.length) { console.error(hits.join('\n')); process.exit(1); }
console.log(`${files.length} bestanden in orde`);
