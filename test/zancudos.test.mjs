import test from 'node:test';
import assert from 'node:assert/strict';
import { zona } from '../src/salud/zonas.js';

test('La altura sola no determina el riesgo', () => {
  for (const [x,y] of [[-74.07,4.61],[-75.57,6.25],[-75.51,10.4],[-81.71,12.54],[-81.37,13.35]])
    assert.equal(zona(x,y,1),null);
  assert.equal(zona(-76.661,5.692,42),'Chocó');
  assert.equal(zona(-76.661,5.692,1700),null);
  assert.equal(zona(-76.661,5.692,NaN),null);
});
import { fresh, restore } from '../src/game/state.js';
import { inicio, intento, fiebre, activar, tratar, probabilidad } from '../src/salud/reglas.js';

test('Partida anterior, secuencia estable y protección acumulativa',()=>{
  const anterior=fresh();
  assert.deepEqual(restore(anterior),anterior);
  const a=inicio(73), b=inicio(73);
  let contagios=0, picaduras=0;
  for(let i=0;i<10000;i++) {
    const resultado=intento(a,1,true,1,12);
    if(resultado) picaduras++;
    if(a.dia) contagios++;
    tratar(a);
    intento(b,1,false,1,12);
  }
  assert.equal(b.dia,0);
  assert.equal(a.semilla,b.semilla);
  assert.ok(contagios>120 && contagios<280);
  assert.equal(picaduras,10000);
  anterior.salud=a;
  const copia=restore(JSON.parse(JSON.stringify(anterior))).salud;
  for(let i=0;i<80;i++) assert.equal(intento(a,.4,true,1,12),intento(copia,.4,true,1,12));
  assert.deepEqual(a,copia);
  for (const k of ['ropa','repelente','toldillo']) {
    const antes=probabilidad(a,19,true);
    a[k]=true;
    assert.ok(probabilidad(a,19,true)<antes);
  }
  assert.throws(()=>restore({...anterior,salud:{...a,semilla:0}}));
});
test('Dos días, atención y desactivación',()=>{
  const a=inicio(83);
  while(!a.dia) intento(a,1,true,6,12);
  assert.ok(!fiebre(a,7,13));
  assert.ok(fiebre(a,8,13));
  assert.ok(fiebre(a,6,14));
  const b=structuredClone(a);
  tratar(a);
  activar(b,false);
  activar(b,true);
  assert.ok(!fiebre(a,12,20) && !fiebre(b,12,20));
});
