import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext } from '../src/context.js';
import { traffic } from '../src/life/traffic.js';

function tramo(tipo=7, ancho=8, filas, cruce=false) {
  const roads=[{kind:'trunk',name:filas?.[1]?.[1]===9?'Circunvalar':'',width:ancho,line:[[-200,0],[-100,0],[100,0],[200,0]]}];
  if(cruce) roads.push({kind:'residential',width:6,line:[[7,-50],[7,50]]});
  const ctx=makeContext({roads,height:()=>0});
  Object.assign(ctx.player,{x:0,z:ancho/4,vehicle:'auto',yaw:-Math.PI/2});
  ctx.net.host=false;
  const f=traffic(ctx,()=>0,()=>true,1);
  f.apply(filas??[[1,tipo,-800,ancho*25,300,0,157,0]]);
  ctx.net.host=true;
  const paso=(n=1,gente=[])=>{for(let i=0;i<n;i++) f.update(.05,gente);};
  return {ctx,f,paso,c:f.cars[0]};
}
for(const [tipo,limite] of [[0,5],[1,5],[7,12],[8,12]]) test(`adelanta tipo ${tipo} y vuelve sin saltar`,()=>{
  const {c,paso,ctx}=tramo(tipo);
  let pitos=0;
  ctx.bus.on('traffic:horn',()=>pitos++);
  for(let i=0;i<limite*20;i++) {
    const {x,z}=c;
    paso();
    assert.ok(Math.hypot(c.x-x,c.z-z)<.55);
    if(Math.abs(c.x)<2) assert.ok(2-c.z>c.r+1);
  }
  assert.ok(c.x>2+c.r+c.end && c.z===2, String(c.x));
  assert.equal(pitos,tipo>=7?1:0);
  paso(80);
  assert.equal(c.z,2);
});
test('relevo a mitad de la maniobra',()=>{
  const a=tramo();
  for(let i=0;i<200 && a.c.z>-.5;i++) a.paso();
  assert.ok(a.c.z<=-.5);
  const b=tramo(7,8,a.f.snapshot());
  b.paso();
  assert.ok(Math.hypot(a.c.x-b.c.x,a.c.z-b.c.z)<.5);
  b.paso(130);
  assert.ok(b.c.x>8 && b.c.z===2);
});
test('no adelanta una fila ni al bus detenido',()=>{
  for(const tipo of [7,9]) {
    const {ctx,f,c,paso}=tramo(7,8,[[1,7,-800,200,300,0,157,0],[2,tipo,0,200,0,0,157,0]]);
    ctx.player.z=20;
    paso();
    Object.assign(f.cars[1],{type:tipo,dwell:tipo===9?30:0,cruise:0,speed:0});
    paso(260);
    assert.ok(c.x<0 && c.z===2);
  }
});
test('esquiva un vehículo propio estacionado',()=>{
  const {ctx,c,paso}=tramo();
  ctx.drive={parked:{...ctx.player},space:{wall:()=>false}};
  Object.assign(ctx.player,{mode:'voet',vehicle:'voet',z:20});
  paso(240);
  assert.ok(c.x>8 && c.z===2);
});
for(const caso of ['estrecha','peatón','frente','muro','cruce','bus']) test('espera: '+caso,()=>{
  const {ctx,c,paso}=tramo(7,caso==='estrecha'?4:8,undefined,caso==='cruce');
  if(caso==='frente') ctx.peers.set('otro',{x:30,z:-2,yaw:Math.PI/2,speed:9,mode:'voertuig'});
  if(caso==='bus') ctx.dynamic.set('bus',{x:8,z:2,kind:'bus',dwell:8,r:1.06,end:2.42});
  if(caso==='muro') ctx.drive={space:{wall:(x,z)=>Math.abs(x-6)<1 && z<0}};
  paso(260,caso==='peatón'?[{x:6,z:-2,r:.35,vx:0,vz:0}]:[]);
  assert.ok(c.x<0 && c.z===ctx.player.z);
});
test('las poses nuevas del mismo par conservan la espera y el adelantamiento',()=>{
  const {ctx,c,paso}=tramo();
  const otro={...ctx.player};
  ctx.player.z=40;
  for(let i=0;i<240;i++) {
    ctx.peers.set('conductor',{...otro});
    paso();
  }
  assert.ok(c.x>4 && c.z===2);
});
test('un relevo al regresar no duplica la corrección lateral',()=>{
  const a=tramo();
  for(let i=0;i<220 && a.c.x<7;i++) a.paso();
  assert.ok(a.c.x>=7);
  const b=tramo(7,8,a.f.snapshot());
  b.paso();
  assert.ok(Math.hypot(a.c.x-b.c.x,a.c.z-b.c.z)<.5);
});
test('un peatón que entra después de salir obliga a frenar',()=>{
  const a=tramo();
  for(let i=0;i<200 && !a.c.pass;i++) a.paso();
  const persona={x:-2,z:-2,vx:0,vz:0,r:.35};
  a.paso(60,[persona]);
  assert.ok(a.c.x<persona.x-1.3);
});
test('una moto puede evitar otra caída',()=>{
  const {ctx,c,paso}=tramo(1,8,[[1,1,-800,200,300,0,157,0],[2,1,0,200,0,0,157,800]]);
  ctx.player.z=20;
  paso(45);
  assert.ok(c.z<1.9);
});
test('las siete columnas antiguas conservan el desvío en otro conductor',()=>{
  const a=tramo(1);
  for(let i=0;i<98 && a.c.z>0;i++) a.paso();
  const b=tramo(1,8,a.f.snapshot().map(row=>row.slice(0,7)));
  b.ctx.peers.set('anterior',{...b.ctx.player});
  b.ctx.player.z=30;
  b.paso();
  assert.ok(Math.hypot(a.c.x-b.c.x,a.c.z-b.c.z)<.5);
  b.paso(120);
  assert.ok(b.c.x>8 && b.c.z===2);
});
test('si se despeja el carril contrario vuelve a intentarlo',()=>{
  const {ctx,paso,c}=tramo();
  ctx.peers.set('frente',{x:8,z:-2,speed:6,yaw:Math.PI/2,mode:'voertuig'});
  paso(120);
  assert.ok(c.x<0 && c.z===2);
  ctx.peers.clear();
  paso(140);
  assert.ok(c.x>8 && c.z===2);
});
for(const caso of ['frente','peatón','otro adelantamiento']) test('cede y retrocede ante '+caso,()=>{
  const {c,ctx,paso}=tramo();
  for(let i=0;i<200 && c.x<-.5;i++) paso();
  assert.ok(c.pass && c.z<0);
  const o={x:5,z:-2,r:.8,end:1,vx:0,vz:0,pass:caso==='otro adelantamiento'?{}:null,id:0};
  if(caso!=='peatón') ctx.peers.set('otro',o);
  paso(160,caso==='peatón'?[o]:[]);
  assert.ok(!c.pass && c.x<-4 && c.z===2);
  ctx.peers.clear(); paso(240);
  assert.ok(c.x>10 && c.z===2);
});
test('no se reserva un vehículo desviado ni detenido en el otro carril',async()=>{
  const {available}=await import('../src/life/access.js');
  const {c,paso}=tramo();
  for(let i=0;i<200 && c.z>0;i++) paso();
  c.speed=0;
  assert.ok(!available(c,{x:c.x,z:c.z,mode:'voet'}));
});
for(const x of [-2,7]) test('el relevo conserva el plan y su objetivo en x='+x,()=>{
  const a=tramo();
  for(let i=0;i<220 && a.c.x<x;i++) a.paso();
  const b=tramo(7,8,JSON.parse(JSON.stringify(a.f.snapshot())));
  b.ctx.player.z=40; b.paso();
  assert.ok(b.c.pass?.obstacle && Math.abs(b.c.pass.start-a.c.pass.start)<.02);
  b.paso(150); assert.ok(b.c.x>10 && b.c.z===2);
});
test('relevo en la parada conserva los segundos pendientes',()=>{
  const a=tramo(7,8,[[1,7,-800,200,300,0,157,0],[2,9,2000,200,0,0,157,0]]);
  a.paso(); Object.assign(a.f.cars[1],{dwell:3.5,waited:4.5,speed:0,vx:0});
  const b=tramo(7,8,a.f.snapshot()); b.paso(40);
  assert.ok(Math.abs(b.f.cars[1].dwell-1.5)<.01);
  b.paso(50); assert.ok(b.f.cars[1].speed>0);
});
test('espera sin deslizarse con el frente bloqueado y completa el regreso al abrirse',()=>{
  const {ctx,c,paso}=tramo();
  for(let i=0;i<200 && c.x<5;i++) paso();
  assert.ok(c.pass && c.s>=c.pass.back);
  c.speed=0;
  ctx.peers.set('frente',{x:c.x+4,z:-2,mode:'voertuig',vehicle:'auto',speed:0});
  const {x,z,dx,dz}=c;
  for(let i=0;i<100;i++) {
    paso();
    assert.deepEqual([c.x,c.z,c.dx,c.dz],[x,z,dx,dz]);
  }
  ctx.peers.clear();
  paso(100);
  assert.ok(!c.pass && c.z===2,`${c.x},${c.z}`);
});
test('no da marcha atrás contra un peatón y se retira cuando se aparta',()=>{
  const {ctx,c,paso}=tramo();
  for(let i=0;i<200 && c.x<-.5;i++) paso();
  c.speed=0;
  const x=c.x;
  ctx.peers.set('frente',{x:5,z:-2,mode:'voertuig',vehicle:'auto',speed:0});
  paso(40,[{x:x-2,z:c.z,r:.4,vx:0,vz:0}]);
  assert.equal(c.x,x);
  paso(160); assert.ok(!c.pass && c.z===2);
});
test('dos conductores de frente despejan la vía sin tocarse ni desaparecer',()=>{
  const {f,c,paso}=tramo(7,8,[[1,7,-800,200,300,0,157,0],[2,7,8000,-200,0,0,-157,0]]);
  const otro=f.cars[1];
  for(let i=0;i<200 && c.x<-.5;i++) paso();
  assert.ok(c.pass);
  Object.assign(otro,{x:12,s:88,speed:6});
  for(let i=0;i<420;i++) {
    paso();
    if(Math.abs(c.z-otro.z)<1) assert.ok(Math.abs(c.x-otro.x)>3.8);
  }
  assert.ok(f.cars.includes(c) && f.cars.includes(otro));
  assert.ok(otro.x<-10 && c.x>10 && c.z===2,`${otro.x}, ${c.x}, ${c.z}`);
});
test('el relevo durante el retroceso conserva el sentido y la versión del plan',async()=>{
  const {valid}=await import('../src/net/protocol.js');
  const a=tramo();
  for(let i=0;i<200 && a.c.x<-.5;i++) a.paso();
  const o={x:6,z:-2,r:.9,end:1,vx:0,vz:0};
  a.ctx.peers.set('frente',o); a.paso(20);
  assert.ok(a.c.speed<0);
  const rows=a.f.snapshot();
  const world=['w',[9,1,1],[0,0,0,0,0,false,0,false],rows];
  assert.ok(valid(world));
  const b=tramo(7,8,rows);
  b.ctx.peers.set('frente',o); b.paso();
  assert.ok(b.c.speed<0 && b.c.x<a.c.x);
  b.paso(140); assert.ok(!b.c.pass && b.c.z===2);
  rows[0][8]=2; assert.ok(!valid(world));
});
test('un seguidor deja libre la salida de emergencia',()=>{
  const {ctx,f,c,paso}=tramo(7,8,[[1,7,-800,200,300,0,157,0],[2,7,-7000,200,0,0,157,0]]);
  const seguidor=f.cars[1];
  for(let i=0;i<200 && !c.pass;i++) paso();
  assert.ok(c.pass);
  Object.assign(seguidor,{x:-21,s:79,speed:5});
  for(let i=0;i<80 && c.x<0;i++) paso();
  ctx.peers.set('frente',{x:6,z:-2,r:.9,end:1,vx:0,vz:0});
  paso(200);
  assert.ok(!c.pass && c.z===2 && seguidor.x<c.x-4,`${c.x},${c.z},${seguidor.x}`);
});
test('la abscisa del bus admite el kilómetro 26 de la Circunvalar',async()=>{
  const {valid}=await import('../src/net/protocol.js');
  const a=tramo(7,8,[[1,7,-800,200,300,0,157,0],[2,9,2000,200,0,0,157,0]]);
  a.paso(); Object.assign(a.f.cars[1],{stop:{pos:26000},dwell:4});
  const rows=a.f.snapshot();
  const world=['w',[9,1,1],[0,0,0,0,0,false,0,false],rows];
  assert.ok(valid(world));
  rows[1][11]=Number.MAX_SAFE_INTEGER;
  assert.ok(!valid(world));
});
test('el relevo al salir reconoce el obstáculo original entre los pares',()=>{
  const a=tramo();
  for(let i=0;i<180 && a.c.z>1.8;i++) a.paso();
  const b=tramo(7,8,a.f.snapshot());
  b.ctx.peers.set('conductor',{...a.ctx.player}); b.ctx.player.z=35;
  b.paso(5);
  assert.ok(b.c.pass && !b.c.pass.retreat && b.c.x>a.c.x);
});
for (const [caso, cambia] of [['ancho imposible', r => { r[15] = 2000; }], ['desvío inicial imposible', r => { r[14] = -1500; r[16] = r[13] + 1; }],
  ['plan que no coincide con la posición', r => { r[14] = 0; r[15] = 1; }]]) test('el relevo descarta un plan ajeno a la vía: ' + caso, () => {
  const a = tramo();
  for (let i = 0; i < 200 && a.c.z > -.5; i++) a.paso();
  const filas = JSON.parse(JSON.stringify(a.f.snapshot()));
  cambia(filas[0]);
  const b = tramo(7, 8, filas);
  let { x, z } = b.c;
  for (let i = 0; i < 200; i++) {
    b.paso();
    assert.ok(Math.abs(b.c.z) < 3.2, `fuera de la calzada: ${b.c.z}`);
    assert.ok(Math.hypot(b.c.x - x, b.c.z - z) < .6, `salto de ${Math.hypot(b.c.x - x, b.c.z - z)}`);
    ({ x, z } = b.c);
  }
});
test('un anfitrión lejano sigue enviando el bus que lleva a otra persona', () => {
  const { ctx, f, paso } = tramo(9, 8, [[2, 9, 0, 200, 0, 0, 157, 0], [3, 7, 3000, 200, 0, 0, 157, 0]]);
  ctx.player.x = 0; ctx.player.z = 600;
  ctx.peers.set('pasajera', { x: 0, z: 2, mode: 'bus', vehicle: 'bus', speed: 0 });
  assert.deepEqual(f.snapshot().map(r => r[0]), [2]);
  ctx.peers.clear();
  assert.deepEqual(f.snapshot(), []);
});