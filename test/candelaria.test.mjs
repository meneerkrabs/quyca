import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valida, seleccionar } from '../src/bogota/ficha.js';
import { construir } from '../src/bogota/fachadas.js';

const datos = JSON.parse(readFileSync('data/fachadas/-741_45.json','utf8'));
const lote = datos.fichas.filter(f=>f.lote===1);

test('La Candelaria: procedencia, separación de las estimaciones y créditos por toma',()=>{
  assert.equal(lote.length,80);
  assert.equal(lote.filter(f=>f.origen.vanos==='estimado').length,27);
  assert.equal(lote.filter(f=>f.medidas).length,44);
  assert.equal(lote.filter(f=>Object.values(f.origen).includes('revisado')).length,10);
  assert.ok(datos.fichas.every(valida));
  const ids = [...datos.fichas.map(f=>f.huella),...datos.estimado];
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(datos.estimado.length,1964);
  const fotos = lote.flatMap(f=>f.fotos);
  assert.equal(fotos.length,145);
  assert.equal(new Set(fotos.map(f=>f.foto)).size,142);
  const fuentes = readFileSync('dist/index.html','utf8');
  for (const v of fotos) {
    assert.ok(fuentes.includes(`pKey=${v.foto}`));
    assert.ok(fuentes.includes(v.autor));
  }
  for (const k of ['pared','madera','zocalo']) assert.ok(new Set(lote.map(f=>f[k])).size>70);
});

test('Geometría finita en ambos detalles; no aceptar ejes fuera del muro',()=>{
  for (const f of lote) {
    const [[x,z],[a,b]] = f.extremos;
    const ring = [...f.extremos,[a+z-b,b+a-x],[x+z-b,z+a-x]];
    assert.ok(seleccionar(ring,f));
    for (const detalle of [false,true]) {
      const g = construir({ix:-741,iz:45,height:()=>2500},[{id:f.huella,ring}],new Map([[f.huella,f]]),x,z,detalle);
      assert.ok(g.position.length && g.position.every(Number.isFinite));
      assert.ok(g.index.every(i=>i<g.position.length/3));
    }
    if (f.medidas) {
      const copia = structuredClone(f);
      copia.medidas[0][0][0] = 1;
      assert.equal(valida(copia),false);
    }
  }
});
test('El retiro de la esquina 39407 deja los tres ejes sobre la arista larga',()=>{
  const f = lote.find(f=>f.lectura===10140);
  const anillo = [[865930.966,990340.462],[865935.013,990335.933],[865940.12,990328.09],[865933.92,990324.59]];
  assert.deepEqual(seleccionar(anillo,f),anillo.slice(1,3));
  assert.ok(f.medidas.every(fila=>fila.length===3 && fila[0][0]>.05 && fila[2][0]<.96));
});
