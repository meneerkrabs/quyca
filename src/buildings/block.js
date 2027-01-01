import * as T from 'three';
import { sections, drape } from '../roads/geometry.js';
import { distance2, foundation, random } from './style.js';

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
  const fixed = new Set(), nodes = new Set();
  for (const road of roads) for (const p of road.line) {
    const k = p.join();
    if (nodes.has(k)) fixed.add(k);
    nodes.add(k);
  }
  for (const {line,width,kind} of roads) {
    if (width < 3 || width > 10) continue;
    const rows = sections(line,fixed,false);
    for (let i = 1; i < rows.length; i++) {
      const l = rows[i-1], r = rows[i];
      const a = l.p, b = r.p, n = Math.ceil(length(a,b)/6);
      // La cápsula incluye el inglete de ambas secciones y las tapas de los cruces.
      const radius = width/2*Math.max(1,Math.hypot(l.nx,l.nz),Math.hypot(r.nx,r.nz));
      const segment = {a,b,width,radius,kind};
      let last;
      for (let j = 0; j <= n; j++) {
        const p = mix(a,b,j/(n || 1)), k = key(...p);
        if (!grid.has(k)) grid.set(k,[]);
        if (k !== last) grid.get(k).push(segment);
        last = k;
      }
    }
  }
  for (const s of styles) {
    let street, nearest, best = Infinity;
    const k = key(s.x,s.z);
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      for (const seg of grid.get(k+i*1000+j) || []) {
        const {a,b} = seg, dx = b[0]-a[0], dz = b[1]-a[1];
        const t = ((s.x-a[0])*dx+(s.z-a[1])*dz)/(dx*dx+dz*dz || 1);
        const f = Math.max(0,Math.min(1,t)), x = a[0]+dx*f, z = a[1]+dz*f;
        const d = (x-s.x)**2+(z-s.z)**2;
        if (d < best) { street = [x,z]; best = d; nearest = seg; }
      }
    }
    // Solo un contorno sin despejar que realmente corta una calzada recta.
    // Recortar contra el borde, nunca comprimir un edificio ya despejado.
    if (nearest && best>0 && best<(s.radius+nearest.width/2)**2 && !/^(footway|pedestrian|track|path)$/.test(nearest.kind)) {
      const {a,b,width} = nearest, w = length(a,b);
      const nx = (b[1]-a[1])/w, nz = (a[0]-b[0])/w;
      const side = Math.sign((s.x-a[0])*nx+(s.z-a[1])*nz);
      if (s.outline.some(p => distance2(...p,a,b)<(width/2-.35)**2)) {
        const clip = s.outline.map(([x,z]) => {
          const gap = Math.max(0,width/2+.1-side*((x-a[0])*nx+(z-a[1])*nz));
          return [x+side*nx*gap,z+side*nz*gap];
        });
        if (new Set(clip.map(p=>p.join())).size===clip.length) {
          s.outline = clip;
          if (height) Object.assign(s,foundation(clip,height,step));
        }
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
      s.clearance = 4;
      const half = length(a,b)/2, span = Math.ceil((half+18)/40), cell = key(...mid);
      for (let i=-span;i<=span;i++) for (let j=-span;j<=span;j++) {
        for (const {a:c,b:d,radius} of grid.get(cell+i*1000+j) || []) {
          if (distance2(mid[0],mid[1],c,d)>(half+radius+s.clearance)**2) continue;
          const dist = Math.min(distance2(a[0],a[1],c,d),distance2(b[0],b[1],c,d),
            distance2(c[0],c[1],a,b),distance2(d[0],d[1],a,b));
          s.clearance = Math.min(s.clearance, Math.sqrt(dist)-radius-.08);
        }
      }
      if (s.notice && (s.clearance<.2 || s.clearance>=4 || length(a,b)<3)) {
        delete s.notice;
        s.opening = 'reja';
      }
      s.ground = height(...mid);
    }
  }
}

export function makeBlock(styles, detail, sign, height) {
  const pos = [], colors = [], indices = [], uv = [], types = [], normals = [];
  const cache = new Map(), color = new T.Color(), normal = new T.Vector3(), edge = new T.Vector3(), origin = new T.Vector3();
  function face(points, tint, type = 0, coords = []) {
    const start = pos.length/3;
    let rgb = cache.get(tint);
    if (!rgb) {
      color.setHex(tint);
      rgb = [color.r*255,color.g*255,color.b*255];
      cache.set(tint,rgb);
    }
    // Las caras planas no comparten vértices. Una normal por cara, sin búfer flotante intermedio.
    origin.fromArray(points[0]);
    normal.fromArray(points[1]).sub(origin).cross(edge.fromArray(points[2]).sub(origin)).normalize().multiplyScalar(127);
    for (let i=0;i<points.length;i++) {
      const p = points[i];
      pos.push(p[0],p[1],p[2]); colors.push(rgb[0],rgb[1],rgb[2]);
      normals.push(normal.x,normal.y,normal.z);
      if (detail) { uv.push(coords[2*i] || 0, coords[2*i+1] || 0); types.push(type); }
      if (i>=2) indices.push(start,start+i-1,start+i);
    }
  }
  for (const s of styles) {
    const { outline:r, base, floor, levels, id, kind, rise } = s;
    const wood = kind === 'wood', shed = kind === 'shed', h = shed ? 2.35 : 3.3;
    const top = floor + levels*h + (detail ? 0 : rise*.45), palette = wood ? timber : stone;
    const wall = palette[Math.floor(random(id,3)*palette.length)];
    const roof = s.roof==='zinc' ? metal[Math.floor(random(id,4)*metal.length)] : 0xb9b8b0;
    const raised = detail && s.support === 'pilotes';
    const bottom = raised ? floor-.14 : base;
    if (raised) face(r.map(a => point(a,bottom)),0x654334);
    for (let i=0;i<r.length;i++) {
      const a = r[i], b = r[(i+1)%r.length], w = length(a,b);
      if (!w) continue;
      const front = i === (s.front ?? 0);
      const u = (Math.max(1,Math.floor(w/2.65)) | 1)/2, v = (bottom-floor)/h;
      const bare = !front && (s.side === 'bloque' || s.side === 'ladrillo');
      const type = (wood ? 1 : 3) + Number(front);
      // Las unidades de muro visto son metros. Las ventanas usan crujías y pisos.
      const pattern = s.opening === 'reja' || s.notice ? 1+s.grille : 0;
      const code = type + 8*pattern + (front && s.frontFinish === 'baldosa' ? 32 : 0) + (front && s.notice ? 64 : 0)
        + (s.addition==='segundo' ? 128 : 0);
      let l = a, right = b;
      if (detail && !front && w>5 && (s.addition==='bloque' || s.addition==='zinc')) {
        // La pieza ocupa el último tercio del volumen, no amplía la colisión.
        const last = i === (s.front+1)%r.length;
        const cut = mix(a,b,last?.66:.34), p = last ? cut : a, q = last ? b : cut;
        const zinc = s.addition==='zinc';
        face([point(p,bottom),point(p,top),point(q,top),point(q,bottom)],zinc ? 0x98acac : 0xaba499,
          zinc ? 5 : 6,[0,v*h,0,levels*h,w*.34,levels*h,w*.34,v*h]);
        if (last) right=cut; else l=cut;
      }
      face([point(l,bottom),point(l,top),point(right,top),point(right,bottom)],bare ? (s.side==='bloque'?0xa39f96:0xc46f50) : wall,
        bare ? (s.side==='bloque'?6:7) : shed || w<1.75 ? 0 : code,
        bare ? [0,v*h,0,levels*h,w,levels*h,w,v*h] : [-u,v,-u,levels,u,levels,u,v]);
      const at = (t,y,d) => [a[0]+(b[0]-a[0])*t+(b[1]-a[1])*d/w, floor+y, a[1]+(b[1]-a[1])*t-(b[0]-a[0])*d/w];
      if (sign && front && (s.signs.length || s.notice)) {
        const l = Math.min(.47,3.2/w), y = shed ? 1.55 : 2.24;
        sign?.([at(.5-l,y,.14),at(.5-l,y+.76,.14),at(.5+l,y+.76,.14),at(.5+l,y,.14)],s.notice ? [s.notice] : s.signs,!!s.notice);
      }
      if (!detail) continue;
      // Dos caras cruzadas por poste; comparten el lote de la fachada.
      function post(t,d,y,z,width,c) {
        const q = width/(2*w), e = width/2;
        face([at(t-q,y,d),at(t-q,z,d),at(t+q,z,d),at(t+q,y,d)],c);
        face([at(t,y,d-e),at(t,z,d-e),at(t,z,d+e),at(t,y,d+e)],c);
      }
      if (raised) for (let j=0;j<Math.ceil(w/4);j++) post(.03+.94*j/Math.ceil(w/4),-.11,base-floor,-.12,.21,0x775642);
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
      if (s.tank && w>5 && r.length===4 && s.area/w>3) tank(.72,-1.5,levels*h,.73,1.34,0x254559);
      const porch = !s.signs.length && wood && w > 3.8 && w < 20 && s.clearance > 2.05;
      const drop = floor-s.ground;
      if (drop > .32 && w > 2 && !shed && s.clearance > (porch ? 2 : .36)) {
        const n = Math.min(9,Math.ceil(drop/.21)), step = Math.min(.3,(s.clearance-(porch ? 1.45 : .1))/n);
        const l = .5-.82/w, r = .5+.82/w;
        for (let j=0;j<n;j++) {
          const y = -j*drop/n, d = (porch ? 1.4 : 0)+step*j;
          face([at(l,y,d),at(l,y,d+step),at(r,y,d+step),at(r,y,d)],0xe3d9c4);
          face([at(l,y,d+step),at(l,base-floor,d+step),at(r,base-floor,d+step),at(r,y,d+step)],0xa39987);
          for (const t of [l,r]) face([at(t,y,d),at(t,base-floor,d),at(t,base-floor,d+step),at(t,y,d+step)],0x918573);
        }
      }
      const panel = (a,b,y,t,d,c) => face([at(a,y,d),at(a,t,d),at(b,t,d),at(b,y,d)],c);
      if (height && !s.signs.length && !shed && w>3 && s.clearance>.45) {
        const depth = Math.min(3.8,s.clearance), half = (s.notice ? 1.45 : 1)/w;
        const suelo = (t,d) => {
          const [x,,z] = at(t,0,d);
          return [x,z];
        };
        // La entrada sigue los triángulos del terreno, incluso en ladera.
        drape([suelo(.5-half,0),suelo(.5-half,depth),suelo(.5+half,depth),suelo(.5+half,0)],32,poly => {
          face(poly.map(p=>point(p,height(...p)+.047)),s.notice ? 0xcfad87 : 0xc6b99f);
        });
        if (s.yard && depth>1.5 && w>6 && w<16) {
          const d = depth-.09;
          for (const [l,r] of [[.03,.5-half],[.5+half,.97]]) {
            const y = height(...suelo((l+r)/2,d))-floor;
            panel(l,r,y-.4,y+.27,d,wall);
            panel(l,r,y+1,y+1.08,d,0x324747);
            for (let j=0;j<=8;j++) {
              const t = l+(r-l)*j/8;
              panel(t-.026/w,t+.026/w,y+.27,y+1,d,0x324747);
            }
          }
        }
      }
      if (!s.notice && s.clearance>.32 && w>4) {
        if (s.detail==='contador') {
          panel(.85,.85+.3/w,1.22,1.65,.047,0x555e63);
          panel(.85+.04/w,.85+.26/w,1.36,1.61,.058,0xd5d7bc);
          panel(.85+.14/w,.85+.17/w,1.65,2.88,.025,0x51585c);
        } else if (s.detail==='aire') {
          const t = .06+.83/w;
          panel(.06,t,2.48,2.96,.29,0xe8e6d7);
          for (const x of [.06,t]) face([at(x,2.48,0),at(x,2.96,0),at(x,2.96,.29),at(x,2.48,.29)],0xbab9b0);
          for (const y of [2.48,2.96]) face([at(.06,y,0),at(t,y,0),at(t,y,.29),at(.06,y,.29)],0xc4c5c1);
          for (const y of [2.58,2.68,2.78]) panel(.06+.1/w,t-.1/w,y,y+.044,.3,0x58686b);
        } else if (s.detail==='ropa') {
          panel(.1,.9,3.85,3.88,.25,0x564032);
          for (const t of [.1,.9]) face([at(t,3.84,0),at(t,3.9,0),at(t,3.9,.25),at(t,3.84,.25)],0x564032);
          for (let j=0;j<4;j++) panel(.14+j*.69/w,.14+(j*.69+.57)/w,3.08+.17*(j%2),3.86,.26,[white,0xe89777,0x387499,0xffd562][j]);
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
      if (porch) {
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
        const zinc = detail && s.roof==='zinc';
        face(tri.map(i => point(r[i],y)),roof,zinc ? 5 : 0,
          zinc ? tri.flatMap(i => [r[i][0]-s.x,(r[i][1]-s.z)/s.radius*.5+.5]) : []);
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
  g.setAttribute('normal',new T.Int8BufferAttribute(normals,3,true));
  return g;
}