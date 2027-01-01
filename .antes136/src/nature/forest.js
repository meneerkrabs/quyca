import * as T from 'three';
import { inside } from '../world.js';

export function randomSource() {
  let state = 27913;
  return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
}
const cell = x => Math.floor(x / 64);
const key = (x,z) => x * 65536 + z;
function index() {
  const grid = new Map();
  function add(points, pad, item) {
    const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
    const right = cell(Math.max(...xs)+pad), south = cell(Math.max(...zs)+pad);
    for (let i = cell(Math.min(...xs)-pad); i <= right; i++) for (let j = cell(Math.min(...zs)-pad); j <= south; j++) {
      const k = key(i,j);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(item);
    }
  }
  return { add, at: (x,z) => grid.get(key(cell(x),cell(z))) ?? [] };
}
function distance(x,z,[a,b],[c,d]) {
  const u = c-a, v = d-b;
  const t = Math.min(1,Math.max(0, ((x-a)*u+(z-b)*v)/(u*u+v*v || 1)));
  return Math.hypot(x-a-t*u,z-b-t*v);
}

export function plantList(world) {
  const obstacles = index(), edges = index(), areas = index(), rows = new Map();
  for (const {ring} of world.buildings) obstacles.add(ring, 1, ring);
  for (const a of world.areas) {
    if (/^(aeroway=|natural=water|leisure=(pitch|swimming_pool)|amenity=parking)/.test(a.kind)) obstacles.add(a.ring, 1, a.ring);
    else areas.add(a.ring, 0, a);
  }
  for (const {line,width} of world.roads) for (let i = 1; i < line.length; i++) {
    const pair = [line[i-1], line[i]];
    edges.add(pair, width/2+13, { pair, radius: width/2 });
  }
  // Alleen de kustsegmenten in dezelfde breedtestrook zijn nodig voor de straaltest.
  for (const ring of world.land) for (let i = 0; i < ring.length; i++) {
    const pair = [ring[i],ring[(i+1)%ring.length]];
    edges.add(pair, 45, { pair, radius: 0 });
    const [a,b] = pair;
    for (let j = cell(Math.min(a[1],b[1])); j <= cell(Math.max(a[1],b[1])); j++) {
      if (!rows.has(j)) rows.set(j, []);
      rows.get(j).push(pair);
    }
  }
  const random = randomSource(), plants = [];
  function tryPlant(x,z, mapped) {
    let land = false, coast = false, road = false;
    for (const [[a,b],[c,d]] of rows.get(cell(z)) ?? []) if ((b>z)!==(d>z) && x < a+(c-a)*(z-b)/(d-b)) land = !land;
    if (!land) return;
    for (const {pair,radius} of edges.at(x,z)) {
      const gap = distance(x,z,...pair)-radius;
      if (gap < (radius ? 1.8 : 4)) return;
      if (!radius && gap < 45) coast = true;
      if (radius && gap < 13) road = true;
    }
    for (const ring of obstacles.at(x,z)) {
      if (inside(x,z,ring) || ring.some((a,i) => distance(x,z,a,ring[(i+1)%ring.length]) < 1)) return;
    }
    const zone = re => areas.at(x,z).some(a => re.test(a.kind) && inside(x,z,a.ring));
    const swamp = zone(/wetland/), wood = zone(/wood|forest|scrub/);
    if (!mapped && random() > (swamp || wood ? 0.86 : road || coast ? 0.53 : 0.085)) return;
    const kind = swamp ? 'mangrove' : (road || coast) && random()<0.82 ? 'palm' :
      random()<0.23 ? 'bush' : random()<0.55 ? 'mango' : 'breadfruit';
    const scale = 0.72 + random()*0.61;
    plants.push({ x,z,kind,scale, y: world.height(x,z), angle: random()*6.28, r: kind === 'bush' ? 0 : scale*(kind === 'palm' ? 0.19 : 0.32) });
  }
  for (const [x,z] of world.trees) tryPlant(x,z,true);
  for (let x=-2250; x<3020; x+=10) for (let z=-6790; z<6610; z+=10) tryPlant(x+random()*9,z+random()*9,false);
  return plants;
}
// Eén gekleurde geometrie per soort en detailniveau, inclusief stam.
function model(kind, near) {
  const pos = [], colors = [], palm = kind === 'palm', bush = kind === 'bush';
  const h = { palm: 9, mango: 5.8, breadfruit: 7, mangrove: 3.5, bush: 0.8 }[kind];
  const leaf = new T.Color({ palm: 0x619333, mango: 0x39712e, breadfruit: 0x529334, mangrove: 0x336735, bush: 0x80a537 }[kind]);
  function add(g, color) {
    const a = (g.index ? g.toNonIndexed() : g).attributes.position;
    for (let i=0; i<a.count; i++) {
      pos.push(a.getX(i),a.getY(i),a.getZ(i));
      const f = Math.max(0.42,Math.min(1.45, 0.9+(a.getY(i)-h)*0.21));
      colors.push(color.r*f,color.g*f,color.b*f);
    }
  }
  const bark = new T.Color(0xb68c60), r = palm ? 0.19 : 0.32;
  if (!bush) {
    const trunk = new T.CylinderGeometry(r*0.67,r,h+0.7,near ? 6 : 3,palm && near ? 6 : 1,true);
    add(trunk.translate(0,h/2-0.3,0),bark);
  }
  if (palm) {
    for (let i=0; i<(near ? 13 : 7); i++) {
      const a = i*2.4, rise = 2.6-i*(near ? 0.31 : 0.53), length = 2.2+1.65*Math.sin(i*1.45+0.4)**2;
      const vertices = [], n = near ? 5 : 2;
      function point(t,side) {
        const width = side*0.49*Math.sin(Math.PI*t)**0.62;
        return [length*t+0.24*Math.abs(width),h+rise*t+3.7*t*(1-t)-Math.abs(width)*0.68,width];
      }
      for (let j=0; j<n; j++) {
        const t = j/n, u = (j+1)/n;
        for (const k of [-1,1]) {
          if (j) vertices.push(...point(t,0),...point(t,k),...point(u,0));
          if (j<n-1) vertices.push(...point(t,k),...point(u,k),...point(u,0));
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      add(g.rotateY(a),leaf.clone().multiplyScalar(0.72+i%4*0.18));
    }
    if (near) for (let i=0; i<4; i++) add(new T.IcosahedronGeometry(0.18).translate(0.25,h-0.17,0).rotateY(i*1.57),bark);
  } else {
    const size = bush ? 1.2 : kind === 'mangrove' ? 2.35 : 3.4;
    const tall = kind === 'breadfruit' ? 1.2 : 0.76;
    add((near ? new T.IcosahedronGeometry(size) : new T.IcosahedronGeometry(size*1.18)).scale(1,tall,1).translate(0,h,0),leaf);
    if (near) for (let i=0; i<6; i++) {
      add(new T.IcosahedronGeometry(size*0.61).scale(1,tall,1).translate(size*0.62,h+size*0.19*Math.sin(5*i),0).rotateY(i*2.4),leaf.clone().multiplyScalar(0.75+i*0.095));
      if (kind === 'mangrove') add(new T.CylinderGeometry(0.12,0.07,3.3,3,1,true).rotateZ(0.58).translate(0.9,0.95,0).rotateY(i*2.4),bark);
    }
  }
  // Buig de kruin van de palm, niet de botsbare voet van de stam.
  if (palm) for (let i=0; i<pos.length; i+=3) {
    const t = Math.min(1,Math.max(0,pos[i+1]/h));
    pos[i] += .93*t*t;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

export function forest({world, scene, player, quality, gfx}, wind) {
  const high = quality === 'hoog', plants = plantList(world), grid = index();
  for (const p of plants) grid.add([[p.x,p.z]],0,p);
  const material = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.breeze = wind;
    shader.vertexShader = 'uniform vec3 breeze;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float phase = dot(instanceMatrix[3].xz,vec2(.27,.14));
      transformed.xz += breeze.xy * position.y * position.y * .00055 * sin(breeze.z*1.8+phase);`);
  };
  const depth = new T.MeshDepthMaterial();
  depth.onBeforeCompile = material.onBeforeCompile;
  const batches = new Map();
  for (const kind of new Set(plants.map(p=>p.kind))) for (const near of [true,false]) {
    const mesh = new T.InstancedMesh(model(kind,near), material, near ? 500 : 3000);
    mesh.castShadow = mesh.receiveShadow = high && near;
    if (mesh.castShadow) mesh.customDepthMaterial = depth;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    batches.set(kind+near,mesh);
  }
  const dummy = new T.Object3D(), tint = new T.Color(), nearby = [];
  let x = Infinity, z = Infinity, view;
  function update() {
    if (view === gfx?.view && Math.hypot(player.x-x,player.z-z)<8) return;
    view = gfx?.view;
    x = player.x; z = player.z;
    nearby.length = 0;
    const scale = (view ?? 1) / (high ? 1.25 : 1);
    const reach = (high ? 810 : 540) * scale;
    for (let a=cell(x-reach); a<=cell(x+reach); a++) for (let b=cell(z-reach); b<=cell(z+reach); b++) {
      for (const p of grid.at(a*64,b*64)) {
        p.d = Math.hypot(p.x-x,p.z-z);
        if (p.d < reach) nearby.push(p);
      }
    }
    nearby.sort((a,b)=>a.d-b.d);
    for (const mesh of batches.values()) mesh.count = 0;
    let detail = high ? 75000 : 17000, budget = high ? 185000 : 49000;
    for (const p of nearby) {
      let mesh = batches.get(p.kind+true);
      const cost = mesh.geometry.attributes.position.count/3;
      if (p.d > (high ? 150 : 75) * scale || cost > detail) mesh = batches.get(p.kind+false);
      else detail -= cost;
      budget -= mesh.geometry.attributes.position.count/3;
      if (budget < 0) break;
      if (mesh.count >= mesh.instanceMatrix.count) continue;
      dummy.position.set(p.x,p.y,p.z);
      dummy.rotation.y = p.angle;
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      tint.setRGB(0.8+p.angle*.067,0.82+p.scale*.19,1.17-p.angle*.05);
      mesh.setColorAt(mesh.count,tint);
      mesh.setMatrixAt(mesh.count++,dummy.matrix);
    }
    for (const mesh of batches.values()) {
      mesh.visible = !!mesh.count;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  update();
  return { update, trunks: plants.filter(p=>p.r).map(({x,z,r})=>({x,z,r})) };
}
