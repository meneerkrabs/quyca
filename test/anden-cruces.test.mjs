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
for(const elevado of [false,true]) test(`sendero independiente de otro nivel: ${elevado}`,()=>{
  const t={X0:0,Z0:0,dx:30,dz:30,height:()=>0};
  const a={kind:'footway',width:2,line:[[10,40],[70,40]],cotas:[3,3]};
  const b={kind:'primary',width:10,line:[[40,10],[40,70]],cotas:elevado?[10,10]:[3,3]};
  const [g]=dividir(t,{roads:[a,b],buildings:[],trees:[],areas:[]});
  const {position:p}=calles(t,g,0,0);
  const extremos=[];
  for(let i=0;i<p.length;i+=3) if(Math.abs(p[i+2]-40)===1) extremos.push(p[i]);
  assert.ok(extremos.includes(10) && extremos.includes(70));
  assert.equal(extremos.some(x=>x>10 && x<70),!elevado);
  assert.ok(extremos.every(x=>Math.abs(x-40)>5));
});
test('la línea amarilla solo separa sentidos contrarios',()=>{
  const t={X0:0,Z0:0,dx:30,dz:30,height:()=>0};
  // La línea central mide 13 cm: sus bordes quedan a 6,5 cm del eje.
  const central=oneway=>{
    const r={kind:'secondary',width:8,oneway,line:[[10,40],[70,40]]};
    const [g]=dividir(t,{roads:[r],buildings:[],trees:[],areas:[]});
    const {position:p}=calles(t,g,0,0);
    let n=0;
    for(let i=0;i<p.length;i+=3) if(Math.abs(Math.abs(p[i+2]-40)-.065)<.002) n++;
    return n;
  };
  assert.ok(central(false)>0);
  assert.equal(central(true),0);
});
