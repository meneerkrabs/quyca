import test from 'node:test';
import assert from 'node:assert/strict';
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
import { calle, demanda } from '../src/continente/vida/calle.js';
function contexto() {
  const eje=via(3,Array.from({length:41},(_,i)=>[i*15-300,0]),1);
  return { world:{blocks:new Map([[1,bloque(eje)]]),listo:x=>x<135,roads:[eje],height:()=>10,buildings:Array(200)},
    quality:'laag',clock:{day:2,hours:12},bus:{on(){},emit(){}},dynamic:new Map(),peers:new Map(),
    player:{x:0,y:10,z:10,mode:'voet'},drive:{space:{wall:()=>false}} };
}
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
test('antes de abrir, el tramo largo de llegada tiene gente delante',()=>{
  const ctx=contexto();
  Object.assign(ctx.player,{x:0,z:0,yaw:-Math.PI/2});
  const r=via(6,[[-200,0],[100,0],[130,0]],1);
  ctx.world.blocks.set(1,bloque(r,...Array.from({length:40},(_,i)=>via(i+40,[[-100,40+i],[100,40+i]]))));
  const vida=calle(ctx); vida.iniciar();
  const delante=a=>a.x>10 && a.x<38 && Math.abs(a.z)<5;
  assert.ok(vida.peatones.some(delante));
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
test('se reparte por ambos lados, en profundidad y en ambos sentidos',()=>{
  const ctx=contexto();
  Object.assign(ctx.player,{z:0,yaw:-Math.PI/2});
  const vida=calle(ctx); vida.iniciar();
  const cerca=vida.peatones.filter(a=>a.x>0 && a.x<60);
  assert.ok(cerca.length>=15);
  for(const signo of [-1,1]) {
    assert.ok(cerca.some(a=>a.x<10 && a.z*signo>0));
    assert.ok(cerca.some(a=>a.dx*signo>0));
  }
  assert.ok(new Set(cerca.map(a=>Math.round(10*Math.abs(a.z)))).size>=5);
});
test('un cruce no atraviesa a otro peatón ni un árbol',()=>{
  const ctx=contexto(), lista=[];
  const e={a:{x:0,z:0},length:40,dx:1,dz:0,road:{width:6}};
  const paso=anden(ctx,lista,()=>.5);
  paso(.05,[e],1,true,[]);
  const [a]=lista;
  a.accion='cruzar'; a.decidir=20;
  a.home={x:a.x,z:a.z,w:a.w,dx:1,dz:0};
  ctx.drive.space.stem=(x,z)=>Math.abs(z)<.6;
  for(let i=0;i<80;i++) {
    paso(.05,[e],1,false,[]);
    assert.ok(Math.abs(a.z)>=.6);
  }
});
test('si el carro cierra el extremo del andén se busca una salida lateral',()=>{
  const ctx=contexto(), lista=[];
  const e={a:{x:0,z:0},length:20,dx:1,dz:0,road:{width:6}};
  const paso=anden(ctx,lista,()=>.5);
  paso(.05,[e],1,true,[]);
  const [a]=lista;
  a.x=a.s=.46;
  Object.assign(ctx.player,{x:1.9,z:a.z,yaw:0,mode:'voertuig',vehicle:'auto'});
  const z=a.z;
  for(let i=0;i<600;i++) paso(.05,[e],1,false,[]);
  assert.ok(Math.abs(a.z-z)>.6 || a.x>2);
});
test('si se cierra el andén por ambos lados, cruza hasta otra salida transitable',()=>{
  const ctx=contexto(), lista=[];
  const e={a:{x:0,z:0},length:20,dx:1,dz:0,road:{width:6}};
  const paso=anden(ctx,lista,()=>.5);
  paso(.05,[e],1,true,[]);
  const [a]=lista;
  ctx.drive.space.at=(_,z)=>Math.abs(z)<=3?e.road:null;
  ctx.drive.space.wall=(x,z)=>z>4 || z>3 && Math.abs(x-10)>.2;
  for(let i=0;i<600;i++) {
    paso(.05,[e],1,false,[]);
    if(Math.abs(a.z)<=3) assert.equal(a.accion,'cruzar');
    assert.ok(!ctx.drive.space.wall(a.x,a.z));
  }
  assert.ok(a.z < -3);
});
test('la salida comprueba también el primer paso corto tras una pausa',()=>{
  const ctx=contexto(), lista=[];
  const e={a:{x:0,z:0},length:20,dx:1,dz:0,road:{width:6}};
  const paso=anden(ctx,lista,()=>.5);
  paso(.05,[e],1,true,[]);
  const [a]=lista, {x,z}=a;
  ctx.drive.space.at=(u,v)=>Math.abs(v-z)<.04 && Math.abs(u-x)>.02 && Math.abs(u-x)<.11?e.road:null;
  for(let i=0;i<600;i++) paso(.05,[e],1,false,[]);
  assert.ok(Math.hypot(a.x-x,a.z-z)>.5);
});
test('el andén conserva su rasante aunque otro sendero quede por debajo',()=>{
  const ctx=contexto(), lista=[];
  const e={a:{x:0,z:0},length:20,dx:1,dz:0,road:{width:6},y0:11,y1:12};
  const paso=anden(ctx,lista,()=>.5);
  paso(.05,[e],1,true,[]);
  const [a]=lista;
  assert.ok(Math.abs(a.y-(11+a.s/20))<.001);
});
test('al bajar del carro, el caminante respeta la carrocería estacionada',()=>{
  const ctx=contexto(), lista=[];
  const e={a:{x:0,z:0},length:20,dx:1,dz:0,road:{width:6}};
  const paso=anden(ctx,lista,()=>.5);
  paso(.05,[e],1,true,[]);
  const [a]=lista;
  ctx.drive.parked={x:a.x+2,z:a.z,vehicle:'auto',yaw:0,y:a.y};
  for(let i=0;i<60;i++) {
    paso(.05,[e],1,false,[]);
    assert.ok(a.x<=ctx.drive.parked.x-1.32);
  }
});
import { automatic } from '../src/drive/automatic.js';
test('Medellín: el peatón junto al capó deja pasar al conductor detenido',()=>{
  const ctx=contexto(), lista=[];
  const e={a:{x:0,z:0},length:20,dx:1,dz:0,road:{width:6}};
  const paso=anden(ctx,lista,()=>.5);
  paso(.05,[e],1,true,[]);
  const [a]=lista;
  Object.assign(ctx.player,{x:a.x-1.23,z:a.z+2.32,mode:'voertuig',vehicle:'auto',yaw:0,speed:0});
  Object.assign(a,{pausa:8,accion:'charlar'});
  for(let i=0;i<45;i++) {
    const {x,z}=a;
    paso(.05,[e],1,false,[]);
    assert.ok(Math.hypot(a.x-x,a.z-z)<.12);
  }
  assert.ok(a.x-ctx.player.x>1.55);
});
test('Barranquilla: la conversación al lado del carro no impide iniciar el giro',()=>{
  const ctx=contexto();
  Object.assign(ctx.player,{x:0,z:0,mode:'voertuig',vehicle:'auto',yaw:Math.PI/2,speed:0,steer:.58});
  Object.assign(ctx,{input:{},weather:{wet:0},t:(_,es)=>es});
  ctx.drive.space.dry=()=>true;
  const auto=automatic(ctx,()=>null);
  ctx.dynamic.set('vida:p1658',{kind:'mens',accion:'charlar',x:-1.24,z:-3.16,r:.32});
  assert.ok(auto.start({x:90,z:0}));
  ctx.player.steer=.58*Math.sign(auto.controls().steer);
  assert.ok(auto.controls().throttle>0);
});
import { mobiliario } from '../src/lugares/obstaculos.js';
test('se respeta el soporte oblicuo del letrero y se pasa bajo el alero alto',()=>{
  const m=mobiliario();
  m.agregar('paradero',8,4,Math.PI/4,2,.1,0);
  m.agregar('alero',4,4,0,3,1,2.45);
  assert.ok(m.toca(8.6,3.4,.32));
  assert.ok(!m.toca(8.6,4.6,.32));
  assert.ok(!m.toca(4,4,.32));
});
test('Pasto: recuperar espacio si el capó queda contra una fachada al girar',()=>{
  const ctx=contexto();
  Object.assign(ctx.player,{x:0,z:0,mode:'voertuig',vehicle:'auto',yaw:-.6,speed:0,steer:.58});
  Object.assign(ctx,{input:{},weather:{wet:0},t:(_,es)=>es});
  ctx.drive.space.dry=()=>true;
  ctx.drive.space.wall=(x,z)=>z<-.95;
  const auto=automatic(ctx,()=>null);
  assert.ok(auto.start({x:90,z:0}));
  let retrocede=false;
  for(let i=0;i<200;i++) {
    const orden=auto.controls();
    ctx.player.steer=orden.steer*.58;
    if(orden.brake>0 && !orden.handbrake) retrocede=true;
  }
  assert.ok(retrocede);
});
import { ocupadoAlCargar } from '../src/lugares/obstaculos.js';
test('Salento: no montar una fachada ni un paradero encima de quien ya camina',()=>{
  const gente=[{x:4,z:3.35,r:.32}];
  const l={frente:{x:4,z:4,yaw:0,ancho:5}};
  assert.ok(ocupadoAlCargar(l,gente));
  assert.ok(ocupadoAlCargar({x:4,z:3.5},gente));
  gente[0].x+=4;
  assert.ok(!ocupadoAlCargar(l,gente));
});
