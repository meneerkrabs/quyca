import test from 'node:test';
import assert from 'node:assert/strict';
import { Mundo, nombre } from './mundo.mjs';
const pose=x=>['p',x,0,0,0,0,'voet'];
test('región, margen, distancia y límite',()=>{
  const m=new Mundo(), alta=(x,z='isla')=>{
    const p=m.alta(0); assert.ok(m.recibe(p,['hola',z,'Lina'],0)); assert.ok(m.recibe(p,pose(x),0)); return p;
  };
  const a=alta(0), b=alta(295); alta(0,'continente');
  const paso=t=>{m.prepara(t);return m.vista(a)[4]};
  assert.equal(paso(0).length,1);
  assert.ok(m.recibe(b,pose(310),500)); assert.equal(paso(500).length,1);
  assert.ok(m.recibe(b,pose(345),1000)); assert.equal(paso(1000).length,0);
  for(let i=0;i<198;i++) alta(i);
  assert.equal(paso(1200).length,12);
  while(m.jugadores.size<250) m.alta(1200);
  assert.equal(m.alta(1200),null);
});
test('solo poses propias y acotadas',()=>{
  const m=new Mundo(),a=m.alta(0);
  assert.ok(m.recibe(a,['hola','isla','Lina'],0)); assert.ok(m.recibe(a,pose(0),0));
  for(const v of [pose(NaN),pose(Infinity),pose(900),['hora',1],[...pose(0),'otro'],['p',0,0,0,0,999,'auto']]) assert.ok(!m.recibe(a,v,100));
  for(const n of ['puta','K.u.t','fuck','<a>']) assert.equal(nombre(n),'Viajera');
});
