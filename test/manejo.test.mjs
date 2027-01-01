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
import { conductor, isla } from '../src/life/conductores.js';
test('la mezcla no se agrupa por identificador ni por tipo',()=>{
  for(const seed of [715,136,120]) for(let t=0;t<9;t++) {
    const counts={};
    for(let i=1;i<=2000;i++) {
      const k=conductor(i*9+t,seed).name;
      counts[k]=(counts[k]||0)+1;
    }
    for(const [k,p] of Object.entries(isla)) assert.ok(Math.abs(counts[k]/20-p)<4);
  }
});
for(const tipo of [0,1,7,8]) test(`adelanta al carrito en marcha: ${tipo}`,()=>{
  const {f,c,paso}=calle([fila(10,tipo,-11,8),fila(20,6,0,4)]);
  const lento=f.cars[1];
  let lado=0;
  for(let i=0;i<180;i++) {
    paso();
    if(Math.abs(c.x-lento.x)<1) {
      lado=c.z-lento.z;
      assert.ok(Math.abs(lado)>c.r+lento.r);
    }
  }
  assert.ok(c.x>lento.x+4);
  if(tipo<6) assert.ok(lado>0); else assert.ok(lado<0);
});

function pasajero(tipo) {
  const a=calle([fila(10,tipo,-19,7)]);
  Object.assign(a.ctx.player,{mode:'voet',vehicle:'voet',z:4.4});
  a.ctx.input.horn=true;
  a.paso(80);
  assert.ok(a.c.x>-6 && a.c.x<2 && a.c.speed<.15 && a.c.dwell>0);
}
test('un taxi recoge a quien levanta la mano',()=>pasajero(8));
test('el bus también atiende la mano',()=>pasajero(9));
test('el carrito duda y vuelve a acelerar',()=>{
  const {c,paso}=calle([fila(20,6,-100,4)]);
  let duda=false;
  for(let i=0;i<800;i++) { paso(); if(c.speed<1.5) duda=true; }
  assert.ok(duda && c.speed>2);
});
test('dos entradas simultáneas se turnan aunque ambas estén dentro del cruce',()=>{
  const {f,paso}=calle([fila(1,7,-3,0),[2,7,200,300,0,0,314,0]],715,8,[{kind:'trunk',width:8,line:[[0,100],[0,-100]]}]);
  paso(240);
  assert.ok(f.cars.slice(0,2).every(c=>Math.hypot(c.x,c.z)>10));
});
test('rodear un vehículo en la unión de dos calles de sentido único',()=>{
  const via={kind:'trunk',width:6.5,oneway:1,line:[[-100,0],[-50,0],[0,0],[50,0]]};
  const ctx=makeContext({height:()=>0,roads:[via]});
  Object.assign(ctx.player,{x:0,z:0});ctx.net.host=false;
  const f=traffic(ctx,()=>0,()=>true,715);
  f.apply([fila(10,7,-16,7,0)]);ctx.net.host=true;
  for(let i=0;i<200;i++) { f.update(.05,[]); assert.ok(Math.hypot(f.cars[0].x,f.cars[0].z)>2); }
  assert.ok(f.cars[0].x>5);
});
test('el pito tiene origen, motivo y pausa aunque se mantenga pulsado',()=>{
  const {ctx,paso}=calle([fila(10,1,-20)]);
  const sonidos=[]; ctx.bus.on('traffic:horn',o=>sonidos.push(o));
  ctx.input.horn=true; paso(60);
  assert.equal(sonidos.length,1);
  assert.equal(sonidos[0].motivo,'jugador'); assert.equal(sonidos[0].x,ctx.player.x);
});
test('dos sentidos se abren en el estrechamiento',()=>{
  const {f,paso}=calle([fila(1,7,-3,0,1),[2,7,300,-100,0,0,-157,0]],715,4);
  paso(240); assert.ok(f.cars[0].x>3 && f.cars[1].x< -3);
});
test('la cebra ayuda sin garantizar el paso y una persona delante siempre cuenta',()=>{
  function frenan(z,marcada,mano=false) {
    let n=0;
    for(let id=1;id<=40;id++) {
      const {ctx,c,paso}=calle([fila(id,7,-20,8)]);
      ctx.world.crossings=[{x:0,z:0,marked:marcada}];
      Object.assign(ctx.player,{mode:'voet',vehicle:'voet',z});ctx.input.horn=mano;
      for(let i=0;i<130;i++) { paso(); if(c.speed<.15 && c.x<0) { n++; break; } }
    }
    return n;
  }
  const libre=frenan(4.4,false), cebra=frenan(4.4,true);
  assert.ok(libre>0 && libre<cebra && cebra<40);
  assert.ok(frenan(4.4,true,true)>cebra);
  assert.equal(frenan(2,false),40);
});
test('un peatón espera antes de la primera calzada y comprueba la segunda',async()=>{
  const {cruzar}=await import('../src/life/cruces.js');
  const a={x:0,z:4.75,home:{x:0,z:4.75,w:4.75,dx:1,dz:0},phase:1,r:.34};
  const o={x:-6,z:2,dx:1,dz:0,speed:6,r:.88,end:1.13};
  const paso=()=>cruzar(a,[o],.05);
  paso(); assert.equal(a.z,4.75);
  Object.assign(o,{x:6,z:-2,dx:-1});
  for(let i=0;i<80;i++) paso();
  assert.ok(Math.abs(a.z)<.1);
  o.x=-50;
  for(let i=0;i<80 && a.z> -4.75;i++) paso();
  assert.equal(a.z,-4.75);
});
test('un peatón bordea el carro estacionado sin quedarse en la calzada',async()=>{
  const {cruzar}=await import('../src/life/cruces.js');
  const a={x:0,z:4,home:{x:0,z:4,w:4,dx:1,dz:0},phase:5,r:.34};
  const p={mode:'voertuig',x:0,z:0};
  for(let i=0;i<600 && a.z> -4;i++) {
    cruzar(a,[],.05,p);
    assert.ok(Math.hypot(a.x,a.z)>=2.2);
  }
  assert.equal(a.z,-4);
});
test('las únicas cebras del conjunto tienen vía y orientación',async()=>{
  const {default:datos}=await import('../data/san-andres/cruces.json',{with:{type:'json'}});
  const {orientar}=await import('../src/life/cruces.js');
  const {pairs}=await import('../src/world.js');
  const {readFileSync}=await import('node:fs');
  const osm=JSON.parse(readFileSync(new URL('../data/san-andres/osm.json',import.meta.url)));
  const vias=osm.wegen.map(r=>({kind:r.k,width:r.w,line:pairs(r.p)}));
  assert.equal(datos.puntos?.length,40);
  assert.deepEqual(orientar(vias,datos.puntos).filter(p=>p.marked).map(p=>p.id),
    [9438099430,9438099432,9438099435,9438099456]);
});
test('el tráfico local no espera anfitrión, ni envía o acepta vehículos',()=>{
  const road={kind:'trunk',width:8,line:[[-300,0],[-150,0],[150,0],[300,0]]};
  const ctx=makeContext({height:()=>0,roads:[road],busRoad:r=>r===road});
  ctx.localTraffic=true; ctx.trafficProfile={profesional:1};
  ctx.net.host=false; ctx.net.send=()=>assert.fail('mensaje de tráfico local');
  ctx.peers.set('vecino',{x:50,z:80});
  const f=traffic(ctx,()=>.55,()=>false,1);
  f.update(.05,[]);
  assert.ok(f.cars.length && f.line);
  const c=f.cars[0]; assert.equal(c.driver.name,'profesional');
  assert.deepEqual(f.snapshot(),[]);
  f.apply([]); assert.equal(f.cars[0],c);
  ctx.drive={space:{wall:()=>false},start:()=>true};
  Object.assign(ctx.player,{mode:'voet',vehicle:'voet',x:c.x,z:c.z+2});
  c.type=7; c.kind='auto'; c.speed=0;
  f.take(c); assert.ok(!f.cars.includes(c));
});
test('al lado izquierdo de un carro parado no intenta atravesarlo para salir',()=>{
  const via={kind:'trunk',width:9,oneway:1,line:[[-100,0],[-50,0],[0,0],[50,0]]};
  const ctx=makeContext({height:()=>0,roads:[via]});
  Object.assign(ctx.player,{x:0,z:0});ctx.net.host=false;
  const f=traffic(ctx,()=>0,()=>true,715);
  f.apply([fila(3,1,-1.34,0,-.76)]);ctx.net.host=true;
  for(let i=0;i<200;i++) {
    f.update(.05,[]);
    const c=f.cars[0]; assert.ok(Math.hypot(c.x,c.z)>1.5);
  }
  assert.ok(f.cars[0].x>5);
});
test('la moto avisa por la derecha sin repetir el pito en la misma zona',()=>{
  const {ctx,paso}=calle([fila(10,1,-11,8),fila(20,6,0,4)]);
  const avisos=[]; ctx.bus.on('traffic:horn',e=>avisos.push(e));
  paso(110);
  assert.equal(avisos.length,1);
  assert.equal(avisos[0].motivo,'derecha');
  assert.equal(avisos[0].kind,'motor');
});
test('un aviso sin coordenadas de otra fuente no interrumpe la simulación',async()=>{
  const {engine}=await import('../src/drive/audio.js');
  const {ctx}=calle([]);ctx.test=true;
  engine(ctx);ctx.bus.emit('traffic:horn');
});
test('el relevo durante el adelantamiento usa la última posición del carrito, no la interpolada',()=>{
  const a=calle([fila(20,6,0,4),fila(10,7,-11,8)]);
  const b=calle([]);
  b.ctx.net.host=false; b.paso(); b.f.apply(a.f.snapshot()); b.paso();
  a.paso(18);
  const coche=a.f.cars[1]; assert.ok(coche.pass?.movil);
  b.f.apply(a.f.snapshot()); b.ctx.net.host=true; b.paso();
  const otro=b.f.cars[1];
  assert.equal(otro.pass?.movil,true);
  assert.equal(otro.pass.obstacle,b.f.cars[0]);
  assert.deepEqual(otro.driver,coche.driver);
  b.paso(160); assert.ok(otro.x>b.f.cars[0].x+4);
});
for(const ancho of [8,9]) test(`la moto solo pasa por el borde si cabe: ${ancho} m`,()=>{
  const {f,ctx,paso}=calle([fila(10,1,-16,7,ancho/4),fila(20,7,-5,0,ancho/4)],715,ancho);
  const [moto,carro]=f.cars;
  Object.assign(ctx.player,{mode:'voet',vehicle:'voet',x:0,z:ancho/2+.4});
  carro.encuentro={umbral:1,tiempo:0,cede:true};
  let pasa=false;
  for(let i=0;i<90;i++) {
    paso();
    if(Math.abs(moto.x-carro.x)<1) {
      assert.equal(carro.speed,0);
      assert.ok(moto.z-carro.z>moto.r+carro.r);
      pasa=true;
    }
  }
  if(ancho===9) assert.ok(pasa && moto.x>carro.x);
  else assert.ok(!pasa && moto.x<carro.x);
});
test('la doble fila es breve y queda fuera de la intersección',()=>{
  const {c,paso}=calle([fila(10,7,-75,8)]);
  c.km=2000;
  paso(30);assert.ok(c.speed===0 && c.dwell>0 && c.edge.length-c.s>20);
  paso(95);assert.ok(c.speed>2 && !c.dwell);
});
test('un conductor dispuesto a ceder responde al pito y vuelve a acelerar',()=>{
  const {ctx,c,paso}=calle([fila(10,7,-10,7)]);
  ctx.player.z=10; ctx.input.horn=true; paso(20);
  assert.ok(c.cortesia>0 && c.speed<=2);
  paso(60);assert.ok(c.speed>4 && c.cortesia<=0);
});
test('no camina por el eje a la misma velocidad que el carro que intenta ceder',async()=>{
  const {cruzar}=await import('../src/life/cruces.js');
  const a={x:0,z:0,home:{x:0,z:5.25,w:5.25,dx:1,dz:0},phase:5,r:.34,
    travesia:{avance:5.25,meta:5.25,espera:9,quieto:1.5}};
  const c={x:-5,z:0,dx:1,dz:0,r:.88,end:1.13,speed:1.65};
  for(let i=0;i<500 && a.travesia;i++) {
    cruzar(a,[c],.05);
    c.speed=Math.max(0,(a.x-c.x-4.9)*16.5);
    c.x+=.05*c.speed;
    assert.ok(Math.abs(a.x)<4);
  }
  assert.equal(a.z,-5.25);
});