'use strict';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext } from '../src/context.js';
import { traffic } from '../src/life/traffic.js';

function calle(rows,seed=715,width=8,extra=[]) {
  const ctx=makeContext({height:()=>0,roads:[{kind:'trunk',name:'Circunvalar',width,line:[[-300,0],[-200,0],[200,0],[300,0]]},...extra]});
  Object.assign(ctx.player,{x:0,z:38});
  ctx.net.host=false;
  const f=traffic(ctx,()=>0,()=>true,seed);
  f.apply(rows); ctx.net.host=true;
  const paso=(n=1,gente=[])=>{while(n--) f.update(.05,gente);};
  paso(); return {ctx,f,paso,c:f.cars[0]};
}
const fila=(id,tipo,x,v=5,z=2)=>[id,tipo,x*100,z*100,v*100,0,157,0];
test('el carácter sobrevive al relevo sin depender de ropa ni vehículo',()=>{
  const a=calle([fila(17,0,0)]), b=calle([fila(17,8,0)]);
  assert.ok(a.c.driver?.name);
  assert.deepEqual(a.c.driver,b.c.driver);
  assert.deepEqual(a.c.driver,calle(a.f.snapshot()).c.driver);
  assert.notDeepEqual(a.c.driver,calle(a.f.snapshot(),136).c.driver);
});