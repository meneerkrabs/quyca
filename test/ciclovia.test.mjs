import test from 'node:test';
import assert from 'node:assert/strict';
import { activa, festivo } from '../src/ciclovia/calendario.js';
import { trafico, largo, pedalear, posicion, trabajo } from '../src/ciclovia/tramo.js';
import { fresh, restore } from '../src/game/state.js';

test('desvío, evacuación, espera antes del cruce y reapertura',()=>{
  assert.ok(largo>1300 && largo<1500);
  const red=trafico();
  const auto=red.autos[0];
  red.paso(3,false);
  assert.equal(auto.via,'septima');
  const antes=structuredClone(red.autos);
  red.paso(0,true);
  assert.deepEqual(red.autos,antes);
  for(let i=0;i<100;i++) {
    const previo=posicion(auto);
    red.paso(.1,true);
    const actual=posicion(auto);
    assert.ok(actual.m>=previo.m && actual.lateral>=previo.lateral);
    assert.ok(Math.abs(actual.m-previo.m+actual.lateral-previo.lateral-1)<1e-8);
    if(i===59) assert.deepEqual(actual,{m:60,lateral:10});
  }
  assert.equal(auto.via,'paralela');
  assert.ok(red.autos.every(a=>a.via!=='septima'));
  const sin=trafico(false), carro=sin.autos[0];
  const dentro=sin.autos[1].m;
  sin.paso(20,true);
  assert.equal(sin.autos[1].m,dentro+200);
  assert.equal(carro.via,'entrada');
  assert.ok(carro.m<0);
  sin.paso(2,false);
  assert.equal(carro.via,'septima');
  const desvio=trafico();
  desvio.paso(3,true);
  assert.equal(desvio.autos[0].via,'giro');
  desvio.paso(4,true);
  assert.equal(desvio.autos[0].via,'paralela');
  desvio.paso(largo/10-1,false);
  assert.equal(desvio.autos[0].via,'regreso');
  desvio.paso(3,false);
  assert.equal(desvio.autos[0].via,'salida');
  desvio.paso(6,false);
  assert.equal(desvio.autos[0].via,'septima');
});

test('el día local no permite cobrar dos veces en un día de la isla',()=>{
  const s=fresh(), p={m:30,bici:false,v:0};
  assert.ok(trabajo(s,p,{day:8,hours:9},1));
  assert.ok(!trabajo(restore(structuredClone(s)),p,{day:1,hours:9},1));
  assert.ok(trabajo(s,p,{day:8,hours:9},8));
});

test('montar, pedalear, frenar, desmontar y no duplicar pagos',()=>{
  const p={m:0,v:0,bici:false}, s=fresh();
  pedalear(p,{action:true},0,true);
  pedalear(p,{throttle:1},2,true);
  assert.ok(p.m>0 && p.v>0);
  pedalear(p,{action:true},0,true);
  assert.ok(p.bici);
  pedalear(p,{brake:1},2,true);
  pedalear(p,{action:true},0,true);
  assert.ok(!p.bici && !p.v);
  for(const m of [30,85]) {
    p.m=m;
    assert.ok(trabajo(s,p,s));
    assert.ok(!trabajo(restore(JSON.parse(JSON.stringify(s))),p,s));
  }
  assert.equal(s.cash,92000);
  assert.ok(!trabajo(fresh(),p,{day:1,hours:14}));
  pedalear(p,{action:true},0,false);
  assert.ok(!p.bici);
});

test('domingo, festivo trasladado y límites del horario de la Séptima',()=>{
  const abre=(day,hours)=>activa({day,hours});
  assert.deepEqual([6+59/60,7,13+59/60,14].map(h=>abre(1,h)),[false,true,true,false]);
  assert.equal(abre(2,9),false);
  assert.equal(abre(4,9),false); // 6 de enero de 2027
  assert.equal(abre(9,9),true); // lunes 11
  for(const fecha of ['2027-03-25','2027-03-26','2027-05-10','2027-05-31','2027-06-07','2028-07-20'])
    assert.ok(festivo(Date.parse(fecha)),fecha);
});
