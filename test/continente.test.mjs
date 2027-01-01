import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {leerIndice} from '../src/teselas.js';
import {validar, limitado} from '../src/continente/red.js';
const indice=leerIndice(JSON.parse(await readFile('data/teselas/indice.json')));
const cargar=async t=>new Uint8Array(await readFile('data/teselas/'+t.archivo)).buffer;
test('longitud, identidad, versión y suma antes de descomprimir',async()=>{
  const t=indice.teselas[1], b=await cargar(t);
  await validar(b,t);
  await assert.rejects(validar(b,{...t,ix:t.ix+1}));
  await assert.rejects(validar(b.slice(1),t));
  new Uint8Array(b)[120]^=1;
  await assert.rejects(validar(b,t));
  new Uint8Array(b)[4]=1;
  await assert.rejects(validar(b,t),/Cabecera/);
  await assert.rejects(limitado(new Response(b),1024));
  await assert.rejects(limitado(new Response(null,{status:404}),1024),/404/);
});
