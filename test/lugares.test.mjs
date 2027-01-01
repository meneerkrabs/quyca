import test from 'node:test';
import assert from 'node:assert/strict';
import { barrio, buscar } from '../src/lugares/carga.js';

test('Un fallo no es una tesela vacía y se cancela al salir',async()=>{
  let intentos=0, señal;
  const b=barrio(async(id,signal)=>{
    if(id==='vacía')return [];
    if(id==='tarde'){señal=signal;return new Promise(()=>{});}
    if(!intentos++)throw Error('sin red');
    return [{id:'n4'}];
  });
  b.ver(['a','vacía','tarde'],0);
  await new Promise(setImmediate);
  assert.equal(b.datos.get('a').error.message,'sin red');
  assert.deepEqual(b.datos.get('vacía').lista,[]);
  b.ver(['a'],6000);
  await new Promise(setImmediate);
  assert.ok(señal.aborted);
  assert.equal(b.datos.size,1);
  assert.equal(b.datos.get('a').lista[0].id,'n4');
  b.ver([],7000);assert.equal(b.datos.size,0);
});
test('Buscar sin tildes y por municipio',()=>{
  assert.equal(buscar([['D1','descuento','Bogotá',1,2,'shop:supermarket',false]],'bogota d1').length,1);
});
