import * as T from 'three';
import { foundation, random } from './style.js';

const timber = [0xff955d,0x20b9b1,0xffcc47,0x80cf77,0xee758c,0x50a9e6,0x9e91e1,0x40c1da];
const stone = [0xece1c9,0xfff5de,0xf0cfa8,0xd8dfdb,0xe3a992,0xf2d990,0xb6d5dd];
const metal = [0xaf5140,0x559490,0x829ba6,0x4975a2,0xb8c7ca,0xca6551];
const white = 0xfff8e2;
const point = ([x,z],y) => [x,y,z];
const mix = (a,b,t) => a.map((v,i) => v+(b[i]-v)*t);
const length = ([x,z],[u,v]) => Math.hypot(x-u,z-v);

// Index sampled road positions once, so doors and shop signs face the street.
export function streetFronts(styles, roads, height, step) {
  const grid = new Map(), key = (x,z) => Math.floor(x/40)*1000+Math.floor(z/40);
  for (const {line,width} of roads) {
    if (width < 3 || width > 10) continue;
    for (let i = 1; i < line.length; i++) {
      const a = line[i-1], b = line[i], n = Math.ceil(length(a,b)/6);
      for (let j = 0; j <= n; j++) {
        const p = mix(a,b,j/(n || 1)), k = key(...p);
        if (!grid.has(k)) grid.set(k,[]);
        grid.get(k).push({a,b,width});
      }
    }
  }
  for (const s of styles) {
    let street, edge, best = Infinity;
    const k = key(s.x,s.z);
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      for (const seg of grid.get(k+i*1000+j) || []) {
        const {a,b} = seg, dx = b[0]-a[0], dz = b[1]-a[1];
        const t = ((s.x-a[0])*dx+(s.z-a[1])*dz)/(dx*dx+dz*dz || 1);
        const p = mix(a,b,Math.max(0,Math.min(1,t)));
        const d = (p[0]-s.x)**2+(p[1]-s.z)**2;
        if (d < best) { street = p; best = d; edge = seg.width/2; }
      }
    }
    // Correct modest footprint/road mismatches with an affine setback.
    // Do not move the rear wall or mutate the shared collision data.
    const dist = Math.sqrt(best);
    if (street && dist > 0 && dist < s.radius+edge+2) {
      const dx = (s.x-street[0])/dist, dz = (s.z-street[1])/dist;
      const depths = s.outline.map(([x,z]) => (x-street[0])*dx+(z-street[1])*dz);
      const min = Math.min(...depths), max = Math.max(...depths);
      const shift = edge+.45-min;
      if (shift > 0 && shift < .44*(max-min)) {
        s.outline = s.outline.map(([x,z],i) => {
          const move = shift*(max-depths[i])/(max-min);
          return [x+dx*move,z+dz*move];
        });
        if (height) Object.assign(s,foundation(s.outline,height,step));
      }
    }
    const ring = s.outline;
    let score = -Infinity;
    ring.forEach((a,i) => {
      const b = ring[(i+1)%ring.length], w = length(a,b);
      const facing = street ? ((b[1]-a[1])*(street[0]-s.x)-(b[0]-a[0])*(street[1]-s.z))/(w*Math.sqrt(best) || 1) : 0;
      const rank = facing + Math.min(w,9)*.06 - (w < 2.5 ? 1 : 0);
      if (rank > score) { score = rank; s.front = i; }
    });
    if (height) {
      const a = ring[s.front], b = ring[(s.front+1)%ring.length];
      const mid = mix(a,b,.5);
      s.clearance = street ? length(mid,street)-edge : Infinity;
      s.ground = height(...mid);
    }
  }
}

export function makeBlock(styles, detail, sign) {
  const pos = [], colors = [], indices = [], uv = [], types = [], color = new T.Color();
  function face(points, tint, type = 0, coords = []) {
    const start = pos.length/3;
    color.setHex(tint);
    for (let i=0;i<points.length;i++) {
      pos.push(...points[i]); colors.push(color.r*255,color.g*255,color.b*255);
      if (detail) { uv.push(coords[2*i] || 0, coords[2*i+1] || 0); types.push(type); }
      if (i>=2) indices.push(start,start+i-1,start+i);
    }
  }
  for (const s of styles) {
    const { outline:r, base, floor, levels, id, kind, rise } = s;
    const wood = kind === 'wood', shed = kind === 'shed', h = shed ? 2.35 : 3.3;
    const top = floor + levels*h + (detail ? 0 : rise*.45), palette = wood ? timber : stone;
    const wall = palette[Math.floor(random(id,3)*palette.length)];
    const roof = rise || shed ? metal[Math.floor(random(id,4)*metal.length)] : 0xb9b8b0;
    const raised = detail && s.support === 'pilotes';
    const bottom = raised ? floor-.14 : base;
    if (raised) face(r.map(a => point(a,bottom)),0x654334);
    for (let i=0;i<r.length;i++) {
      const a = r[i], b = r[(i+1)%r.length], w = length(a,b);
      if (!w) continue;
      const front = i === (s.front ?? 0), bays = Math.floor(w/3.2);
      const u = (Math.max(1,bays) | 1)/2, v = (bottom-floor)/h;
      const bare = !front && (s.side === 'bloque' || s.side === 'ladrillo');
      const type = (wood ? 1 : 3) + Number(front);
      // Las unidades de muro visto son metros. Las ventanas usan crujías y pisos.
      const pattern = s.opening === 'reja' || s.notice ? 1+s.grille : 0;
      const code = type + 8*pattern + (front && s.frontFinish === 'baldosa' ? 32 : 0) + (front && s.notice ? 64 : 0);
      face([point(a,bottom),point(a,top),point(b,top),point(b,bottom)],bare ? (s.side==='bloque'?0xa39f96:0xc46f50) : wall,
        bare ? (s.side==='bloque'?6:7) : shed || w<1.75 ? 0 : code,
        bare ? [0,v*h,0,levels*h,w,levels*h,w,v*h] : [-u,v,-u,levels,u,levels,u,v]);
      if (!detail) continue;
      const at = (t,y,d) => [a[0]+(b[0]-a[0])*t+(b[1]-a[1])*d/w, floor+y, a[1]+(b[1]-a[1])*t-(b[0]-a[0])*d/w];
      // Dos caras cruzadas por poste; comparten el lote de la fachada.
      function post(t,d,y,z,width,c) {
        const q = width/(2*w), e = width/2;
        face([at(t-q,y,d),at(t-q,z,d),at(t+q,z,d),at(t+q,y,d)],c);
        face([at(t,y,d-e),at(t,z,d-e),at(t,z,d+e),at(t,y,d+e)],c);
      }
      if (raised) for (let j=0;j<Math.ceil(w/4);j++) post((j*4+.13)/w,-.11,base-floor,-.12,.21,0x775642);
      if (s.rebar && w>3) {
        const y = levels*h;
        face([at(0,y,0),at(0,y+.26,0),at(1,y+.26,0),at(1,y,0)],0xc2baab);
        post(.26/w,-.19,y,y+.42,.36,0xa59c8e);
        for (const offset of [.15,.36]) post(offset/w,-.21,y,y+1.34,.045,0x633728);
      }
      if (!front) continue;
      function tank(t,d,y,r,height,c) {
        const rim = (i,z) => at(t+r*Math.cos(i*Math.PI/4)/w,z,d+r*Math.sin(i*Math.PI/4));
        const lid = [];
        for(let i=0;i<8;i++) {
          lid.push(rim(i,y+height));
          face([rim(i,y),rim(i,y+height),rim(i+1,y+height),rim(i+1,y)],c);
        }
        face(lid,0x17252c);
      }
      if (s.tank && w>5 && r.length===4) tank(.72,-1.5,levels*h,.73,1.34,0x254559);
      const porch = !s.signs.length && wood && w > 3 && w < 20 && s.clearance > 1.6;
      const drop = floor-s.ground;
      if (drop > .32 && w > 2 && !shed && s.clearance > (porch ? 2 : .55)) {
        const n = Math.min(9,Math.ceil(drop/.21)), step = Math.min(.3,(s.clearance-(porch ? 1.45 : .1))/n);
        const l = .5-.82/w, r = .5+.82/w;
        for (let j=0;j<n;j++) {
          const y = -j*drop/n, d = (porch ? 1.4 : 0)+step*j;
          face([at(l,y,d),at(l,y,d+step),at(r,y,d+step),at(r,y,d)],0xe3d9c4);
          face([at(l,y,d+step),at(l,base-floor,d+step),at(r,base-floor,d+step),at(r,y,d+step)],0xa39987);
          for (const t of [l,r]) face([at(t,y,d),at(t,base-floor,d),at(t,base-floor,d+step),at(t,y,d+step)],0x918573);
        }
      }
      if (kind === 'hotel' && w > 3) {
        const depth = Math.min(1.2,s.clearance*.74);
        if (depth > .3) {
          const accent = random(id,6) < .5 ? 0x1d939b : 0xe27955;
          // Shaded entry and projecting balcony bands distinguish hotel fronts.
          for (let level=1;level<=levels;level++) {
            const y = level*h-.1;
            face([at(.025,y,0),at(.025,y,depth),at(.975,y,depth),at(.975,y,0)],white);
            face([at(.025,y,depth),at(.025,y-.17,depth),at(.975,y-.17,depth),at(.975,y,depth)],accent);
            if (level<levels) {
              face([at(.025,y,depth),at(.025,y+.83,depth),at(.975,y+.83,depth),at(.975,y,depth)],0x458795);
              face([at(.025,y+.83,depth),at(.025,y+.92,depth),at(.975,y+.92,depth),at(.975,y+.83,depth)],white);
            }
          }
        }
      }
      if (s.signs.length || s.notice) {
        const l = Math.min(.47,3.2/w), y = shed ? 1.55 : 2.24;
        sign?.([at(.5-l,y,.14),at(.5-l,y+.76,.14),at(.5+l,y+.76,.14),at(.5+l,y,.14)],s.notice ? [s.notice] : s.signs,!!s.notice);
      } else if (porch) {
        const panel = (a,b,y,t,d,c) => face([at(a,y,d),at(a,t,d),at(b,t,d),at(b,y,d)],c);
        face([at(.03,2.9,0),at(.03,2.56,1.45),at(.97,2.56,1.45),at(.97,2.9,0)],roof,5,[0,0,0,1,w,1,w,0]);
        panel(.03,.97,2.43,2.56,1.45,white);
        face([at(.04,.06,0),at(.04,.06,1.4),at(.96,.06,1.4),at(.96,.06,0)],0xbb875c);
        panel(.04,.96,v*h,.06,1.4,0x998475);
        if (raised) {
          for (const t of [.07,.36,.64,.93]) post(t,1.28,base-floor,-.13,.18,0x755542);
          panel(.025,.975,2.4,2.51,1.48,0x637d88);
          post(.115,1.36,.71,2.5,.13,0xa7bcc3);
          tank(.115,1.08,.06,.32,.65,0x367589);
        }
        for (const t of [.04,.96]) face([at(t,v*h,0),at(t,.06,0),at(t,.06,1.4),at(t,v*h,1.4)],0x998475);
        for (const x of [.07,.93]) {
          panel(x-.075/w,x+.075/w,.06,2.6,1.32,white);
          face([at(x,.06,1.24),at(x,2.6,1.24),at(x,2.6,1.4),at(x,.06,1.4)],white);
        }
        for (const [l,r] of [[.07,.37],[.63,.93]]) {
          panel(l,r,.88,.98,1.32,white);
          for (let t=l+.055;t<r;t+=.065) panel(t,t+.05/w,.06,.88,1.32,white);
        }
      }
    }
    if (detail && rise) {
      const k = length(r[0],r[1]) < length(r[1],r[2]) ? 0 : 1;
      const [a,b,c,d] = [0,1,2,3].map(i => r[(i+k)%4]);
      const inset = random(id,5) < .5 ? .19 : 0;
      const m = mix(a,b,.5), n = mix(c,d,.5), p = point(mix(m,n,inset),top+rise), q = point(mix(n,m,inset),top+rise);
      const w = length(m,n), u = inset*w;
      for (const [l,t,f,g] of [[a,d,p,q],[c,b,q,p]]) {
        face([point(l,top),f,g,point(t,top)],roof,5,[0,0,u,1,w-u,1,w,0]);
      }
      for (const [l,t,f] of [[a,b,p],[c,d,q]]) face([point(l,top),f,point(t,top)],inset ? roof : wall,inset ? 5 : 0,[0,0,length(l,t)/2,1,length(l,t),0]);
    } else {
      const y = top;
      for (const tri of T.ShapeUtils.triangulateShape(r.map(p => new T.Vector2(...p)),[])) {
        face(tri.map(i => point(r[i],y)),roof);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(indices); g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
  if (detail) {
    g.setAttribute('uv',new T.Float16BufferAttribute(uv,2));
    g.setAttribute('surface',new T.Uint8BufferAttribute(types,1));
  }
  g.computeVertexNormals();
  g.setAttribute('normal',new T.Int8BufferAttribute(g.attributes.normal.array.map(n => 127*n),3,true));
  return g;
}