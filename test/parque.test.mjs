import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const archivo = 'data/parques/23592328.json';
test('Parque Central: geometrías medidas y procedencia', () => {
  assert.ok(existsSync(archivo));
  const d = JSON.parse(readFileSync(archivo));
  assert.equal(d.id, 23592328);
  assert.match(d.fuente, /ODbL/);
  for (const tipo of ['agua','isla','senda','puente','cancha','juego','arbol','edificio','reja','entrada','plaza']) {
    assert.ok(d[tipo].length, tipo);
    for (const [id, puntos] of d[tipo]) {
      assert.ok(Number.isInteger(id));
      assert.ok(puntos.flat().every(Number.isFinite));
    }
  }
});
import { parque, superficie } from '../src/continente/parque.js';
const d = JSON.parse(readFileSync(archivo));
const [X,Z] = d.origen;
test('Lago: agua horizontal, isla seca, fondo inferior y colisión en la orilla', () => {
  const a = parque(d);
  assert.ok(a.contacto(X-76,Z+114,.32));
  assert.ok(a.contacto(X-126,Z+150,.32)); // A 27 cm del borde.
  assert.ok(!a.contacto(X-196,Z+213,.32));
  const g = superficie(d.agua[0][1],d.isla.map(e=>e[1]),a.nivel);
  const p = g.attributes.position;
  for(let i=0;i<p.count;i++) assert.ok(Math.abs(p.getY(i)-a.nivel)<.001);
  assert.ok(a.terreno(X-76,Z+114,2557)<a.nivel);
});
test('Troncos medidos y estimados: fuera de agua, canchas y caminos',()=>{
  const a=parque(d);
  assert.ok(d.arbol.some(([id])=>id<0) && d.arbol.some(([id])=>id>0));
  for(const [,[[x,z]]] of d.arbol) {
    assert.equal(a.contacto(X+x,Z+z,.32)?.kind,'tree');
    for(const [,p,w] of [...d.senda,...d.puente]) assert.ok(distancia(x,z,p)>w/2);
    for(const [,p] of [...d.agua,...d.cancha]) assert.ok(!inside(x,z,p));
  }
});
import { distancia } from '../src/continente/parque.js';
import { inside } from '../src/world.js';
import { vistaParque } from '../src/continente/parque-vista.js';
import { Scene } from 'three';
test('Rejas abiertas, huellas y descarga de la escena',()=>{
  const a=parque(d), scene=new Scene();
  const v=vistaParque(a,{scene,origen:{x:X,z:Z},player:{x:X,z:Z}});
  v.actualizar();
  for(const [,[[x,z]]] of d.reja) assert.equal(a.contacto(X+x,Z+z,.32)?.kind,'reja');
  const m=scene.getObjectByName('Equipamiento');
  assert.ok(m);
  scene.traverse(o=>{if(o.geometry) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));});
  v.dispose();
  assert.equal(scene.children.length,0);
});
import { afluencia, recorrido } from '../src/continente/parque-vida.js';
test('Más familias el domingo y recorrido continuo de ida y vuelta',()=>{
  assert.ok(afluencia(0,14)>afluencia(1,7));
  assert.equal(afluencia(2,2),0);
  const ruta=recorrido([[0,0],[3,0],[3,4]]);
  assert.equal(ruta(5).z,2);
  assert.equal(ruta(9).z,2);
});
import { comprar, accion } from '../src/continente/parque-acciones.js';
test('Venta en efectivo de la visita y actividades a pie',()=>{
  const saldo={cash:3000};
  assert.ok(comprar(saldo)); assert.equal(saldo.cash,0); assert.ok(!comprar(saldo));
  const p={mode:'voet',x:X+82,z:Z-24};
  assert.equal(accion(parque(d),p,1,7).banca[0],82);
  assert.ok(!accion(parque(d),{...p,mode:'voertuig'},1,7));
});
