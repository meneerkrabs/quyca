import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext } from '../src/context.js';
import { controller } from '../src/drive/control.js';

function recta() {
  const ctx=makeContext({roads:[{kind:'trunk',name:'Circunvalar',width:8,line:[[-100,0],[0,0],[120,0],[200,0]]}],
    height:()=>0,onLand:()=>true,buildings:[],areas:[]});
  const drive=ctx.drive=controller(ctx);
  const meta={x:100,z:0};
  ctx.bus.emit('teleport',{x:0,z:2,yaw:-Math.PI/2});
  const avanzar=n=>{for(let i=0;i<n;i++) drive.update(.05);};
  return {ctx,drive,meta,avanzar,p:ctx.player};
}
test('llega por la derecha sin cambiar la cámara ni las entradas',()=>{
  const {ctx,p,drive,meta,avanzar}=recta();
  ctx.input.lookX=1;
  assert.ok(drive.auto.start(meta));
  avanzar(40);
  assert.ok(p.x>2 && p.x<12 && drive.auto.active);
  assert.equal(ctx.input.throttle,0);
  avanzar(420);
  assert.ok(!drive.auto.active && p.speed===0 && p.x>94 && p.z>1);
});
test('el control manual siempre tiene prioridad',()=>{
  for(const key of ['steer','throttle','brake','handbrake']) {
    const {ctx,drive,meta,avanzar}=recta();
    assert.ok(drive.auto.start(meta));
    ctx.input[key]=1;
    avanzar(1);
    assert.ok(!drive.auto.active);
  }
});
test('no conduce sin ruta ni como pasajero, a pie, en bus o caído',()=>{
  const {p,drive,meta}=recta();
  assert.ok(!drive.auto.start({x:2000,z:3000}));
  for(const [k,v] of Object.entries({mode:'voet',busy:'bus',passenger:true,fall:1,vehicle:'taxi'})) {
    const old=p[k]; p[k]=v;
    assert.ok(!drive.auto.start(meta)); p[k]=old;
  }
});
test('espera ante un peatón y avisa del bloqueo',()=>{
  const {ctx,p,drive,meta,avanzar}=recta();
  ctx.dynamic.set('persona',{kind:'persona',x:30,z:2,r:.4,vx:0,vz:0});
  const avisos=[];
  ctx.bus.on('notify',e=>avisos.push(e.text));
  assert.ok(drive.auto.start(meta)); avanzar(700);
  assert.ok(!drive.auto.active && p.x<29 && p.speed===0 && avisos.length===2);
});
test('se desvía en la recta libre y no roza el carro parado',()=>{
  const {ctx,p,drive,meta,avanzar}=recta();
  ctx.peers.set('otro',{x:40,z:2,mode:'voertuig',vehicle:'auto',speed:0,yaw:-Math.PI/2});
  assert.ok(drive.auto.start(meta));
  for(let i=0;i<600;i++) {
    avanzar(1);
    if(Math.abs(p.x-40)<3) assert.ok(p.z<-.3 && p.z>=-3);
  }
  assert.ok(!drive.auto.active && p.x>94 && p.z>1);
});
test('cambio de sentido en tres tiempos dentro de la vía',()=>{
  for(const vehicle of ['auto','pickup','motor','golfkar']) {
    const {ctx,p,drive,meta,avanzar}=recta();
    ctx.bus.emit('vehicle',{vehicle});
    ctx.bus.emit('teleport',{x:0,z:-2,yaw:Math.PI/2});
    assert.ok(drive.auto.start(meta));
    for(let i=0;i<700 && drive.auto.active;i++) {
      avanzar(1);
      assert.ok(Math.abs(p.z)<3.1,`${vehicle}: ${p.z}`);
    }
    assert.ok(!drive.auto.active && p.x>94 && p.z>1,vehicle);
  }
});
test('un préstamo vencido detiene el piloto y no permite reiniciarlo',()=>{
  const {ctx,p,drive,meta,avanzar}=recta();
  drive.toggle();
  ctx.loanValid=()=>true;
  assert.ok(drive.start('loan',{x:0,z:2,yaw:-Math.PI/2,vehicle:'auto'}));
  assert.ok(drive.auto.start(meta)); avanzar(5);
  ctx.loanValid=()=>false; avanzar(1);
  assert.ok(!drive.auto.active && !drive.auto.start(meta) && !p.speed);
});
test('el alto de policía frena sin reanudar la marcha',()=>{
  const {ctx,drive,p,avanzar,meta}=recta();
  ctx.bus.emit('vehicle',{vehicle:'motor'});
  assert.ok(drive.auto.start(meta)); avanzar(80);
  const v=p.speed;
  ctx.bus.emit('police:signal'); avanzar(1);
  assert.ok(p.speed>0 && p.speed<v);
  avanzar(75);
  assert.ok(!drive.auto.active && !p.speed && p.x<80);
  avanzar(50); assert.equal(p.speed,0);
  assert.ok(drive.auto.start(meta));
});
test('el piloto vuelve detrás del obstáculo si se cierra el paso',()=>{
  const {ctx,p,drive,meta,avanzar}=recta();
  ctx.peers.set('parado',{x:40,z:2,mode:'voertuig',vehicle:'auto',speed:0,yaw:-Math.PI/2});
  assert.ok(drive.auto.start(meta));
  for(let i=0;i<400 && p.x<38;i++) avanzar(1);
  assert.ok(p.z<0);
  ctx.dynamic.set('frente',{x:45,z:-2,r:.9,end:1.1,vx:0,vz:0});
  avanzar(200);
  assert.ok(p.x<32 && p.z>1,`${p.x},${p.z}`);
  ctx.dynamic.clear(); avanzar(550);
  assert.ok(!drive.auto.active && p.x>94);
});
for(const [nombre,z] of [['mar',65],['hotel',18]]) test('fin de vía sin llegada falsa: '+nombre,()=>{
  const {ctx,drive,avanzar,p}=recta(), avisos=[];
  ctx.bus.on('notify',e=>avisos.push(e.text));
  assert.ok(drive.auto.start({x:100,z,name:nombre}));
  avanzar(500);
  assert.equal(p.speed,0); assert.ok(p.x>92 && p.z<4);
  assert.match(avisos.at(-1),/niet dichterbij/);
});
test('un punto justo detrás ya está al alcance desde la misma vía',()=>{
  const {drive,p,avanzar}=recta();
  assert.ok(drive.auto.start({x:-3,z:2})); avanzar(30);
  assert.ok(!drive.auto.active && p.speed===0 && Math.abs(p.x)<2);
});
test('el final ocupado se desplaza a una plaza libre',()=>{
  const {drive,ctx,p,meta,avanzar}=recta();
  ctx.dynamic.set('ocupado',{x:99,z:2,r:1,end:1,kind:'auto'});
  assert.ok(drive.auto.start(meta));
  assert.ok(drive.auto.endpoint?.x<96);
  avanzar(500); assert.ok(p.x<96 && !p.speed);
});
test('la SUV mantiene el asfalto en el giro cerrado hacia Calle 6',()=>{
  const roads=[{kind:'trunk',name:'Circunvalar',width:9,line:[[481.2,-5625.6],[504,-5647.5],[519.6,-5664.5],[526.3,-5672.4],[567.9,-5722.1]]},
    {kind:'residential',name:'Calle 6',width:5,line:[[567.9,-5722.1],[637.5,-5595.3]]}];
  const ctx=makeContext({roads,height:()=>0,onLand:()=>true,buildings:[],areas:[]});
  const drive=ctx.drive=controller(ctx),p=ctx.player;
  ctx.bus.emit('vehicle',{vehicle:'suv'});
  ctx.bus.emit('teleport',{x:482.76,z:-5623.98,yaw:-.80553});
  assert.ok(drive.auto.start({x:637.5,z:-5595.3}));
  for(let i=0;i<1000 && drive.auto.active;i++) {
    drive.update(.05);
    assert.ok(drive.space.at(p.x,p.z),`${p.x},${p.z}`);
  }
  assert.ok(!drive.auto.active && p.x>630);
});
test('revisa el sitio de parada si se libera durante el viaje',()=>{
  const {drive,ctx,p,meta,avanzar}=recta();
  ctx.dynamic.set('ocupado',{x:99,z:2,r:1,end:1,kind:'auto'});
  assert.ok(drive.auto.start(meta)); avanzar(60); ctx.dynamic.clear();
  avanzar(420); assert.ok(!drive.auto.active && p.x>98 && !p.speed);
});
test('la moto deja un metro de margen sin asignar carrocería al peatón',()=>{
  const {ctx,drive,p,meta,avanzar}=recta();
  ctx.bus.emit('vehicle',{vehicle:'motor'});
  ctx.dynamic.set('persona',{kind:'mens',x:30,z:2,r:.34,vx:0,vz:0});
  assert.ok(drive.auto.start(meta)); avanzar(300);
  assert.ok(p.x>27 && p.x<27.6 && !p.speed,`${p.x}`);
});
test('no acorta el recorrido por un vehículo que solo cruza la meta',()=>{
  const {drive,ctx,p,meta,avanzar}=recta();
  assert.ok(drive.auto.start(meta));
  while(p.x<78 && drive.auto.active) avanzar(1);
  ctx.dynamic.set('cruza',{x:99,z:2,r:1,end:1,kind:'auto',vx:0,vz:6});
  avanzar(8); ctx.dynamic.clear(); avanzar(160);
  assert.ok(!drive.auto.active && p.x>98 && !p.speed,`${p.x}`);
});
test('el aviso de activación identifica el destino',()=>{
  const {ctx,drive,meta}=recta(),avisos=[];
  ctx.bus.on('notify',e=>avisos.push(e.text));
  assert.ok(drive.auto.start({...meta,name:'Hotel Bahía'}));
  assert.match(avisos.at(-1),/Hotel Bahía/);
});
test('el piloto no queda de frente durante la reincorporación',()=>{
  const {ctx,p,drive,meta,avanzar}=recta();
  ctx.peers.set('parado',{x:40,z:2,mode:'voertuig',vehicle:'auto',speed:0,yaw:-Math.PI/2});
  assert.ok(drive.auto.start(meta));
  for(let i=0;i<400 && p.x<44.6;i++) avanzar(1);
  assert.ok(p.z<0);
  ctx.dynamic.set('frente',{x:p.x+4.8,z:-2,r:.9,end:1.1,vx:0,vz:0});
  avanzar(260);
  assert.ok(p.z>1,`${p.x},${p.z}`);
});
test('avanza los últimos metros aunque la salida y la meta compartan nodo',()=>{
  const {drive,ctx,p,avanzar}=recta();
  ctx.bus.emit('teleport',{x:-9,z:2,yaw:-Math.PI/2});
  assert.ok(drive.auto.start({x:0,z:0})); avanzar(180);
  assert.ok(!drive.auto.active && p.x>-2 && p.speed===0,`${p.x}`);
  assert.ok(!drive.auto.start({x:0,z:2000}));
});
