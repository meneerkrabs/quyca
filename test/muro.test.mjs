import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { leer, pintar, blanco } from '../src/bogota/muro.js';

test('La compilación incluye el taller, pero no la investigación de murales',async()=>{
  const notas=await readFile('docs/MURO.md','utf8');
  const titulos=[...notas.matchAll(/^\| \d+ \| [^|]+ \| [^|]+ \| ([^|]+) \|/gm)].map(m=>m[1]);
  assert.ok(titulos.length>=8);
  const marcas=['murosintervenidos','muros-intervenidos','LECNOMARTI','LECTITOBRA',...titulos];
  let taller=false;
  for(const archivo of await readdir('dist',{recursive:true,withFileTypes:true})) {
    if(!archivo.isFile()) continue;
    assert.doesNotMatch(archivo.name,/^muros?\.|murosintervenidos/i);
    const bytes=await readFile(`${archivo.parentPath}/${archivo.name}`);
    if(bytes.includes('quyca.muro.v1')) taller=true;
    for(const marca of marcas) assert.ok(!bytes.includes(marca),`${archivo.name}: ${marca}`);
  }
  assert.ok(taller);
});

test('El muro solo acepta la cuadrícula completa con colores de la paleta',()=>{
  assert.equal(leer(null),blanco);
  assert.equal(leer(blanco),blanco);
  for(const dato of ['',blanco+'0',blanco.slice(1),'X'+blanco.slice(1)]) assert.throws(()=>leer(dato));
});
test('El sello se recorta sin envolver los bordes y no modifica el original',()=>{
  const dibujo=pintar(blanco,0,0,2,1);
  assert.equal(dibujo[0],'2');
  assert.equal(dibujo[31],'0');
  assert.equal(dibujo.at(-1),'0');
  assert.equal(blanco[0],'0');
  assert.notEqual(pintar(blanco,10,9,1,1),pintar(blanco,10,9,1,2));
});
