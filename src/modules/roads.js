import * as T from 'three';
import { groundShadows, contact } from '../gfx/contact.js';
import { centro } from '../buildings/style.js';
import { drape, length, mix, smoothLine } from '../roads/geometry.js';
import { lighting, pavement } from '../roads/material.js';

const asphalt = 0x595c62, sand = 0xdab884;
const colors = { runway:0x484d53, taxiway:0x515760, pedestrian:0xcdbfa9, footway:0xcdbfa9, path:sand, track:sand };
function sections(line, fixed, runway) {
  const points = smoothLine(line,fixed), rows = [];
  let distance = 0;
  for (let i=0;i<points.length;i++) {
    const p = points[i], a = points[i-1] || p, b = points[i+1] || p;
    const l = length(a,p), r = length(p,b);
    distance += l;
    // Bisect adjacent normals; limit the miter at acute angles.
    let nx = (p[1]-a[1])/(l||1)+(b[1]-p[1])/(r||1);
    let nz = (a[0]-p[0])/(l||1)+(p[0]-b[0])/(r||1);
    const scale = l && r ? Math.max(.55,(nx*nx+nz*nz)/2) : 1;
    nx /= scale; nz /= scale;
    const joint = runway ? !l || !r : fixed.has(p.join());
    rows.push({ p, nx, nz, distance, joint });
  }
  return rows;
}

export function create({ scene, world, player, quality, gfx, clock, t }) {
  const foot = new Set(), estimatedCrossings = [];
  const nodes = new Map(), fixed = new Set(), blocks = new Map();
  const lamps = lighting(), material = pavement(), mesh = new T.Group();
  groundShadows(material, quality === 'laag' && contact(gfx));
  mesh.name = 'wegen'; scene.add(mesh);
  for (const road of world.roads) for (const p of road.line) {
    const k = p.join();
    if (nodes.has(k)) fixed.add(k);
    if (road.kind === 'footway' || road.kind === 'pedestrian') foot.add(k);
    if (!nodes.has(k) || nodes.get(k).width < road.width) nodes.set(k,road);
  }
  const size = 640;
  function block([x,z]) {
    x = Math.floor(x/size)*size; z = Math.floor(z/size)*size;
    const key = x*1e5+z;
    if (!blocks.has(key)) blocks.set(key,{ x,z,pos:[],rgb:[],indices:[],strip:[],poles:[] });
    return blocks.get(key);
  }
  function surface(poly, tint, up, width) {
    const c = new T.Color(tint);
    drape(poly,world.STEP,points => {
      const b = block(points[0]), start = b.pos.length/3;
      for (let i=0;i<points.length;i++) {
        const [x,z,u,v,j] = points[i];
        b.pos.push(x,world.height(x,z)+up,z);
        b.rgb.push(255*c.r,255*c.g,255*c.b);
        b.strip.push(u,v,j,width);
        if (i>=2) b.indices.push(start,start+i-1,start+i);
      }
    });
  }
  const capped = new Set();
  for (const road of world.roads) {
    const { kind, line, width } = road, w = width/2, runway = kind === 'runway';
    const rows = sections(line,fixed,runway);
    const dirt = /^(unpaved|dirt|ground|sand|gravel|compacted)$/.test(road.surface);
    const tint = dirt ? sand : colors[kind] ?? asphalt;
    const main = !dirt && (kind === 'trunk' || kind === 'tertiary');
    const up = runway ? .14 : kind === 'taxiway' ? .12 : dirt ? .046 : .06+width*.004;
    let next = 18;
    // Distances in metres along the whole road. Don't restart stripes on curves.
    let joint = -Infinity;
    for (const row of rows) {
      if (row.joint) joint = row.distance;
      row.before = row.distance-joint;
    }
    joint = Infinity;
    for (let i=rows.length-1;i>=0;i--) {
      const row = rows[i];
      if (row.joint) joint = row.distance;
      row.after = joint-row.distance;
    }
    for (let i=1;i<rows.length;i++) {
      const a = rows[i-1], b = rows[i], len = b.distance-a.distance;
      const sidewalk = !dirt && width>=5 && width<=9 && centro(...a.p);
      const at = (row,u,j) => [row.p[0]+row.nx*u,row.p[1]+row.nz*u,u,row.distance,j];
      const ja = Math.min(100,a.before,a.after);
      const jb = Math.min(100,b.before,b.after);
      const strip = (l,r) => [at(a,l,ja),at(b,l,jb),at(b,r,jb),at(a,r,ja)];
      const poly = strip(-w,w), mark = main || runway ? w : 0;
      // Interpolate distance to the nearer node, not zero across the whole segment.
      if (a.before < b.after+len && b.after < a.before+len) {
        const f = (len+b.after-a.before)/(2*len);
        const m = mix(poly[0],poly[1],f), n = mix(poly[3],poly[2],f);
        m[4] = n[4] = a.before+len*f;
        surface([poly[0],m,n,poly[3]],tint,up,mark);
        surface([m,poly[1],poly[2],n],tint,up,mark);
      } else surface(poly,tint,up,mark);
      if (sidewalk) for (const side of [-1,1]) surface(strip(side*w,side*(w+1.45)),0xcfbfa8,.032,-w);
      for (const row of [a,b]) {
        const key = row.p.join();
        if (!row.joint || runway || nodes.get(key)!==road || capped.has(key)) continue;
        capped.add(key);
        const disk = Array.from({length:12},(_,i) => {
          const angle = Math.PI*i/6;
          return [row.p[0]+Math.cos(angle)*w,row.p[1]+Math.sin(angle)*w,0,0,0];
        });
        surface(disk,tint,up+.006,0);
        // The input has footway connections but no crossing tags. These are
        // estimates, not observations. Expose their provenance to the HUD.
        if (sidewalk && foot.has(key)) {
          const [x,z] = row.p, dx = (b.p[0]-a.p[0])/len, dz = (b.p[1]-a.p[1])/len;
          estimatedCrossings.push({ x,z, estimated:true, label:t('Geschat zebrapad','Paso peatonal estimado') });
          const stripe = (u,v) => [x+u*dz+v*dx,z-u*dx+v*dz,0,0,0];
          for (let u=-w+.42;u<w-.65;u+=.86) {
            surface([stripe(u,-1.4),stripe(u,1.4),stripe(u+.44,1.4),stripe(u+.44,-1.4)],0xf6f1d9,up+.016,0);
          }
        }
      }
      if (!main) continue;
      for (;next<b.distance;next+=38) {
        const t = (next-a.distance)/len, p = mix(a.p,b.p,t);
        if ((a.joint && t*len<6) || (b.joint && (1-t)*len<6)) continue;
        const dx = (b.p[1]-a.p[1])/len, dz = (a.p[0]-b.p[0])/len;
        const x = p[0]+dx*(w+.55), z = p[1]+dz*(w+.55);
        block([x,z]).poles.push(new T.Matrix4().makeRotationY(Math.atan2(dz,-dx)).setPosition(x,world.height(x,z),z));
      }
    }
  }
  let count = 0;
  for (const b of blocks.values()) {
    const g = new T.BufferGeometry(); g.setIndex(b.indices);
    g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
    g.setAttribute('color',new T.Uint8BufferAttribute(b.rgb,3,true));
    g.setAttribute('strip',new T.Float32BufferAttribute(b.strip,4)); g.computeVertexNormals();
    g.setAttribute('normal',new T.Int8BufferAttribute(g.attributes.normal.array.map(n => 127*n),3,true));
    b.road = new T.Mesh(g,material); b.road.receiveShadow = b.road.userData.static = true; mesh.add(b.road);
    if (b.poles.length) {
      count += b.poles.length; b.lights = lamps.batch(b.poles); mesh.add(b.lights);
    }
    delete b.pos; delete b.rgb; delete b.strip; delete b.indices; delete b.poles;
  }
  function update() {
    lamps.night.value = T.MathUtils.smoothstep(Math.abs(clock.hours-12),5.7,6.7);
    const view = (gfx?.view ?? 1) / (quality === 'laag' ? 1 : 1.25);
    for (const b of blocks.values()) {
      const dx = Math.max(0,b.x-player.x,player.x-b.x-size), dz = Math.max(0,b.z-player.z,player.z-b.z-size);
      const d = (dx*dx+dz*dz)/(view*view);
      b.road.visible = d < (quality === 'laag' ? 760 : 1900)**2;
      if (b.lights) b.lights.visible = d < (quality === 'laag' ? 270 : 650)**2;
    }
  }
  update();
  return { mesh, update, lamps:{ count }, estimatedCrossings };
}
