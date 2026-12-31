import { inside } from '../world.js';

export const centro = (x, z) => z < -3700 && x > 600;
export function random(id, salt = 0) {
  let n = Math.imul(id + 31, 1597334677) ^ Math.imul(salt, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

function distance2(x, z, [a,b], [c,d]) {
  const u = c-a, v = d-b;
  const t = Math.max(0, Math.min(1, ((x-a)*u + (z-b)*v) / (u*u + v*v || 1)));
  return (x-a-u*t)**2 + (z-b-v*t)**2;
}

// A linear terrain triangle can have extrema only on a vertex or where a
// footprint edge crosses a grid line (including the x+z diagonal).
export function foundation(ring, height, step = 32) {
  let lo = Infinity, hi = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  function sample(x,z) {
    const h = height(x,z);
    lo = Math.min(lo,h); hi = Math.max(hi,h);
  }
  for (let i=0;i<ring.length;i++) {
    const [x,z] = ring[i], [u,v] = ring[(i+1)%ring.length];
    minX = Math.min(x,minX); maxX = Math.max(x,maxX);
    minZ = Math.min(z,minZ); maxZ = Math.max(z,maxZ);
    sample(x,z);
    for (const [a,b] of [[x,u],[z,v],[x+z,u+v]]) {
      for (let k = (Math.floor(Math.min(a,b)/step)+1)*step;k<Math.max(a,b);k+=step) {
        const t = (k-a)/(b-a);
        sample(x+(u-x)*t,z+(v-z)*t);
      }
    }
  }
  for (let x=Math.ceil(minX/step)*step;x<maxX;x+=step) {
    for (let z=Math.ceil(minZ/step)*step;z<maxZ;z+=step) if (inside(x,z,ring)) sample(x,z);
  }
  return { base:lo-.6, floor:hi+.15 };
}

export function describeBuildings({ buildings, places, height, STEP }) {
  const styles = buildings.map(({ id, ring, levels }) => {
    let x = 0, z = 0, area = 0, radius = 0;
    for (let i = 0; i < ring.length; i++) {
      const [a,b] = ring[i], [c,d] = ring[(i+1)%ring.length];
      x += a; z += b; area += a*d-b*c;
    }
    x /= ring.length; z /= ring.length;
    for (const [a,b] of ring) radius = Math.max(radius, Math.hypot(a-x,b-z));
    const outline = area < 0 ? ring.slice().reverse() : ring;
    area = Math.abs(area)/2;
    const urban = centro(x,z), shed = area < 12;
    const floors = levels || (area >= 35 && random(id) < (urban ? .38 : .14) ? 2 : 1);
    const kind = shed ? 'shed' : floors > 2 || area > 240 || random(id,1) < (urban ? .88 : .14) ? 'concrete' : 'wood';
    const rise = !shed && floors <= 2 && outline.length === 4 && area < 300 && (kind === 'wood' || random(id,2) < .28)
      ? Math.min(2.4,Math.sqrt(area)*.17) : 0;
    return { id, x, z, radius, outline, area, levels: floors, kind, signs: [], ...foundation(ring,height,STEP), rise };
  });
  for (const p of places) {
    if (!p.name || !/^(shop=|tourism=(hotel|hostel|guest_house)|amenity=(restaurant|cafe|bar|fast_food|place_of_worship))/.test(p.kind)) continue;
    let nearest, best = Infinity;
    for (const s of styles) {
      if (Math.max(Math.abs(p.x-s.x),Math.abs(p.z-s.z)) > s.radius + Math.sqrt(best)) continue;
      const ring = s.outline;
      const d = inside(p.x,p.z,ring) ? 0 : Math.min(...ring.map((a,i) => distance2(p.x,p.z,a,ring[(i+1)%ring.length])));
      if (d < best) { nearest = s; best = d; }
      if (!best) break;
    }
    if (!nearest) continue;
    nearest.signs.push(p.name);
    if (nearest.kind !== 'shed' && p.kind === 'tourism=hotel') { nearest.kind = 'hotel'; nearest.rise = 0; }
    if (nearest.kind !== 'shed' && p.kind === 'amenity=place_of_worship') nearest.kind = 'church';
  }
  return styles;
}