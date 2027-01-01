import { shops, restaurant } from '../interiors/rules.js';
import { plaza } from '../interiors/plaza.js';
import { hotels } from '../interiors/stay.js';
import { inside } from '../world.js';

export const centro = (x, z) => z < -3700 && x > 600;
export function random(id, salt = 0) {
  let n = Math.imul(id + 31, 1597334677) ^ Math.imul(salt, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

export function distance2(x, z, [a,b], [c,d]) {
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

// Probabilidades de diseño, no atributos catastrales.
export const regiones = {
  'san-andres': {
    centro: { concreto: .88, tienda: .23 },
    isla: { concreto: .38, tienda: .09 },
    avisos: ['Tienda La Esquina', 'Frutas del Sol', 'Pan de Coco', 'Tienda Dos Velas',
      'Se arreglan bicicletas', 'Víveres La Ola', 'Bazar Tres Palmas', 'Jugos del Patio'],
  },
};

function finishes(s, region) {
  const { id, x, z, kind, area, levels, outline } = s;
  const zone = centro(x,z) ? region.centro : region.isla;
  const home = !s.signs.length && (kind === 'wood' || kind === 'concrete');
  const wood = kind === 'wood', slab = home && !wood && !s.rise;
  const shop = home && !wood && area > 18 && area<225 && levels<=2 && random(id,8) < zone.tienda;
  const raised = home && wood && outline.length === 4 && s.floor-s.base < 2.8 && random(id,9) < .42;
  s.support = raised ? 'pilotes' : 'base';
  if (raised) s.floor += .38 + random(id,10)*.36;
  s.frontFinish = wood ? 'madera' : home && random(id,11)<.36 ? 'baldosa' : 'pintura';
  s.side = home && !wood && random(id,7)<.8 ? (random(id,10)<.68 ? 'bloque' : 'ladrillo') : s.frontFinish;
  s.roof = s.rise || wood || kind === 'shed' ? 'zinc' : 'placa';
  s.opening = shop ? 'cortina' : home && (!wood || random(id,11)<.45) ? 'reja' : 'marco';
  s.grille = Math.floor(random(id,13)*3);
  s.addition = home && levels===2 && !wood && random(id,15)<.45 ? 'segundo'
    : home && wood && area>36 && random(id,15)<.34 ? (random(id,16)<.5 ? 'zinc' : 'bloque') : null;
  s.yard = home && !shop && !wood && random(id,18)<.27;
  s.detail = !home ? null : random(id,19)<.18 ? 'contador' : !wood && random(id,20)<.24 ? 'aire'
    : levels>1 && random(id,21)<.23 ? 'ropa' : null;
  s.rebar = slab && levels <= 2 && random(id,12)<.36;
  s.tank = slab && area>36 && random(id,10)<.52;
  if (shop) s.notice = region.avisos[Math.floor(random(id,14)*region.avisos.length)];
}

export function describeBuildings({ buildings, places, height, STEP }) {
  const region = regiones['san-andres'];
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
    const kind = shed ? 'shed' : floors > 2 || area > 240 || random(id,1) < (urban ? region.centro : region.isla).concreto ? 'concrete' : 'wood';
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
    const local = p.id===plaza.id ? plaza : shops.find(t=>t.id===p.id) || hotels.find(t=>t.id===p.id);
    if (local) {
      nearest.entrance = p.id;
      nearest.puerta = local.puerta;
    }
    if (nearest.kind !== 'shed' && p.kind === 'tourism=hotel') { nearest.kind = 'hotel'; nearest.rise = 0; }
    if (nearest.kind !== 'shed' && p.kind === 'amenity=place_of_worship') nearest.kind = 'church';
  }
  if (restaurant) {
    const [x,z]=restaurant.puerta;
    const local=styles.find(s=>!s.entrance && Math.hypot(s.x-x,s.z-z)<10 &&
      s.outline.some((a,i)=>distance2(x,z,a,s.outline[(i+1)%s.outline.length])<.001));
    if (local) { local.entrance=restaurant.id; local.puerta=restaurant.puerta; }
  }
  for (const s of styles) finishes(s,region);
  // Resolver los avisos antes de dividir el mapa en lotes. El orden de llegada no influye.
  const locales = styles.filter(s=>s.notice).sort((a,b)=>a.id-b.id);
  for (let i=0;i<locales.length;i++) {
    const s = locales[i], inicio = region.avisos.indexOf(s.notice);
    const usados = new Set();
    for (let j=0;j<i;j++) {
      const t = locales[j];
      if ((s.x-t.x)**2+(s.z-t.z)**2 < 35**2) usados.add(t.notice);
    }
    for (let k=1;k<region.avisos.length && usados.has(s.notice);k++) {
      s.notice = region.avisos[(inicio+k)%region.avisos.length];
    }
    if (usados.has(s.notice)) {
      delete s.notice;
      s.opening = 'reja';
    }
  }
  return styles;
}
