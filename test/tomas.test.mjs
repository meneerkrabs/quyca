import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, readFileSync } from 'node:fs';

test('cinco tomas bajo demanda y portada ligera',()=>{
  const archivos=readdirSync('dist/tomas');
  assert.equal(archivos.filter(a=>a.endsWith('.mp4')).length,5);
  assert.ok(archivos.includes('isla.jpg'));
  for (const a of archivos) {
    const bytes=statSync('dist/tomas/'+a).size;
    assert.ok(bytes>0 && bytes<=(a.endsWith('.jpg')?150000:1500000),a);
  }
  assert.doesNotMatch(readFileSync('dist/index.html','utf8'),/href="[^" ]*tomas\//);
});
