import test from 'node:test';
import assert from 'node:assert/strict';
import { plaza, counter, serve, visitorsAt, shirtColor } from '../src/interiors/plaza.js';
import { clear } from '../src/interiors/rules.js';
import { readFileSync } from 'node:fs';

test('New Point Plaza: punto OSM, pasillo libre de ida y vuelta y cinco paradas distintas',()=>{
  const osm=JSON.parse(readFileSync('data/san-andres/osm.json'));
  const p=osm.plekken.find(p=>p.id===plaza.id);
  assert.equal(p.k,'shop=mall');
  assert.equal(p.n,plaza.nombre);
  const seen=new Set();
  for(let z=-.4;z>1-plaza.fondo;z-=.1) {
    for(const x of [-1,0,1]) assert.ok(clear(plaza,x,z));
    const local=counter(plaza,z);
    if(local) seen.add(local.tipo);
  }
  assert.equal(seen.size,5);
  for(const {lado,z} of plaza.locales) assert.ok(!clear(plaza,lado*3,z));
});
test('Recuerdos sin duplicar, cambio de ropa y refrigerio con límite',()=>{
  const s={found:[],energy:80};
  for(const item of plaza.locales) serve(s,item);
  assert.equal(s.energy,100);
  const first=s.found.map(f=>f.name);
  assert.equal(shirtColor(s.found),'#ef7564');
  assert.equal(first.length,3);
  for(const item of plaza.locales) serve(s,item);
  assert.equal(s.found.length,3);
  assert.notEqual(s.found[0].name,first[0]);
  assert.notEqual(s.found[2].name,first[2]);
  assert.equal(shirtColor(s.found),'#29bfb3');
  assert.equal(s.energy,100);
});
test('Menos gente en básico, con caminante, fila y comensal sin cerrar el paso',()=>{
  const p={shop:plaza,x:0,z:-.65};
  function draw(low) {
    const actors=[];
    visitorsAt(p,{add:a=>actors.push(a)},low,1);
    return actors;
  }
  const low=draw(true), high=draw(false);
  assert.equal(low.length,3);
  assert.ok(high.length>low.length);
  assert.deepEqual(low.map(a=>a.clip),['walk','idle','sit']);
  assert.notEqual(low[0].z,high[0].z);
  for(const a of low.slice(0,2)) assert.ok(clear(plaza,a.x,a.z));
});
