import test from 'node:test';
import assert from 'node:assert/strict';
import { turno, vigente } from '../src/continente/vida/turnos.js';

test('cada espera desciende en orden de admisión y caduca aunque nadie avance',()=>{
  let semilla=715;
  const azar=()=> (semilla=(Math.imul(semilla,1664525)+0x3c6ef35f)>>>0)>>>26;
  const vias=new Set();
  const agentes=Array.from({length:64},(_,id)=>{
    const edge={}; vias.add(edge);
    return {id,edge,avance:0,wait:0};
  });
  for(let i=0;i<10000;i++) {
    const c=agentes[azar()],o=agentes[azar()];
    const t=turno(c,o,azar()*10,i);
    assert.equal(!!t,o.id<c.id);
    if(!t) continue;
    assert.ok(t.vence<=i+90 && t.vence>i);
    t.salida=10;
    assert.ok(vigente(t,i,vias));
    assert.ok(!vigente(t,t.vence,vias));
    for(const cambio of [{avance:11},{wait:1},{fuera:true},{revision:1}])
      assert.ok(!vigente({...t,o:{...o,...cambio}},i,vias));
    vias.delete(o.edge); assert.ok(!vigente(t,i,vias)); vias.add(o.edge);
  }
});
import { retorno } from '../src/continente/vida/carriles.js';
test('retorno continuo en doble sentido, sin invadir un muro ni girar sobre el sitio',()=>{
  const a={x:0,z:0},b={x:30,z:0,out:[]}, road={width:6};
  const e={a,b,road,length:30,dx:1,dz:0,offset:1.5};
  const c={r:.4,end:.65,radio:.75};
  const ctx={world:{height:()=>0,listo:()=>true},drive:{space:{}}};
  assert.ok(!retorno(ctx,c,e,10));
  b.out.push({...e,a:b,b:a,dx:-1});
  const curva=retorno(ctx,c,e,10);
  assert.equal(curva[0].z,1.5);
  assert.equal(curva.at(-1).z,-1.5);
  for(let i=1;i<curva.length;i++) {
    const q=curva[i],p=curva[i-1];
    assert.ok(q.d>p.d && Math.hypot(p.x-q.x,p.z-q.z)<.4 && Math.abs(q.z)<2.6);
  }
  ctx.drive.space.wall=x=>x>11;
  assert.ok(!retorno(ctx,c,e,10));
});
test('en vía compartida la moto sale del eje y regresa a él sin cortar la curva',()=>{
  const a={x:0,z:0}, b={x:30,z:0,out:[]}, road={width:4};
  const e={a,b,road,length:30,dx:1,dz:0,offset:1};
  const c={r:.4,end:.65,radio:.75};
  const ctx={world:{height:()=>0,listo:()=>true},drive:{space:{}}};
  assert.ok(!retorno(ctx,c,e,10,true));
  b.out.push({...e,a:b,b:a,dx:-1});
  assert.ok(!retorno(ctx,c,e,10));
  const puntos=retorno(ctx,c,e,10,true);
  assert.equal(puntos[0].z,0);
  assert.equal(puntos.at(-1).z,0);
  assert.equal(puntos.at(-1).dx,-1);
  for(let i=1;i<puntos.length;i++) {
    const p=puntos[i-1],q=puntos[i];
    assert.ok(q.d>p.d && Math.hypot(q.x-p.x,q.z-p.z)<.4);
    assert.ok(Math.abs(q.z)+Math.abs(q.dz)*1.05+Math.abs(q.dx)*.4<=2);
  }
  assert.ok(!retorno(ctx,c,e,26,true));
  ctx.drive.space.wall=x=>x>12;
  assert.ok(!retorno(ctx,c,e,10,true));
});