import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { iluminar, oscuridad, ocupacion, repartir, trafico } from '../src/noche.js';

test('Día intacto y transiciones continuas', () => {
  for (const h of [7,12,17]) assert.equal(oscuridad(h),0);
  for (let i=0;i<2400;i++) assert.ok(Math.abs(oscuridad(i/100)-oscuridad((i+1)/100))<.013);
  assert.ok(ocupacion(21)>ocupacion(3));
  assert.equal(ocupacion(24),ocupacion(0));
});
test('Alumbrado estimado estable, sin postes aislados ni restos al viajar', () => {
  const via = {kind:'residential',width:6,line:[[0,0],[25,0],[110,0]]};
  const casas = [4,18,34,50,66,82,98].map(x=>({ring:[[x,12]]}));
  const p = {x:0,z:0};
  assert.equal(repartir([via],[],p).length,0);
  const lista = repartir([via],casas,p);
  assert.ok(lista.length>=2);
  assert.deepEqual(lista,repartir([via],casas,p));
  assert.equal(repartir([via],casas,{x:500,z:0}).length,0);
  assert.equal(repartir([{...via,kind:'path'}],casas,p).length,0);
});
import { preferencia } from '../src/drive/camera.js';
test('Partidas antiguas y almacenamiento restringido conservan la vista exterior', () => {
  assert.equal(preferencia({getItem:()=>null},'vista'),false);
  assert.equal(preferencia({getItem:()=> 'cabina'},'vista'),true);
  assert.equal(preferencia(null,'vista'),false);
});
test('de día el pavimento se compila sin luces nocturnas',()=>{
  const clock={hours:12}, mat=new T.MeshLambertMaterial();
  iluminar(mat,clock);
  const compilar=()=>{
    const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
    mat.onBeforeCompile(s);
    return s.fragmentShader;
  };
  const ctx={clock,player:{x:0,y:0,z:0,yaw:0,mode:'voet'},world:{height:()=>0}};
  trafico(ctx,[]);
  const dia=mat.customProgramCacheKey(), version=mat.version;
  assert.equal(compilar(),'#include <opaque_fragment>');
  clock.hours=22; trafico(ctx,[]);
  assert.notEqual(mat.customProgramCacheKey(),dia);
  assert.ok(mat.version>version);
  assert.match(compilar(),/nocheVia/);
  const noche=mat.version;
  trafico(ctx,[]);
  assert.equal(mat.version,noche);
  clock.hours=12; trafico(ctx,[]);
  assert.equal(mat.customProgramCacheKey(),dia);
});
