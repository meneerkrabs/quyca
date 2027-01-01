import test from 'node:test';
import assert from 'node:assert/strict';
import { turno, vigente } from '../src/continente/vida/turnos.js';

test('cada espera desciende en orden de admisión y caduca aunque nadie avance',()=>{
  let semilla=715;
  const azar=()=> (semilla=(Math.imul(semilla,1664525)+1013904223)>>>0)%64;
  const vias=new Set();
  const agentes=Array.from({length:64},(_,id)=>{
    const edge={}; vias.add(edge);
    return {id,edge,avance:0,wait:0};
  });
  for(let i=0;i<10000;i++) {
    const c=agentes[azar()],o=agentes[azar()];
    const t=turno(c,o,2,i);
    assert.equal(!!t,o.id<c.id);
    if(!t) continue;
    t.salida=10;
    assert.ok(vigente(t,i,vias));
    assert.ok(!vigente(t,t.vence,vias));
    for(const cambio of [{avance:11},{wait:1},{fuera:true},{revision:1}])
      assert.ok(!vigente({...t,o:{...o,...cambio}},i,vias));
    vias.delete(o.edge); assert.ok(!vigente(t,i,vias)); vias.add(o.edge);
  }
});
