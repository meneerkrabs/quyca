import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext } from '../src/context.js';
import { traffic } from '../src/life/traffic.js';

// El centro describe la cuerda. Frente al rumbo final se admite medio giro
// del paso (1,8 grados a 20 Hz) y unas décimas por redondeo.
function medir(c,dt,paso,radio) {
  const {x,z,dx,dz}=c;
  paso();
  const a=c.x-x,b=c.z-z,d=Math.hypot(a,b);
  const giro=Math.abs(Math.atan2(dx*c.dz-dz*c.dx,dx*c.dx+dz*c.dz));
  if(!c.speed) assert.equal(d,0);
  if(d>0) {
    const deriva=Math.atan2(Math.abs(a*c.dz-b*c.dx),Math.abs(a*c.dx+b*c.dz));
    assert.ok(deriva<.04,`deriva ${deriva*180/Math.PI} en ${x}`);
  }
  assert.ok(giro<=1.25*dt+1e-9 && giro*radio<=d+1e-9,`giro ${giro}, paso ${d} en ${x}`);
}
for(const hz of [30,60,20]) for(const [caso,tipo,radio] of [
  ['parado',7,4.5],['lento',8,4.5],['estacionado',6,3],['relevo',7,4.5],
  ['retirada',7,4.5],['derecha',1,2.2],['curva',9,7],['scooter',0,1.9]
]) test(`${caso} a ${hz} Hz`,()=>{
  const curva=caso==='curva', derecha=caso==='derecha';
  const line=curva?[[-200,0],[-150,0],[0,0],[0,150]]:[[-250,0],[-200,0],[200,0],[250,0]];
  const ctx=makeContext({roads:[{kind:'trunk',width:8,name:'Circunvalar',line}],height:()=>0});
  Object.assign(ctx.player,{x:0,z:2,vehicle:'auto',yaw:-Math.PI/2});
  if(caso==='lento') ctx.player.speed=1;
  if(caso==='estacionado') ctx.drive={parked:{...ctx.player}};
  if(curva || derecha || ctx.drive) ctx.player.z=50;
  const iniciar=filas=>{
    ctx.net.host=false;
    const f=traffic(ctx,()=>0,()=>true,715);
    f.apply(filas); ctx.net.host=true;
    return f;
  };
  const filas=[[10,tipo,derecha?-1100:-3500,200,700,0,157,0]];
  if(derecha) filas.push([20,6,0,200,400,0,157,0]);
  let f=iniciar(filas), relevo=false, vuelta=false, retiro=false, lado=false;
  for(let i=0;i<hz*18;i++) {
    const c=f.cars[0];
    if(caso==='lento') ctx.player.x+=1/hz;
    medir(c,1/hz,()=>f.update(1/hz,[]),radio);
    if(caso==='relevo' && !relevo && c.z<1) {
      f=iniciar(f.snapshot()); relevo=true;
      assert.ok(Math.hypot(c.dx-f.cars[0].dx,c.dz-f.cars[0].dz)<.006);
    }
    if(caso==='retirada' && !retiro && c.x> -2) {
      ctx.peers.set('frente',{x:6,z:-2,r:.9,end:1,vx:0,vz:0}); retiro=true;
    }
    if(retiro && c.speed<0) vuelta=true;
    if(derecha && Math.abs(c.x-f.cars[1].x)<1 && c.z>3.15) lado=true;
    if(curva?c.z>20:c.x>35) break;
  }
  const c=f.cars[0];
  assert.ok(curva?c.z>20:caso==='retirada'?vuelta && c.x< -8:caso==='lento'?c.x>5:c.x>20,`${c.x},${c.z}`);
  if(derecha) assert.ok(lado);
  if(caso==='relevo') assert.ok(relevo);
});

import { makeSpace } from '../src/drive/space.js';
test('la punta girada de un bus también ocupa espacio para quien va a pie',()=>{
  const bus={kind:'bus',x:0,z:0,dx:.6,dz:.8,r:1.06,end:2.42};
  const espacio=makeSpace({roads:[],buildings:[],areas:[],onLand:()=>true,height:()=>0},new Map([['bus',bus]]));
  const p={x:3,z:4,yaw:0,vehicle:'voet'};
  assert.equal(espacio.contact(p,2.1,2.8)?.id,'bus');
  assert.notEqual(espacio.contact(p,-2.1,2.8)?.id,'bus');
});

test('no mete la fila en un callejón que obliga a girar en el sitio',()=>{
  const roads=[{kind:'residential',width:5,line:[[0,0],[0,36]]},
    {kind:'trunk',width:8,line:[[-200,0],[0,0],[100,0],[200,0]]}];
  const ctx=makeContext({roads,height:()=>0});
  Object.assign(ctx.player,{x:0,z:45}); ctx.net.host=false;
  const f=traffic(ctx,()=>0,()=>true,715);
  f.apply([[1,7,-3000,200,600,0,157,0]]); ctx.net.host=true;
  for(let i=0;i<300;i++) f.update(.05,[]);
  assert.ok(f.cars[0].x>30);
});

test('el relevo no salta a la última muestra durante la interpolación',()=>{
  const roads=[{kind:'trunk',width:8,line:[[-200,0],[-100,0],[100,0],[200,0]]}];
  const crear=()=>{
    const ctx=makeContext({roads,height:()=>0});
    Object.assign(ctx.player,{x:0,z:2,vehicle:'auto',yaw:-Math.PI/2});
    ctx.net.host=false;
    return {ctx,f:traffic(ctx,()=>0,()=>true,715)};
  };
  const a=crear(), b=crear(), dt=1/60;
  a.f.apply([[1,7,-3000,200,600,0,157,0]]); a.ctx.net.host=true;
  for(let i=0;i<300 && a.f.cars[0].x< -16;i++) a.f.update(dt,[]);
  b.f.apply(a.f.snapshot()); b.f.update(.1,[]);
  const c=b.f.cars[0], {dx,dz}=c;
  for(let i=0;i<6;i++) a.f.update(dt,[]);
  b.f.apply(a.f.snapshot());
  assert.deepEqual([c.dx,c.dz],[dx,dz]);
  b.f.update(dt,[]);
  const {x,z}=c;
  b.ctx.net.host=true;
  medir(c,dt,()=>b.f.update(dt,[]),4.5);
  assert.ok(c.pass && c.edge.dx===1 && Math.hypot(c.x-x,c.z-z)<.1);
});

import { cruzar } from '../src/life/cruces.js';
test('un peatón encerrado entre dos carrocerías puede volver al andén antes de la mitad',()=>{
  const a={x:0,z:2.25,phase:5,r:.34,home:{x:0,z:5,dx:1,dz:0,w:5},
    travesia:{avance:2.75,meta:5,espera:0,ritmo:1.65}};
  const jugador={x:0,z:0,mode:'voertuig'};
  const fila=[-1,1].map(s=>({x:s*2.48,z:2.25,dx:1,dz:0,r:.88,end:1.13,speed:0}));
  for(let i=0;i<300 && a.travesia;i++) {
    const {x,z}=a;
    cruzar(a,fila,.05,jugador);
    assert.ok(Math.hypot(a.x-x,a.z-z)<.17);
  }
  assert.ok(a.z>4.9 && !a.travesia);
});
