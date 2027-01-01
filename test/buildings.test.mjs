import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pairs } from '../src/world.js';
import { describeBuildings } from '../src/buildings/style.js';

const buildings = JSON.parse(readFileSync('data/san-andres/gebouwen.json')).gebouwen
  .map(([levels, ...points], id) => ({ id, levels, ring: pairs(points) }));
test('alle contouren, bekende etages en reproduceerbare schattingen', () => {
  const world = { buildings, places: [], height: (x, z) => x / 5 - z / 4 };
  const styles = describeBuildings(world);
  assert.equal(styles.length, 20595);
  assert.deepEqual(styles.map(s => s.levels), describeBuildings(world).map(s => s.levels));
  for (const { id, levels, ring } of buildings) {
    const s = styles[id];
    assert.ok(levels ? s.levels === levels : [1, 2].includes(s.levels));
    if (s.area < 12) assert.equal(s.kind, 'shed');
    for (const point of ring) assert.ok(s.base < world.height(...point) && s.floor >= world.height(...point));
  }
});
test('bord bij contour, niet het dichtstbijzijnde middelpunt', () => {
  const place = { name: 'Test', kind: 'tourism=hotel', x: 39, z: 2 };
  const styles = describeBuildings({ height: () => 0, places: [place], buildings: [
    { id: 0, levels: 0, ring: [[0,0],[40,0],[40,10],[0,10]] },
    { id: 1, levels: 1, ring: [[41,0],[46,0],[46,5],[41,5]] },
  ] });
  assert.equal(styles[0].kind, 'hotel');
  assert.deepEqual(styles[0].signs, [place.name]);
});

import { makeBlock } from '../src/buildings/block.js';
test('nabij meer geometrie, geen ongeldige coördinaten', () => {
  const styles = describeBuildings({ buildings: buildings.slice(0,500), height: () => 1, places: [] });
  const near = makeBlock(styles, true), far = makeBlock(styles, false);
  assert.ok(near.index.count > far.index.count);
  assert.ok(near.attributes.uv.array.every(n => Math.abs(n) < 256));
  for (const g of [near, far]) for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
});

import { smoothLine, drape } from '../src/roads/geometry.js';
test('vloeiende bocht, vaste knopen en exacte terreinvlakken', () => {
  const line = [[0,0],[10,0],[10,10],[20,10]];
  const curve = smoothLine(line,new Set(['10,10']));
  assert.ok(curve.length > line.length);
  assert.ok(curve.some(p => p[0] === 10 && p[1] === 10));
  const tiles = [];
  drape([[27,1],[36,1],[36,8],[27,8]],32,p => tiles.push(p));
  assert.ok(tiles.length >= 3);
  for (const tile of tiles) for (const f of [(x,z)=>x,(x,z)=>z,(x,z)=>x+z]) {
    const values = tile.map(p=>f(...p));
    assert.ok(Math.floor((Math.max(...values)-1e-6)/32) <= Math.floor((Math.min(...values)+1e-6)/32));
  }
});

import { streetFronts } from '../src/buildings/block.js';
test('Incluso con una vía superpuesta coinciden todos los vértices con la colisión', () => {
  const ring = [[-5,2], [5,2], [5,12], [-5,12]];
  const styles = describeBuildings({ buildings:[{id:0,levels:1,ring}], places:[], height:()=>0 });
  streetFronts(styles,[{ width:6.5,line:[[-12,0],[12,0]] }]);
  assert.deepEqual(styles[0].outline, [[-5,2],[5,2],[5,12],[-5,12]]);
  assert.deepEqual(styles[0].outline[2],[5,12]);
  assert.equal(ring[0][1],2);
});
test('ook interne toppen en knikken van het hoogteraster liggen onder de vloer', () => {
  const ring = [[-21,-24],[45,-24],[45,56],[-21,56]];
  const height = (x,z) => Math.max(0,10-Math.abs(x)-Math.abs(z));
  const [s] = describeBuildings({ buildings:[{ id:0, ring, levels:1 }], places:[], height, STEP:32 });
  assert.ok(s.floor > 10);
});

test('Barrack: pilotes abiertos, placa con esperas y tienda sin reemplazar avisos', () => {
  const world = { buildings: [1296,14167,6958].map(i => buildings[i]), places: [], height: () => 1 };
  const styles = describeBuildings(world);
  assert.deepEqual(styles, describeBuildings(world));
  const [casa, placa, tienda] = styles;
  assert.equal(casa.support, 'pilotes');
  assert.equal(casa.roof, 'zinc');
  assert.equal(placa.side, 'bloque');
  assert.ok(placa.tank && placa.rebar);
  assert.equal(tienda.opening, 'cortina');
  const real = describeBuildings({...world, places:[{kind:'shop=books',name:'Libros',x:tienda.x,z:tienda.z}]});
  assert.deepEqual(real[2].signs, ['Libros']);
  assert.notEqual(real[2].opening, 'cortina');
});

import { unpackWorld } from '../src/world.js';
test('En toda la isla coinciden los muros y las colisiones; hay ampliaciones y variedad regional', () => {
  const world = unpackWorld(['osm.json','gebouwen.json','hoogte.bin'].map((f,i) => {
    const b = readFileSync('data/san-andres/'+f);
    return i===2 ? b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) : String(b);
  }));
  const styles = describeBuildings(world);
  streetFronts(styles,world.roads,world.height,world.STEP);
  const phases = new Set(), patterns = new Set();
  for (const s of styles) {
    assert.ok(s.outline.every(p => world.buildings[s.id].ring.includes(p)), String(s.id));
    assert.ok(s.roof && s.support && s.side && s.frontFinish && s.opening);
    if (s.signs.length) assert.ok(!s.notice);
    phases.add(s.addition);
    if (s.opening==='reja') patterns.add(s.grille);
  }
  const locales = styles.filter(s=>s.notice);
  for (const s of locales) assert.ok(!locales.some(t=>t.id<s.id && t.notice===s.notice && Math.hypot(t.x-s.x,t.z-s.z)<35));
  for (const phase of ['zinc','bloque','segundo']) assert.ok(phases.has(phase));
  assert.equal(patterns.size,3);
  const north = styles.filter(s=>s.z < -3700 && s.x>600);
  const south = styles.filter(s=>s.z>0);
  for (const group of [north,south]) assert.ok(group.some(s=>s.notice));
  const share = group => group.filter(s=>s.kind==='wood').length/group.length;
  assert.ok(share(south)>share(north));
});

test('El antejardín se detiene también ante una vía lateral y no ocupa el nivel lejano', () => {
  const ring = [[-5,7],[5,7],[5,15],[-5,15]];
  const height = () => 1;
  const styles = describeBuildings({buildings:[{id:14167,levels:1,ring}],places:[],height});
  const [s] = styles;
  assert.equal(s.yard,true);
  streetFronts(styles,[{width:6,line:[[-15,0],[15,0]]},{width:4,line:[[7.5,2],[7.5,16]]}],height);
  assert.ok(s.clearance<=.5);
  for (const detail of [true,false]) {
    const mesh = makeBlock(styles,detail,null,height);
    mesh.computeBoundingBox();
    assert.ok(mesh.boundingBox.min.z >= (detail ? 6.5 : 7));
    assert.ok(mesh.boundingBox.max.x <= (detail ? 5.5 : 5));
  }
});
import { shops } from '../src/interiors/rules.js';
import { plaza } from '../src/interiors/plaza.js';
import { hotels } from '../src/interiors/stay.js';
import { distance2 } from '../src/buildings/style.js';

test('Las entradas conservan su orientación y un solo aviso, el de interiores', () => {
  const world = unpackWorld(['osm.json','gebouwen.json','hoogte.bin'].map((f,i) => {
    const b = readFileSync('data/san-andres/'+f);
    return i===2 ? b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) : String(b);
  }));
  const styles = describeBuildings(world);
  streetFronts(styles,world.roads,world.height,world.STEP);
  const space = makeSpace(world,[]);
  const jardines = styles.filter(s=>s.fences);
  assert.ok(jardines.length>100);
  for (const s of jardines) {
    const [[a],[,b]] = s.fences;
    for (let i=0;i<=32;i++) {
      const x = a[0]+(b[0]-a[0])*i/32, z = a[1]+(b[1]-a[1])*i/32;
      assert.ok(!space.wall(x,z,.32) && !space.at(x,z),`Patio invadido: ${s.id}`);
    }
  }
  for (const {id,fences} of jardines) space.addFences(fences.map(ring=>({id,ring})));
  for (const {id,fences:[[a],[,b]]} of jardines) {
    assert.ok(!space.wall((a[0]+b[0])/2,(a[1]+b[1])/2,.32),`Portón bloqueado: ${id}`);
  }
  assert.equal(shops.length+hotels.length,6);
  for (const {id,puerta:[x,z,yaw]} of [...shops,...hotels,plaza]) {
    const name = world.places.find(p=>p.id===id).name;
    const s = styles.find(s=>s.signs.includes(name));
    const a = s.outline[s.front], b = s.outline[(s.front+1)%s.outline.length];
    assert.ok(distance2(x,z,a,b)<.5**2,name);
    assert.ok(((b[1]-a[1])*Math.sin(yaw)-(b[0]-a[0])*Math.cos(yaw))/Math.hypot(b[0]-a[0],b[1]-a[1])>.999,name);
    assert.equal(s.entrance,id);
    for (const d of [1,1.65,2.25]) assert.ok(!space.wall(x+d*Math.sin(yaw),z+d*Math.cos(yaw),.32),name);
    assert.notEqual(s.opening,'cortina');
    makeBlock([s],true,()=>assert.fail(name),world.height);
  }
});

import { makeSpace } from '../src/drive/space.js';
test('La reja detiene al peatón, no el portón ni la calzada', () => {
  const ring = [[-5,8],[5,8],[5,15],[-5,15]];
  const world = {buildings:[{id:14167,levels:1,ring}],places:[],height:()=>0,
    areas:[],onLand:()=>true,roads:[{width:6,line:[[-15,0],[15,0]]}]};
  const styles = describeBuildings(world);
  streetFronts(styles,world.roads,world.height);
  const space = makeSpace(world,[]);
  assert.equal(styles[0].fences?.length,2);
  space.addFences(styles[0].fences.map(ring=>({id:14167,ring})));
  for (const x of [-3,0,3]) {
    const p = {x,z:2,yaw:0,vehicle:'voet'};
    assert.ok(!space.wall(x,3,1));
    space.move(p,0,5);
    assert.ok(x ? p.z<4.4 : p.z>6.9);
  }
});
test('La base elevada está cerrada y no hay escalones suspendidos en el acceso', () => {
  const height = () => 0;
  const [s] = describeBuildings({buildings:[{id:1296,levels:1,ring:[[0,0],[9,0],[9,8],[0,8]]}],places:[],height});
  streetFronts([s],[],height);
  const {position:p} = makeBlock([s],true,null,height).attributes;
  assert.equal(s.support,'pilotes');
  assert.ok(Array.from({length:p.count},(_,i)=>i).some(i=>p.getY(i)<0 && p.getX(i)===0 && p.getZ(i)===0));
  assert.ok(Array.from({length:p.count},(_,i)=>i).some(i=>p.getY(i)<0 && Math.abs(p.getZ(i)+1.4)<.001));
  for(let i=0;i<p.count;i++) if(p.getZ(i)<-1.5) assert.ok(p.getY(i)<.11);
});

test('Veranda estrecha: dos postigos, canal y bajante hasta la cisterna sin pilotes', () => {
  const height = () => 0;
  const [s] = describeBuildings({buildings:[{id:1296,levels:1,ring:[[0,0],[5,0],[5,4],[0,4]]}],places:[],height});
  streetFronts([s],[],height);
  s.support = 'base';
  const {surface,position:p} = makeBlock([s],true,null,height).attributes;
  assert.equal(surface.array.filter(v=>v===16).length,8);
  const tiene = (y,d) => Array.from({length:p.count},(_,i)=>i).some(i=>
    Math.abs(p.getY(i)-s.floor-y)<.001 && Math.abs(p.getZ(i)+d)<.001);
  assert.ok(tiene(2.51,1.48) && tiene(.71,1.36) && tiene(2.5,1.36));
});
