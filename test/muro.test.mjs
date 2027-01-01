import test from 'node:test';
import assert from 'node:assert/strict';
import { leer, pintar, blanco } from '../src/bogota/muro.js';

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
