import * as T from 'three';

export const rotulo = (l) => l.nombre || l.red || l.formato.toLocaleUpperCase('es');
const simbolos = {
  templo: '∩',
  gasolinera: '⛽︎',
  estadio: '⚽︎',
  hospital: '✚',
  salud: '✚',
  farmacia: '✚',
  aeropuerto: '✈︎',
  terminal: '✈︎',
  escuela: 'ABC',
  universidad: 'U',
  colegio: 'ABC',
  jardín: 'ABC',
  biblioteca: 'LIB',
  teatro: '◉',
  cine: '▶',
  'centro cultural': 'ARTE',
  museo: '▥',
  paradero: 'BUS',
  andén: 'BUS',
  'estación de metro': 'M',
  'estación de tren': 'T',
  teleférico: '◇',
  tranvía: 'T',
};
export function color(l) {
  const costa = l.z < 530000;
  if (['farmacia', 'salud', 'hospital'].includes(l.formato)) return '#00665f';
  if (['templo', 'hotel', 'museo', 'hostal'].includes(l.formato)) return costa ? '#16476d' : '#50395b';
  if (l.tipo?.includes('=')) return '#153248';
  return costa ? '#06717e' : ['#944331', '#16575e', '#33478a'][Math.floor(l.x) % 3];
}
// Se usa el anillo recortado que consume la colisión, no la huella previa al retiro vial.
export function frente(l, ring) {
  const [px, pz] = l.puerta;
  let mejor = null;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i],
      [c, d] = ring[(i + 1) % ring.length];
    const longitud = Math.hypot(c - a, d - b);
    if (longitud < 1.5) continue;
    const u = (c - a) / longitud,
      v = (d - b) / longitud;
    const ancho = Math.min(4, longitud - 0.05, Math.sqrt(l.area) * 0.47);
    const k = Math.min(longitud - ancho / 2, Math.max(ancho / 2, (px - a) * u + (pz - b) * v));
    const x = a + k * u,
      z = b + k * v;
    const distancia = Math.hypot(px - x, pz - z);
    if (distancia > 6 || (mejor && mejor.distancia <= distancia)) continue;
    const lado = (px - x) * v - (pz - z) * u > 0 ? 1 : -1;
    mejor = {
      x: x + lado * v * 1.2,
      z: z - lado * u * 1.2,
      yaw: Math.atan2(lado * v, -lado * u),
      ancho,
      distancia,
    };
  }
  return mejor;
}

// Una sola selección para el lote de dibujo, el botón y la transición de entrada.
export function visibles(filas, casas, p) {
  const lista=[];
  for(const l of filas) {
    if(l.centro||l.soloBusqueda||['cerrado','revisar'].includes(l.estado))continue;
    const [x,z]=l.puerta??[l.x,l.z];
    const ring=casas.get(l.edificio);
    const cara=l.puerta&&ring&&frente(l,ring);
    if(l.puerta&&!cara)continue;
    if(!cara && !l.tipo?.includes('=') && !['library','theatre','cinema','arts_centre','marketplace','aerodrome','terminal'].includes(l.tipo))continue;
    lista.push({...l,frente:cara,ring,d:Math.hypot(x-p.x,z-p.z)});
  }
  lista.sort((a,b)=>a.d-b.d||Number(!!b.nombre)-Number(!!a.nombre)||a.id.localeCompare(b.id));
  const vistos=new Set();
  return lista.filter(l=>{
    const clave=l.edificio||l.id;
    if(vistos.has(clave))return false;
    vistos.add(clave);return true;
  }).slice(0,32);
}

// Un atlas y una sola malla para todas las puertas del barrio.
export function fachadas(ctx, lista) {
  const { world, player: p, origen: o } = ctx;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const g = canvas.getContext('2d'),
    puntos = [],
    uv = [];
  for (const [i, l] of lista.slice(0, 32).entries()) {
    const cara = l.frente;
    const [px, pz, rumbo] = l.puerta ?? [l.x, l.z];
    const { x, z, yaw, ancho } = cara ?? {
      x: px,
      z: pz,
      yaw: rumbo ?? Math.atan2(p.x - px, p.z - pz),
      ancho: 2.7,
    };
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw),
      h = world.space.ground(x, z);
    if (!Number.isFinite(h)) continue;
    const puerta = !!cara;
    const a = (i % 2) * 512,
      b = Math.floor(i / 2) * 64;
    g.fillStyle = color(l);
    g.fillRect(a, b, 512, 64);
    g.fillStyle = '#193747';
    g.fillRect(a + 1, b + 1, 7, 7);
    g.fillStyle = '#ffe095';
    g.fillRect(a, b + 58, 512, 6);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = 'bold 32px system-ui';
    g.fillText(simbolos[l.formato] ?? '◆', a + 44, b + 29, 74);
    g.fillStyle = 'white';
    g.font = 'bold 40px ' + (['templo', 'museo'].includes(l.formato) ? 'serif' : 'system-ui');
    g.fillText(rotulo(l), a + 292, b + 27, 402);
    function plano(w, y, alto, distancia, u0, v0, u1, v1) {
      for (const [s, t] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ]) {
        const r = (s - 0.5) * w;
        puntos.push(x - o.x + r * dz + dx * distancia, h + y + alto * t, z - o.z - r * dx + dz * distancia);
        uv.push((a + u0 + (u1 - u0) * s) / 1024, 1 - (b + v1 + (v0 - v1) * t) / 1024);
      }
    }
    if (puerta) {
      plano(1.44, -0.14, 2.48, -0.99, 2, 2, 5, 5);
      plano(0.06, 0.03, 2.24, -0.96, 2, 59, 4, 61);
      plano(1.16, 1.05, 0.055, -0.96, 2, 59, 4, 61);
      if (l.formato === 'templo') {
        plano(0.8, 2.89, 0.48, -0.96, 2, 2, 5, 5);
        plano(1.1, 3.37, 0.09, -0.96, 2, 59, 4, 61);
      }
      if (l.formato === 'gasolinera' || l.formato === 'estadio') {
        plano(ancho, 2.95, 0.12, -0.96, 2, 59, 4, 61);
        plano(ancho, 0.31, 0.21, -0.96, 2, 59, 4, 61);
      }
      for (const lado of [-1, 1]) {
        const r = lado * 0.55;
        for (const [s, t] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ]) {
          puntos.push(
            x - o.x + (r + s * 0.05) * dz - dx * 0.97,
            h + t * 2.25,
            z - o.z - (r + s * 0.05) * dx - dz * 0.97,
          );
          uv.push((a + 3) / 1024, 1 - (b + 60) / 1024);
        }
      }
    } else plano(0.08, 0, 2.35, 0, 1, 1, 4, 4);
    plano(ancho, 2.31, 0.58, puerta ? -0.92 : 0, 1, 1, 511, 63);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(puntos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  return new T.Mesh(geo, new T.MeshBasicMaterial({ map, side: T.DoubleSide }));
}
