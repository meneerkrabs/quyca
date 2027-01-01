import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext } from '../src/context.js';
import { traffic } from '../src/life/traffic.js';
import { touches } from '../src/drive/cuerpo.js';
import { radios } from '../src/life/giro.js';

function calle(width,filas,jugador) {
  const roads=[{kind:'trunk',name:'',width,line:[[-220,0],[-140,0],[-100,0],[0,0]]}];
  const ctx=makeContext({roads,height:()=>0,stops:[],busRoad:()=>filas[0][0]===9});
  Object.assign(ctx.player,{x:0,z:1});
  ctx.net.host=false;
  const f=traffic(ctx,()=>0,()=>true,715);
  f.apply(filas.map(([tipo,x,s=1],i)=>[i+1,tipo,x*100,Math.round(s*width*25),s*400,0,s*157,0]));
  ctx.net.host=true; ctx.player.z=6.5; if(jugador) Object.assign(ctx.player,jugador);
  return f;
}
function paso(f,ancho) {
  const antes=f.cars.map(c=>[c.x,c.z,c.dx,c.dz]);
  f.update(.05,[]);
  for(const [i,c] of f.cars.entries()) {
    const [x,z,dx,dz]=antes[i],a=c.x-x,b=c.z-z,d=Math.hypot(a,b);
    const giro=Math.abs(Math.atan2(dx*c.dz-dz*c.dx,dx*c.dx+dz*c.dz));
    if(c.speed===0) assert.equal(d,0);
    assert.ok(d<.65 && giro<=.06251 && giro*radios[c.kind]<=d+1e-8);
    if(d) assert.ok(Math.atan2(Math.abs(a*c.dz-b*c.dx),Math.abs(a*c.dx+b*c.dz))<=.03996);
    const l=c.r+c.end;
    assert.ok(Math.abs(c.z)+Math.abs(c.dz)*l+Math.abs(c.dx)*c.r<=ancho/2+.001,`${c.kind}: borde ${c.x},${c.z}`);
    assert.ok(c.x+Math.abs(c.dx)*l+Math.abs(c.dz)*c.r<=0);
    assert.ok(!f.cars.some(o=>o!==c && touches(c,o)));
  }
}
for(const [tipo,ancho] of [[0,7],[1,7],[6,5],[7,6.5],[8,5],[9,12]]) test(`media vuelta sin deslizar: ${tipo}`,()=>{
  const f=calle(ancho,[[tipo,-42]]),c=f.cars[0]; let atras=false;
  for(let i=0;i<950 && !(c.x< -50 && c.dx<0);i++) { paso(f,ancho); atras ||= c.speed<0; }
  assert.ok(c.dx<-.98 && c.x< -50);
  assert.equal(atras,tipo>=6);
});
test('tres carros dejan sitio para salir',()=>{
  const f=calle(6.5,[[7,-26],[8,-44],[7,-63]]);
  for(let i=0;i<1500 && !f.cars.every(c=>c.dx<0 && c.x< -25);i++) paso(f,6.5);
  assert.ok(f.cars.every(c=>c.dx<0 && c.x< -25));
});
test('dos coches en una calle angosta negocian el paso',()=>{
  const f=calle(4,[[7,-68],[8,-36,-1]]);
  for(let i=0;i<200 && f.cars[0].x<f.cars[1].x+6;i++) paso(f,4);
  assert.ok(f.cars[0].x>f.cars[1].x+6);
});

test('enfrentados sobre la raya, el de menor prioridad retrocede y abre paso',()=>{
  const f=calle(5,[[7,-66],[8,-61,-1]]);
  for(const c of f.cars) { c.z=0; c.vx=c.vz=c.speed=0; }
  let cedio=false;
  for(let i=0;i<400 && f.cars[0].x<f.cars[1].x+6;i++) {
    paso(f,5); cedio ||= f.cars.some(c=>c.speed<0);
  }
  assert.ok(cedio && f.cars[0].x>f.cars[1].x+6);
});

test('deja libre el paso a quien atraviesa el extremo de la calle',()=>{
  const f=calle(5,[[7,-12]],{mode:'voertuig',vehicle:'auto',x:-7,z:1.25,yaw:0,speed:0});
  for(let i=0;i<140;i++) f.update(.05,[]);
  assert.ok(f.cars[0].x< -14);
});

test('el segundo deja retroceder al que cede el paso al jugador',()=>{
  const f=calle(5,[[7,-12],[8,-16.8]],{mode:'voertuig',vehicle:'auto',x:-7.5,z:1.25,yaw:0,speed:0});
  let atras=false;
  for(let i=0;i<160;i++) { f.update(.05,[]); atras ||= f.cars[1].x< -19.5; }
  assert.ok(atras);
});
