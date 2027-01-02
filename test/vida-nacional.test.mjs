import test from 'node:test';
import assert from 'node:assert/strict';
import { turno, vigente } from '../src/continente/vida/turnos.js';
import { redLocal, altura, permitido } from '../src/continente/vida/red.js';

const via = (id, line, sentido = 0, extra = {}) => ({ id, line, sentido, width: 6, kind: 'residential', ...extra });
const bloque = (...roads) => ({ datos: { roads } });
const a = via(1, [[0,0],[100,0]]), b = via(2, [[200,0],[100,0]], -1);
test('dos bloques comparten un tramo sin duplicarlo ni perderlo al descargar', () => {
  const bloques = new Map([[1,bloque(a)]]), red = redLocal();
  red.actualizar(bloques, 1);
  assert.equal(red.vias.size, 2);
  const [e] = red.vias;
  bloques.set(2,bloque(structuredClone(a),b));
  red.actualizar(bloques);
  assert.equal(red.vias.size,3);
  assert.equal(e.b.out.find(o => o.b.x === 200).b.out.length,0);
  bloques.delete(1);
  red.actualizar(bloques);
  assert.ok(red.vias.has(e));
  bloques.clear();
  red.actualizar(bloques);
  assert.equal(red.vias.size + e.b.out.length + red.nodos.size,0);
});
test('un arco sigue siendo el mismo al cambiar de bloque en un paso', () => {
  const bloques = new Map([[1,bloque(a,b)]]), red = redLocal();
  red.actualizar(bloques);
  const [ida,vuelta] = red.vias;
  bloques.delete(1);
  bloques.set(2,bloque(structuredClone(a)));
  red.actualizar(bloques);
  assert.equal(red.vias.size,2);
  assert.ok(red.vias.has(ida) && red.vias.has(vuelta));
  assert.equal(red.nodos.size,2);
  bloques.clear();
  red.actualizar(bloques);
  assert.equal(red.vias.size + red.nodos.size,0);
});
test('una reserva sigue vigente durante un relevo repartido en varios pasos', () => {
  const filler = Array.from({ length: 255 }, (_, i) =>
    via(i + 10, [[0,i+1],[100,i+1]], 1));
  const bloques = new Map([[1,bloque({...a,owner:"0_0"},...filler)]]), red = redLocal();
  while (!red.actualizar(bloques)) { /* completar el bloque inicial */ }
  const edge = [...red.vias].find(e => e.road.id === a.id);
  const o = { id: 1, edge, revision: 0, wait: 0, avance: 0 };
  const reserva = turno({ id: 2 },o,1,0);
  assert.ok(vigente(reserva,0,red.vias));
  bloques.delete(1);
  bloques.set(2,bloque({...structuredClone(a),owner:"1_0"}));
  let completo = false;
  for (let paso=1; paso<=4 && !completo; paso++) {
    completo = red.actualizar(bloques);
    assert.ok(vigente(reserva,paso,red.vias), 'el relevo no cancela una reserva vigente');
  }
  assert.ok(completo);
  assert.equal(red.vias.size,2);
  assert.equal(red.nodos.size,2);
  assert.ok(!vigente(reserva,10,red.vias),'la caducidad sigue operativa');
  bloques.clear();
  red.actualizar(bloques);
  assert.ok(!vigente(reserva,1,red.vias),'sin ninguna copia no queda reserva');
});

test('retirar el bloque adoptivo antes de indexarlo elimina el tramo', () => {
  const filler = Array.from({length:255},(_,i)=>via(i+10,[[0,i+1],[100,i+1]],1));
  const bloques=new Map([[1,bloque({...a,owner:"0_0"},...filler)]]), red=redLocal();
  while (!red.actualizar(bloques)) { /* completar el bloque inicial */ }
  bloques.delete(1);
  bloques.set(2,bloque(structuredClone(a)));
  assert.equal(red.actualizar(bloques),false);
  assert.equal(red.vias.size,2);
  bloques.clear();
  red.actualizar(bloques);
  assert.equal(red.vias.size+red.nodos.size,0);
});
test('una copia con nuevo sentido reemplaza los arcos anteriores', () => {
  const bloques = new Map([[1,bloque(a)]]), red = redLocal();
  red.actualizar(bloques);
  const [ida] = red.vias;
  bloques.delete(1);
  bloques.set(2,bloque({...structuredClone(a),sentido:-1}));
  red.actualizar(bloques);
  assert.equal(red.vias.size,1);
  assert.ok(!red.vias.has(ida));
  const [vuelta] = red.vias;
  assert.equal(vuelta.a.x,100);
  assert.equal(red.nodos.size,2);
});
test('puente y túnel sobre un mismo punto no dan acceso a la calle', () => {
  const red = redLocal();
  const paso = h => via(h, [[100,-10],[100,0],[100,10]], 1,
    { bridge:h>0, tunnel:h<0, cotas:[h,h+1,h] });
  red.actualizar(new Map([[1,bloque(a,paso(8),paso(-8))]]));
  const [e,,puente] = red.vias;
  assert.equal(e.b.out.length,1);
  assert.equal(altura(puente,5),8.5);
  assert.equal(puente.b.out[0].road.id,8);
});
test('no nace cerca ni entra en terreno pendiente de cargar', () => {
  const p = {x:0,z:0}, listo = x => x < 120;
  assert.ok(!permitido(p,{x:79,z:0},listo,false));
  // Margen para la normal de la esquina y el primer paso antes de dibujar.
  assert.ok(!permitido(p,{x:80.1,z:0},listo,false));
  assert.ok(permitido(p,{x:90,z:0},listo,false));
  assert.ok(permitido(p,{x:79,z:0},listo,true));
  assert.ok(!permitido(p,{x:121,z:0},listo,true));
});
import { calle, demanda, mezcla } from '../src/continente/vida/calle.js';
function contexto() {
  const eje=via(3,Array.from({length:41},(_,i)=>[i*15-300,0]),1);
  return { world:{blocks:new Map([[1,bloque(eje)]]),listo:x=>x<135,roads:[eje],height:()=>10,buildings:Array(200)},
    quality:'laag',clock:{day:2,hours:12},bus:{on(){},emit(){}},dynamic:new Map(),peers:new Map(),
    player:{x:0,y:10,z:10,mode:'voet'},drive:{space:{wall:()=>false}} };
}
test('la flota respeta el borde cargado, no da media vuelta y libera sus contactos',()=>{
  const ctx=contexto(), vida=calle(ctx);
  vida.iniciar();
  assert.ok(vida.cars.length);
  for(let i=0;i<400;i++) {
    vida.actualizar(.05);
    assert.ok(vida.cars.every(c=>c.x<135 && c.dx>0 && Number.isFinite(c.y)));
  }
  vida.limpiar();
  assert.equal(ctx.dynamic.size,0);
});
test('la salida se prolonga cuando el jugador alcanza al vehículo antes del final',()=>{
  const ctx=contexto();
  ctx.world.listo=()=>true;
  const r=via(7,Array.from({length:81},(_,i)=>[i*20-300,0]),1);
  ctx.world.blocks.set(1,bloque(r)); ctx.world.buildings=[];
  const vida=calle(ctx); vida.iniciar();
  const a=vida.cars[0], fin=a.ruta.at(-1).x;
  for(let i=0;i<1600 && a.x<fin+5;i++) {
    ctx.player.x=a.x-20;
    vida.actualizar(.05);
    assert.ok(a.ruta[0].d<=Math.max(0,a.avance-23),'conserva la maniobra de retroceso');
  }
  assert.ok(vida.cars.includes(a) && a.x>fin);
});
test('se contabiliza una baja lejana tras más de 18 segundos incluso al terminar la ruta',()=>{
  const ctx=contexto(),vida=calle(ctx);
  vida.iniciar();
  const a=vida.cars[0],fin=a.ruta.at(-1);
  Object.assign(a,{x:fin.x,z:fin.z,avance:fin.d,wait:19});
  vida.actualizar(.05);
  assert.ok(!vida.cars.includes(a));
  assert.equal(vida.datos().retiros,1);
});
test('la madrugada rural no tiene demanda de hora pico y la mezcla es regional',()=>{
  const ctx=contexto();
  const dia=demanda(ctx);
  ctx.clock.hours=2; ctx.world.buildings=[];
  assert.ok(demanda(ctx).autos<dia.autos && demanda(ctx).gente<dia.gente);
  const clases=new Set();
  for(const lat of [4.637,10.42,6.25]) for(const kind of ['primary','residential','track'])
    for(let i=0;i<100;i++) clases.add(mezcla({kind,width:8},{x:6.33*110585.9,z:(13.5-lat)*111195.1},i/100,12));
  for(const k of ['auto','motor','taxi','bus','camion','bici','motocarro','chiva','willys']) assert.ok(clases.has(k),k);
});
import { afluencia } from '../src/continente/vida/anden.js';
test('el colegio y el templo tienen horarios distintos',()=>{
  const reloj={day:0,hours:8};
  assert.ok(afluencia('templo',reloj)>afluencia('colegio',reloj));
  reloj.day=1; reloj.hours=7;
  assert.ok(afluencia('colegio',reloj)>afluencia('templo',reloj));
});
test('hay peatones en el borde, caminan sin saltos y no se reponen junto al jugador',()=>{
  const ctx=contexto(), vida=calle(ctx);
  vida.iniciar();
  assert.ok(vida.peatones.some(a=>Math.abs(a.z)>3));
  const antes=new Map(vida.peatones.map(a=>[a.id,{x:a.x,z:a.z}]));
  for(let i=0;i<150;i++) {
    vida.actualizar(.05);
    for (const a of vida.peatones) {
      const o=antes.get(a.id);
      if(o) assert.ok(Math.hypot(o.x-a.x,o.z-a.z)<.18);
      else assert.ok(Math.hypot(a.x,a.z-10)>=80);
      antes.set(a.id,{x:a.x,z:a.z});
    }
  }
  vida.limpiar();
  assert.equal(ctx.dynamic.size,0);
});
import { mundo } from '../src/continente/mundo.js';
test('contactos del continente solo a nivel del jugador',()=>{
  const p={x:0,z:0,y:0,mode:'voet',vehicle:'voet',yaw:0,speed:0}, world=mundo(p);
  const o={x:.75,z:0,y:0,kind:'mens',r:.32};
  world.dynamic=new Map([['vida:p1',o]]);
  world.blocks.set(0,{key:0,x:0,z:0,datos:{roads:[],trees:[],buildings:[]}});
  world.onLand=()=>true;
  world.actualizar(p);
  assert.equal(world.space.move(p,.4,0)?.kind,'mens');
  o.y=8;p.x=0;
  assert.ok(!world.space.move(p,.4,0));
});
test('antes de abrir, el tramo largo de llegada tiene gente y tráfico delante',()=>{
  const ctx=contexto();
  Object.assign(ctx.player,{x:0,z:0,yaw:-Math.PI/2});
  const r=via(6,[[-200,0],[100,0],[130,0]],1);
  ctx.world.blocks.set(1,bloque(r,...Array.from({length:40},(_,i)=>via(i+40,[[-100,40+i],[100,40+i]]))));
  const vida=calle(ctx); vida.iniciar();
  const delante=a=>a.x>10 && a.x<38 && Math.abs(a.z)<5;
  assert.ok(vida.peatones.some(delante));
  assert.ok(vida.cars.some(delante));
});
test('quien pasa por arriba no frena por un jugador en la calzada inferior',()=>{
  const ctx=contexto();
  const r=via(1,[[-150,0],[80,0],[130,0]],1,{bridge:true,cotas:[18,18,18]});
  ctx.world.blocks.set(1,bloque(r));
  Object.assign(ctx.player,{x:0,z:0,vehicle:'auto',mode:'voertuig',speed:0,yaw:0});
  const vida=calle(ctx);vida.iniciar();
  const a=vida.cars.find(c=>c.x< -10);
  assert.ok(a);
  for(let i=0;i<640 && a.x<5;i++) vida.actualizar(.05);
  assert.ok(a.x>4,`Detenido en ${a.x}`);
});
test('la admisión no sigue llenando la misma fila quieta',()=>{
  const ctx=contexto();
  const r=via(1,[[-250,0],[-100,0],[10,0],[110,0]],1);
  ctx.world.blocks.set(1,bloque(r));
  Object.assign(ctx.player,{x:0,z:0,vehicle:'auto',mode:'voertuig',speed:0,yaw:0});
  const vida=calle(ctx); vida.iniciar();
  for(let i=0;i<1800;i++) vida.actualizar(.05);
  assert.ok(vida.cars.filter(a=>a.x<0 && a.wait>5).length<=4);
});
import { anden } from '../src/continente/vida/anden.js';
test('una visita cruza el umbral abierto y vuelve por la puerta sin desaparecer',()=>{
  const ctx=contexto(), lista=[];
  const frente={x:5,z:5,yaw:Math.PI};
  ctx.lugares={calle:()=>[{id:'tienda',formato:'comercio',frente}]};
  ctx.player.x=-20;
  ctx.drive.space.wall=(_,z)=>z>=6.2;
  const paso=anden(ctx,lista,()=>.5);
  const e={a:{x:0,z:0},length:10,dx:1,dz:0,road:{width:6}};
  paso(.05,[e],1,true,[]);
  const [a]=lista;
  let dentro=false,volvio=false;
  for(let i=0;i<500;i++) {
    const z=a.z;
    paso(.05,[e],1,false,[]);
    assert.ok(Math.abs(a.z-z)<.09);
    assert.equal(lista[0],a);
    if(a.z>6.5) dentro=true;
    if(dentro && a.z<5.2) volvio=true;
  }
  assert.ok(volvio);
});
import { automatic } from '../src/drive/automatic.js';
test('el automático descarta antes de arrancar un enlace continental que atraviesa un muro',()=>{
  const ctx=contexto(); ctx.input={};ctx.t=(_,es)=>es;ctx.weather={wet:0};
  Object.assign(ctx.player,{mode:'voertuig',vehicle:'auto',yaw:-Math.PI/2,speed:0,z:0});
  Object.assign(ctx.drive.space,{wall:x=>x>31 && x<35,at:()=>true,shore:()=>0,free:()=>true,dry:()=>true});
  const auto=automatic(ctx,()=>null);
  assert.equal(auto.start({x:90,z:0}),false);
  assert.equal(auto.active,false);
});
test('el automático no conserva las calles de la ciudad anterior',()=>{
  const ctx=contexto();
  ctx.input={};ctx.t=(_,es)=>es;ctx.weather={wet:0};
  Object.assign(ctx.player,{mode:'voertuig',vehicle:'auto',yaw:0,speed:0,z:0});
  Object.assign(ctx.drive.space,{at:()=>true,shore:()=>0,free:()=>true,dry:()=>true});
  const auto=automatic(ctx,()=>null);
  assert.ok(auto.start({x:90,z:0}));
  auto.stop();
  ctx.player.x=10000;
  ctx.world.listo=x=>x>=10000 && x<=10100; // La segunda ciudad ya está cargada.
  ctx.world.roads=[via(2,[[10000,0],[10100,0]])];
  assert.ok(auto.start({x:10090,z:0}));
});
test('la admisión mira más allá del primer arco de una vía sin salida legal',()=>{
  const ctx=contexto();
  const r=via(1,[[-120,0],[-50,0],[-20,0],[10,0]],1);
  ctx.world.blocks.set(1,bloque(r));
  const vida=calle(ctx); vida.iniciar();
  assert.equal(vida.cars.length,0);
});
test('la dirección visual amortigua una media vuelta sin alterar la simulación',async()=>{
  const {orientar}=await import('../src/continente/vida/vista.js');
  const a={dx:0,dz:1};
  const rumbo=orientar();
  assert.equal(rumbo(a,.01),0);
  a.dz=-1;
  assert.ok(Math.abs(rumbo(a,.01))<.4);
  assert.equal(a.dz,-1);
});
test('en arcos cortos de una sola calzada se rodea al jugador estacionado',()=>{
  const ctx=contexto();
  const r=via(10,Array.from({length:45},(_,i)=>[i*8-220,0]),0,{width:8});
  ctx.world.blocks.set(1,bloque(r));
  Object.assign(ctx.player,{x:0,z:2,vehicle:'auto',mode:'voertuig',speed:0,yaw:Math.PI/2});
  const vida=calle(ctx); vida.iniciar();
  const a=vida.cars.find(c=>c.x< -20 && c.dx>0);
  assert.ok(a,'hay un vehículo entrante');
  for(let i=0;i<1400 && a.x<8;i++) {
    vida.actualizar(.05);
    assert.ok(Math.abs(a.z)<=4);
    if(Math.abs(a.x)<2) assert.ok(Math.abs(a.z-2)>a.r+.8);
  }
  assert.ok(a.x>7,`detenido en ${a.x}, ${a.causa}`);
});
test('no se alimenta un circuito sin salida que vuelve al mismo cruce',()=>{
  const ctx=contexto();
  ctx.world.blocks.set(1,bloque(via(7,[[0,0],[25,0],[25,20],[0,20],[0,0]],1)));
  const vida=calle(ctx); vida.iniciar();
  assert.ok(vida.cars.length<=1);
});
test('un giro cerrado de varios arcos no inmoviliza la primera moto',()=>{
  const ctx=contexto();
  Object.assign(ctx.player,{x:0,z:12,yaw:Math.PI/2});
  const r=via(21,[[-100,0],[-10,0],[0,0],[-1,3],[-2,8],[-10,160]],1,{width:3});
  ctx.world.blocks.set(1,bloque(r));
  const vida=calle(ctx); vida.iniciar();
  const a=vida.cars.filter(c=>c.x< -5).sort((a,b)=>b.x-a.x)[0];
  assert.ok(a);
  ctx.player.z=-30;
  for(let i=0;i<800 && a.z<15;i++) vida.actualizar(.05);
  assert.ok(a.z>=15,`${a.x}, ${a.z}: ${a.causa}`);
});
test('nadie empieza una conversación en la calzada de una transversal',()=>{
  const ctx=contexto();
  ctx.drive.space.at=()=>({kind:'primary'});
  const vida=calle(ctx); vida.iniciar();
  assert.equal(vida.peatones.length,0);
});
test('a mediodía una zona urbana tiene más peatones incluso en celular',()=>{
  assert.ok(demanda(contexto()).gente>17);
});
test('el automático no frena ante un vecino paralelo con separación real',()=>{
  const ctx=contexto();ctx.input={};ctx.t=(_,es)=>es;ctx.weather={wet:0};
  Object.assign(ctx.player,{mode:'voertuig',vehicle:'auto',yaw:-Math.PI/2,speed:0,z:0});
  Object.assign(ctx.drive.space,{at:()=>true,shore:()=>0,free:()=>true,dry:()=>true});
  const auto=automatic(ctx,()=>null);
  ctx.dynamic.set(2,{x:1,z:1.95,dx:1,dz:0,r:.88,end:1.13,kind:'auto',edge:{},speed:0});
  assert.ok(auto.start({x:90,z:0}));
  assert.ok(auto.controls().throttle>0);
});
test('una fila a más de 80 metros dentro del encuadre no se borra',async()=>{
  const {aLaVista}=await import('../src/continente/vida/calle.js');
  const camara={position:{x:0,y:3,z:0},quaternion:{x:0,y:0,z:0,w:1},fov:60,aspect:1.78};
  assert.ok(aLaVista(camara,{x:10,y:0,z:-100}));
  assert.ok(!aLaVista(camara,{x:0,y:0,z:100}));
});

test('el automático no acepta una meta en el extremo de un callejón sin espacio lateral',()=>{
  const ctx=contexto(); ctx.input={};ctx.t=(_,es)=>es;
  Object.assign(ctx.player,{mode:'voertuig',vehicle:'auto',yaw:-Math.PI/2,speed:0,z:0});
  Object.assign(ctx.drive.space,{shore:()=>0,dry:()=>true});
  ctx.world.roads=[via(4,[[0,0],[80,0]],1,{width:3})];
  const auto=automatic(ctx,()=>null);
  assert.ok(!auto.start({x:80,z:0}));
  assert.ok(auto.start({x:40,z:0}));
  assert.ok(auto.necesita({x:100,y:10,z:0,r:1,end:1}));
  auto.stop();
  assert.ok(!auto.necesita({x:100,y:10,z:0,r:1,end:1}));
});
test('sin ruta se arrima al borde sin saltar ni anunciar una llegada',()=>{
  const ctx=contexto(),avisos=[];
  ctx.input={}; ctx.t=(_,es)=>es; ctx.bus.emit=(_,o)=>avisos.push(o.text);
  Object.assign(ctx.player,{mode:'voertuig',vehicle:'auto',yaw:-Math.PI/2,speed:0,z:0});
  Object.assign(ctx.drive.space,{at:()=>ctx.world.roads[0],dry:()=>true,contact:()=>null});
  const auto=automatic(ctx,()=>null),p=ctx.player;
  assert.equal(auto.start({x:60,z:70}),false);
  for(let i=0;i<1200 && auto.active;i++) {
    const {dx,dz}=auto.seguir();
    assert.ok(Math.hypot(dx,dz)<.03);
    p.x+=dx; p.z+=dz;
    assert.ok(Math.abs(p.z)<=2);
  }
  assert.ok(p.z>1.8 && !auto.active);
  assert.match(avisos.at(-1),/Sin ruta/);
  assert.ok(!avisos.includes('Llegaste'));
  const antes=p.x;
  assert.ok(!auto.start({x:60,z:70}) && !auto.active && p.x===antes);
});
