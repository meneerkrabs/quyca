import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, restore } from '../src/game/state.js';
import { profiles } from '../src/drive/physics.js';
import { fichas, consumo, GAL, venta } from '../src/combustible/tanque.js';

test('tanques independientes, migración y límites', () => {
  const vieja = fresh();
  delete vieja.tanques;
  const s = restore(vieja);
  for (const v of Object.keys(profiles).filter(v => v !== 'voet')) {
    assert.equal(s.tanques[v], fichas[v].litros);
    const base = consumo(v, 100, 10, 0, 'asphalt', 10);
    assert.ok(base > consumo(v, 0, 0, 0, 'asphalt', 10));
    for (const args of [[20,0,'asphalt'], [10,.08,'asphalt'], [10,0,'sand']])
      assert.ok(consumo(v, 100,...args,10) > base);
  }
  s.tanques.auto = 0;
  assert.equal(restore(s).tanques.auto, 0);
  for (const x of [-1, Infinity, 999, null, '2']) {
    s.tanques.auto = x;
    assert.throws(() => restore(s));
  }
});

test('saldo justo, reintento y fallo de disco', () => {
  const s = fresh();
  s.cash = 18101;
  s.tanques.taxi = 0;
  const cobrar = guardar => venta(s,'taxi',18101,50000,'a',guardar);
  assert.equal(cobrar(() => { throw Error(); }), false);
  assert.equal(s.tanques.taxi,0);
  assert.equal(s.cash,18101);
  assert.equal(cobrar(() => true),18101);
  assert.equal(s.tanques.taxi,GAL);
  assert.equal(s.cash,0);
  s.cash = 90000;
  assert.equal(cobrar(() => true),false);
});
import { ubicar, medir } from '../src/combustible/ubicacion.js';
test('parada fuera de vía y sin invadir zonas', () => {
  const mundo = { roads:[{kind:'primary',width:8,line:[[-50,0],[50,0]]}],
    buildings:[], areas:[], ground:()=>0, onLand:(x,z) => z > -2 };
  const p = ubicar({x:0,z:8},mundo);
  assert.ok(p.z > 5 && p.grande);
  mundo.areas.push({kind:'landuse=military',ring:[[-80,-1],[80,-1],[80,40],[-80,40]]});
  assert.equal(ubicar({x:0,z:8},mundo),null);
});
import { precio } from '../src/combustible/precios.js';
test('precio por ciudad sin extender subsidios de frontera', () => {
  assert.equal(precio('Pasto',510000,1367000).corriente,14219);
  assert.ok(precio('Otro',510000,1367000).corriente>17000);
  assert.equal(precio('San Andrés',0,0).estimado,true);
  assert.equal(precio('Bogotá Distrito Capital - Municipio',0,0).acpm,11944);
});
import { motor } from '../src/combustible/motor.js';
test('el pasajero no consume; vacío conserva freno y dirección', () => {
  const s=fresh(), p={vehicle:'taxi',mode:'voertuig',speed:10,x:1,z:0};
  const m=motor(p,()=>s), entrada={throttle:1,steer:.5};
  for (const fuente of ['guest','loan','theft','taxi']) m.avanzar(fuente,0,0,0,'asphalt',1);
  assert.equal(s.tanques.taxi,fichas.taxi.litros);
  m.avanzar(null,0,0,0,'asphalt',1);
  assert.ok(s.tanques.taxi<fichas.taxi.litros);
  s.tanques.taxi=0;
  assert.equal(m.mando(null,entrada).throttle,0);
  assert.equal(m.mando(null,{brake:1}).brake,1);
  assert.equal(m.mando(null,entrada).steer,.5);
});
test('sin datos de rasante no se corrompe el tanque', () => {
  const s=fresh(), p={vehicle:'auto',mode:'voertuig',x:0,z:0,speed:0};
  motor(p,()=>s).avanzar(null,0,0,NaN,'asphalt',.01);
  assert.ok(Number.isFinite(s.tanques.auto));
});
import { efectuar } from '../src/lugares/compra.js';
test('el tinto no repone el combustible consumido desde el último guardado',()=>{
  const s=fresh(), bruto=JSON.stringify(s);
  s.tanques.auto=2;
  assert.ok(efectuar(s,{},'prueba',{getItem:()=>bruto},'Tinto',{vigente:()=>true,guardar:()=>true}));
  assert.equal(s.tanques.auto,2);
  assert.equal(s.cash,83500);
});
import { buscarEstaciones } from '../src/combustible/red.js';
test('ambas consultas encuentran surtidores sin cargar lugares',()=>{
  for (const q of ['gasolina','Gasolinera']) {
    const lista=buscarEstaciones(q,{x:784767,z:1023117});
    assert.equal(lista[0].municipio,'Girardot');
    assert.equal(new Set(lista.map(l=>l.id)).size,lista.length);
  }
});
test('auxilio sin saldo no se acumula y una compra nunca rebasa la capacidad',()=>{
  const s=fresh(); s.tanques.pickup=0; s.cash=0;
  assert.equal(venta(s,'pickup',11944,0,'gratis',()=>true,true),0);
  assert.equal(venta(s,'pickup',11944,0,'otro',()=>true,true),false);
  assert.equal(s.tanques.pickup,.25);
  s.cash=500000;
  assert.ok(venta(s,'pickup',11944,s.cash,'lleno',()=>true)>0);
  assert.ok(s.tanques.pickup<=75 && 75-s.tanques.pickup<GAL/11944);
});
import { plataforma } from '../src/continente/vias.js';
test('Cali y Medellín: una vía de servicio sin puente puede tener el DEM decenas de metros por debajo', () => {
  for (const [y,dem] of [[998.057,970.491],[1927.373,1859.496]]) {
    const roads=[{kind:'service',width:4,line:[[-20,0],[20,0]],cotas:[y,y]}];
    const ground=plataforma(roads,()=>dem);
    const p=ubicar({x:0,z:8},{roads,buildings:[],areas:[],onLand:()=>true,ground});
    if (p) assert.ok(Math.abs(ground(p.x,p.z)-y)<.35);
  }
});
test('dos extremos al mismo nivel no garantizan un acceso continuo',()=>{
  const roads=[{kind:'service',width:4,line:[[-20,0],[20,0]]}];
  const ground=(_,z)=>Math.abs(z)>2.3 && Math.abs(z)<2.8 ? 4 : 0;
  assert.equal(ubicar({x:0,z:8},{roads,buildings:[],areas:[],onLand:()=>true,ground}),null);
});
import { rescate } from '../src/continente/rescate.js';
test('rescate sin compra ni recorrido al quedar bajo tierra o con dos cuadros negros',()=>{
  const player={x:3,z:0,y:2,speed:4,vehicle:'golfkar'};
  const world={listo:()=>true,onLand:()=>true,areas:[],space:{ground:()=>10,
    nearest(p,inicio,aceptar) {
      const via={x:0,z:0,yaw:0};
      assert.ok(!aceptar(via,{bridge:true}));
      return aceptar(via,{kind:'primary'}) && via;
    }}};
  const gl={drawingBufferWidth:640,drawingBufferHeight:320,readPixels(){}};
  const r=rescate({player,world,drive:{resetInput(){}},camera:{position:{x:0,y:12,z:0}},
    tanqueo:{cerca:()=>({x:3,z:0})},renderer:{getContext:()=>gl}});
  assert.ok(r.antes());
  assert.deepEqual([player.x,player.y,player.speed],[0,10.13,0]);
  player.x=3;
  r.despues(500);
  assert.ok(!r.antes());
  r.despues(1000);
  assert.ok(r.antes());
  assert.equal(player.x,0);
});
import { nivelFirme } from '../src/continente/vias.js';
test('La rasante descuenta el realce del vehículo también al salir de la vía',()=>{
  assert.equal(nivelFirme(10.13,true),10);
  assert.equal(nivelFirme(10.015,true),10.015-.13);
  assert.equal(nivelFirme(10,false),10);
  assert.equal(nivelFirme(undefined,true),undefined);
});
test('Pereira: medir transmite al selector el nivel calculado en el paso anterior',()=>{
  const ground=(x,z,nivel)=>x>.3 && x<.5 && nivel>10.1 ? 10.011 : 10;
  ground.nivel=(x,z,y)=>y+.13;
  const perfil=medir({via:[0,0],x:1,z:0},ground);
  assert.ok(perfil.pendiente>.04);
});
