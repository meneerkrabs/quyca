import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, OrthographicCamera } from 'three';
import { readFileSync } from 'node:fs';
import { makeHeight } from '../src/world.js';
import { landMesh } from '../src/nature/coast.js';

test('la isla comparte vértices entre bloques y reduce el detalle con histéresis', () => {
  const gfx = {view:1};
  const land = landMesh({height:()=>2}, {distance:(x,z)=>Math.abs(x)<600 && Math.abs(z)<600 ? 100 : -100}, gfx);
  assert.ok(land.isLOD);
  const camera = new PerspectiveCamera(110,1,.1,30000);
  function count(y) {
    camera.position.set(0,y,0); camera.lookAt(0,0,0); camera.updateMatrixWorld();
    land.update(camera);
    return land.children.reduce((n,m)=>n+(m.visible ? m.geometry.drawRange.count/3 : 0),0);
  }
  const near = count(700), far = count(3000);
  assert.ok(near > far && far > 0);
  assert.equal(count(1100), far);
  assert.equal(count(700), near);
  assert.equal(count(1100), near);
  gfx.view = .7;
  assert.equal(count(1100), far);
  camera.lookAt(0,2000,0); camera.updateMatrixWorld(); land.update(camera);
  assert.ok(!land.children.some(m=>m.visible));
});
// DEM real de La Loma, con una franja de playa de prueba en el extremo este.
// Una cámara ortográfica mantiene la misma cobertura al cambiar de altura.
test('sin grietas entre niveles ni sobre las pendientes de La Loma', () => {
  const raw = readFileSync('data/san-andres/hoogte.bin');
  const height = makeHeight(new Int16Array(raw.buffer,raw.byteOffset,raw.length/2));
  const land = landMesh({height}, {distance(x,z) {
    if (x < -1536 || x > 768 || z < -3072 || z > -1536) return -100;
    return 768-x;
  }}, {view:1});
  const camera = new OrthographicCamera(-3000,3000,3000,-3000,1,30000);
  camera.up.set(0,0,-1);
  const counts = [];
  for (const altitude of [4000,500]) {
    camera.position.set(-1500,altitude,-2400);
    camera.lookAt(-1500,0,-2400); camera.updateMatrixWorld(); land.update(camera);
    const edges = new Set();
    let total=0;
    const {position,normal} = land.children[0].geometry.attributes;
    const p = position.array;
    assert.ok(normal.array.every(Number.isFinite));
    function edge(a,b) {
      if (!edges.delete(b*p.length+a)) edges.add(a*p.length+b);
    }
    for (const mesh of land.children) {
      if (!mesh.visible) continue;
      const g = mesh.geometry, {start,count} = g.drawRange;
      assert.equal(g.attributes.normal,normal);
      assert.equal(g.attributes.position,position);
      total+=count;
      for (let i=start; i<start+count; i+=3) {
        const a=g.index.array[i]*3, b=g.index.array[i+1]*3, c=g.index.array[i+2]*3;
        edge(a,b); edge(b,c); edge(c,a);
        const x=(p[a]+p[b]+p[c])/3, z=(p[a+2]+p[b+2]+p[c+2])/3;
        const y=(p[a+1]+p[b+1]+p[c+1])/3;
        // El andén más bajo de roads está a 32 mm del DEM.
        assert.ok(Math.abs(height(x,z)-y)<.02001);
      }
    }
    for (const key of edges) {
      const a=Math.floor(key/p.length), b=key%p.length;
      assert.ok((p[a]===p[b] && [-1536,768].includes(p[a])) ||
        (p[a+2]===p[b+2] && [-3072,-1536].includes(p[a+2])), 'borde interior abierto');
    }
    counts.push(total);
  }
  assert.ok(counts[1]>counts[0] && counts[0]>0);
});
