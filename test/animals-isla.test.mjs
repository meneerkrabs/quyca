import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { animals } from '../src/models/animals.js';
import { wildlife } from '../src/life/wildlife.js';

test('lagartijas: silueta común a distancia y postura vertical solo sobre soportes', () => {
  const scene = new T.Scene(), fauna = animals({ scene, world:{height:()=>0}, quality: 'laag' });
  for (const kind of ['lobito','anolis']) for (const z of [2,25])
    fauna.add({kind,x:0,z,dx:0,dz:1,perch:kind==='anolis'?1:0});
  fauna.flush(.05);
  const m = new T.Matrix4();
  for (const kind of ['lobito','anolis','lagartija']) {
    const mesh = scene.getObjectByName('animals:'+kind);
    assert.ok(mesh?.isInstancedMesh,kind);
    const far = kind==='lagartija';
    assert.equal(mesh.count,far?2:1);
    const tris = mesh.geometry.attributes.position.count/3;
    assert.ok(far ? tris<100 : tris>=500 && tris<1500);
    mesh.getMatrixAt(0,m);
    assert.equal(m.elements[9]>.5,kind==='anolis');
  }
});
test('el lobito huye a ras de suelo y el anolis se queda en el soporte', () => {
  const player={x:0,z:0}, world={land:[[[100,100]]],places:[],height:()=>0,onLand:()=>true,
    buildings:[{ring:[[2,4],[8,4],[8,8],[2,8]]}],areas:[],
    roads:[{kind:'footway',line:[[2,0],[35,0]],width:2}]};
  const ctx={player,world,trunks:[{x:6,z:1,r:.31}],clock:{hours:11},weather:{rain:0},dynamic:new Map()};
  const fauna=wildlife(ctx,()=>.5,()=>false);
  fauna.update(.05,[]);
  const a=fauna.actors.find(a=>a.kind==='lobito');
  assert.ok(a);
  const perchas=fauna.actors.filter(a=>a.kind==='anolis');
  assert.equal(perchas.length,2);
  const antes=perchas.map(a=>[a.x,a.z]);
  Object.assign(player,{x:a.x-1,z:a.z});
  fauna.update(.05,[]);
  assert.ok(a.x-player.x>1.1 && !a.jump);
  assert.ok(perchas.every(a=>a.perch>.5));
  assert.deepEqual(perchas.map(a=>[a.x,a.z]),antes);
});
test('la iguana negra tiene espinas caudales y comparte la silueta lejana', () => {
  const scene=new T.Scene(), fauna=animals({scene});
  for (const kind of ['leguaan','iguanaNegra']) for (const z of [2,25]) fauna.add({kind,x:0,z});
  fauna.flush(.01);
  const verde=scene.getObjectByName('animals:leguaan'), negra=scene.getObjectByName('animals:iguanaNegra');
  assert.equal(negra?.count,1);
  assert.ok(negra.geometry.attributes.position.count>verde.geometry.attributes.position.count);
  const lejos=scene.getObjectByName('animals:land');
  assert.equal(lejos.count,2);
  assert.notEqual(lejos.instanceColor.getX(0),lejos.instanceColor.getX(1));
});

test('catálogo regional: atribución, meses y datos agregados sin ubicaciones', () => {
  const data=JSON.parse(readFileSync(new URL('../data/san-andres/fauna.json',import.meta.url)));
  assert.equal(data.region,'san-andres');
  assert.match(data.consulta,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(data.especies.map(s=>s.especie)).size,data.especies.length);
  for (const s of data.especies) {
    assert.deepEqual(Object.keys(s).sort(),['especie','fuente','habitat','licencias','meses','modelo','nombre','origen']);
    assert.match(data.citas[s.fuente],/doi.org.*GBIF/);
    assert.ok(s.meses.length && s.meses.every(m=>Number.isInteger(m) && m>=1 && m<=12));
    assert.ok(s.licencias.length && s.licencias.every(l=>['CC0 1.0','CC BY 4.0'].includes(l)));
  }
  assert.equal(data.especies.find(s=>s.especie==='Pterois volitans').origen,'introducida');
  for (const modelo of ['lobito','anolis','iguanaNegra'])
    assert.equal(data.especies.find(s=>s.modelo===modelo).origen,'nativa');
});
