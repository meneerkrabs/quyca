import test from 'node:test';
import assert from 'node:assert/strict';
import { calles, dividir } from '../src/continente/malla.js';

for(const perfil of [true,false]) test(`el andén deja libre la transversal, perfil: ${perfil}`,()=>{
  const t={X0:0,Z0:0,dx:30,dz:30,height:()=>0};
  const a={kind:'residential',width:6,line:[[10,40],[40,40],[70,40]]};
  const b={kind:'primary',width:10,line:[[40,10],[40,40],[40,70]]};
  if(perfil) a.cotas=b.cotas=[0,0,0];
  const [g]=dividir(t,{roads:[a,b],buildings:[],trees:[],areas:[]});
  g.densidad=()=>5;
  g.tramos=g.tramos.filter(([r])=>r===a);
  const {position:p}=calles(t,g,0,0);
  let bordes=0;
  for(let i=0;i<p.length;i+=3) if(Math.abs(p[i+2]-40)>4) {
    bordes++;
    assert.ok(Math.abs(p[i]-40)>5);
  }
  assert.ok(bordes>0);
});
