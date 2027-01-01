import test from 'node:test';
import assert from 'node:assert/strict';
import { avance } from '../src/flight/ruta.js';
import { fresh, restore } from '../src/game/state.js';
import { acceso } from '../src/bogota/acceso.js';

test('una carga fallida no bloquea la siguiente ni duplica la escena', async () => {
  let cargas=0;
  const puerta=acceso({},async()=>{
    if (++cargas===1) throw Error('sin conexión');
    return ()=>{};
  });
  await assert.rejects(puerta.preparar(),/sin conexión/);
  const [a,b]=await Promise.all([puerta.preparar(),puerta.preparar()]);
  assert.equal(a,b);
  assert.equal(cargas,2);
});

test('la aproximación empieza al cerrar la vuelta, nunca sin destino', () => {
  assert.equal(avance('abordaje',2,false),'despegue');
  assert.equal(avance('despegue',6,false),'nubes');
  assert.equal(avance('nubes',4,true),'aterrizaje');
  assert.equal(avance('nubes',4,false),'espera');
  assert.equal(avance('espera',2,true),'espera');
  assert.equal(avance('espera',6,false),'espera');
  assert.equal(avance('espera',6,true),'aterrizaje');
  assert.equal(avance('aterrizaje',6,true),'llegada');
});

test('el vuelo conserva el billete antiguo y no crea una quinta etapa', () => {
  const partida = {...fresh(),story:4};
  delete partida.vuelo;
  assert.equal(restore(partida).vuelo,'');
  for (const vuelo of ['asiento','bogota']) {
    assert.equal(restore({...partida,vuelo}).vuelo,vuelo);
    assert.throws(()=>restore({...fresh(),vuelo}));
  }
  assert.throws(()=>restore({...partida,vuelo:'otro'}));
});
