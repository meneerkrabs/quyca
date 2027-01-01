import test from 'node:test';
import { plantilla, acciones } from '../src/lugares/sala.js';
import { rotulo, frente } from '../src/lugares/fachadas.js';

import { visibles } from '../src/lugares/fachadas.js';

test('Un solo nombre en la puerta y la sala, sin acceso si desaparece el volumen',()=>{
  const l={id:'w1',nombre:'Makro',formato:'tienda',estado:'registrado',edificio:'a:1',puerta:[5,-1.2,Math.PI],area:100};
  assert.equal(plantilla(l).lema,rotulo(l));
  assert.deepEqual(visibles([l],new Map(),{x:5,z:-1}),[]);
  const r=[[0,0],[10,0],[10,10],[0,10]];
  const cerca=visibles([{...l,id:'w2',nombre:''},l],new Map([['a:1',r]]),{x:5,z:-1});
  assert.deepEqual(cerca.map(rotulo),['Makro']);
});

test('Un acceso en una esquina no deja el letrero en el aire', () => {
  const l = { puerta: [10.8, 10.8, Math.PI / 4], area: 100 };
  const f = frente(l, [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ]);
  assert.ok(f && f.ancho <= 4 && Math.min(f.x, f.z) <= 10 - f.ancho / 2);
  assert.equal(frente(l, []), null);
});

test('Las salas respetan el formato y las restricciones', () => {
  for (const formato of [
    'descuento',
    'supermercado',
    'hipermercado',
    'tienda',
    'corrientazo',
    'cadena',
    'café',
    'panadería',
    'hotel',
    'hostal',
    'gasolinera',
    'templo',
    'museo',
    'farmacia',
    'estadio',
  ]) {
    const l = { formato, area: 90, estado: 'registrado', puerta: [1, 2, 0] };
    assert.ok(plantilla(l).ancho >= 6);
    assert.ok(acciones(l));
    assert.equal(acciones({ ...l, estado: 'restringido' }), null);
    assert.equal(acciones({ ...l, puerta: null }), null);
    assert.ok(rotulo(l).length);
  }
});
import assert from 'node:assert/strict';
import { barrio, buscar } from '../src/lugares/carga.js';

test('Un fallo no es una tesela vacía y se cancela al salir', async () => {
  let intentos = 0,
    señal;
  const b = barrio(async (id, signal) => {
    if (id === 'vacía') return [];
    if (id === 'tarde') {
      señal = signal;
      return new Promise(() => {});
    }
    if (!intentos++) throw Error('sin red');
    return [{ id: 'n4' }];
  });
  b.ver(['a', 'vacía', 'tarde'], 0);
  await new Promise(setImmediate);
  assert.equal(b.datos.get('a').error.message, 'sin red');
  assert.deepEqual(b.datos.get('vacía').lista, []);
  b.ver(['a'], 6000);
  await new Promise(setImmediate);
  assert.ok(señal.aborted);
  assert.equal(b.datos.size, 1);
  assert.equal(b.datos.get('a').lista[0].id, 'n4');
  b.ver([], 7000);
  assert.equal(b.datos.size, 0);
});
test('Buscar sin tildes y por municipio', () => {
  assert.equal(
    buscar([['D1', 'descuento', 'Bogotá', 1, 2, 'shop:supermarket', false]], 'bogota d1').length,
    1,
  );
});
