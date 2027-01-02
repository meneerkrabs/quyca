import { mobiliario } from './obstaculos.js';
import { aviso } from '../combustible/red.js';
import { materiales } from './materiales.js';
import * as T from 'three';
import { volumen, semilla } from './volumen.js';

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
  return (costa ? ['#06717e', '#743942', '#2c4862'] : ['#944331', '#16575e', '#33478a'])[semilla(l.id) % 3];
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
    const ancho = Math.min(l.formato ? 10 : 4, longitud - 0.05, Math.sqrt(l.area) * 0.94);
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
  const lista = [];
  for (const l of filas) {
    if (l.centro || l.soloBusqueda || ['cerrado', 'revisar'].includes(l.estado)) continue;
    const [x, z] = l.puerta ?? [l.x, l.z];
    const ring = casas.get(l.edificio);
    const cara = l.puerta && ring && frente(l, ring);
    if (l.puerta && !cara) continue;
    if (
      !cara &&
      !l.tipo?.includes('=') &&
      !['library', 'theatre', 'cinema', 'arts_centre', 'marketplace', 'aerodrome', 'terminal'].includes(
        l.tipo,
      )
    )
      continue;
    lista.push({ ...l, frente: cara, ring, d: Math.hypot(x - p.x, z - p.z) });
  }
  lista.sort((a, b) => a.d - b.d || Number(!!b.nombre) - Number(!!a.nombre) || a.id.localeCompare(b.id));
  const vistos = new Set();
  return lista
    .filter((l) => {
      const clave = l.edificio || l.id;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    })
    .slice(0, 32);
}

export function lineas(texto) {
  const letras = Array.from(texto);
  if (letras.length <= 18) return [texto];
  const centro = Math.floor(letras.length / 2);
  let corte = centro;
  for (let i = 0; i < Math.ceil(centro / 2); i++) {
    if (letras[centro + i] === ' ') {
      corte = centro + i;
      break;
    }
    if (letras[centro - i] === ' ') {
      corte = centro - i;
      break;
    }
  }
  return [letras.slice(0, corte).join(''), letras.slice(corte).join('')];
}
export function texto(g, nombre, fuente, a, b) {
  const partes = lineas(nombre),
    tam = partes.length === 1 ? 36 : 21;
  g.font = 'bold ' + tam + 'px ' + fuente;
  partes.forEach((linea, j) => g.fillText(linea, a + 292, b + (partes.length === 1 ? 29 : 15 + j * 26), 399));
}
// Una instancia por árbol visible. Los descartados sobre vías siguen en el mapa físico.
export function despejar(bloques, lista) {
  for (const b of bloques) {
    const matrices = b.meshArboles?.instanceMatrix;
    if (!b.datos?.visibles || !matrices) continue;
    let cambio = false;
    b.datos.visibles.forEach((id, i) => {
      const t = b.datos.trees[id];
      const oculto = lista.some(({ frente: c }) => {
        if (!c) return false;
        const x = t.x - c.x,
          z = t.z - c.z,
          u = Math.cos(c.yaw),
          v = Math.sin(c.yaw),
          d = x * v + z * u;
        return d >= -2 && d <= 8 && Math.abs(x * u - z * v) < Math.max(2.3, c.ancho / 2) + 2.17;
      });
      if (oculto === !!t.oculto) return;
      const k = i * 16;
      if (oculto) {
        t.matriz = matrices.array.slice(k, k + 16);
        matrices.array.fill(0, k, k + 16);
      } else {
        matrices.array.set(t.matriz, k);
        delete t.matriz;
      }
      t.oculto = oculto;
      cambio = true;
    });
    if (cambio) matrices.needsUpdate = true;
  }
}
export function isla({ x, z, yaw, ancho }, espacio, h) {
  if (ancho < 3.6) return false;
  ancho = Math.min(ancho, 5.2);
  for (let a = -ancho / 2 - 0.4; a < ancho / 2 + 0.5; a += 0.3)
    for (let d = 0.38; d < 3.45; d += 0.25) {
      const X = x + a * Math.cos(yaw) + d * Math.sin(yaw),
        Z = z - a * Math.sin(yaw) + d * Math.cos(yaw);
      if (
        espacio.at(X, Z) ||
        !espacio.free({ x: X, z: Z, yaw, vehicle: 'voet' }) ||
        Math.abs(espacio.ground(X, Z) - h) > 0.38
      )
        return false;
    }
  return true;
}
// Un atlas y una sola malla para todas las puertas del barrio.
export function fachadas(ctx, lista) {
  const { world, player: p, origen: o } = ctx;
  const muebles = mobiliario();
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  const g = canvas.getContext('2d'),
    edificios = [],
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
    const fuente = ['templo', 'museo'].includes(l.formato)
      ? 'serif'
      : ['system-ui', 'Georgia', 'Verdana', 'monospace'][semilla(l.id) % 4];
    texto(g, rotulo(l), fuente, a, b);
    function plano(w, y, alto, distancia, u0, v0, u1, v1, centro = 0) {
      muebles.agregar(l.formato, x + centro * dz + dx * distancia, z - centro * dx + dz * distancia, yaw, w, 0.08, y);
      for (const [s, t] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ]) {
        const r = (s - 0.5) * w + centro;
        puntos.push(x - o.x + r * dz + dx * distancia, h + y + alto * t, z - o.z - r * dx + dz * distancia);
        uv.push((a + u0 + (u1 - u0) * s) / 1024, 1 - (b + v1 + (v0 - v1) * t) / 2048);
      }
    }
    if (puerta) {
      if (l.formato === 'gasolinera') l.isla = !l.surtidorExterior && isla(cara, world.space, h);
      edificios.push({ l, h });
      const y = l.formato === 'templo' ? 4.57 : l.isla ? 3.68 : 2.86;
      if (['templo', 'museo'].includes(l.formato) && ancho < 4.5) {
        // El poste queda al lado del paso y el tablero vuelve sobre el vano para no
        // atravesar una medianera en una parcela estrecha.
        const poste = Math.min(1.28, Math.max(0.92, ancho * 0.46));
        plano(0.095, 0, 2.85, -0.52, 1, 1, 6, 6, poste);
        plano(3.04, 2.74, 0.69, -0.49, 1, 1, 511, 63);
      } else plano(ancho, y, 0.76, l.isla ? 2.19 : -0.45, 1, 1, 511, 63);
      const mensaje = {
        hospital: 'URGENCIAS',
        gasolinera: l.formato==='gasolinera' ? aviso(l.id) : '',
        supermercado: 'CARGUE',
        hipermercado: 'CARGUE',
        escuela: 'PATIO',
      }[l.formato];
      if (mensaje || ['hostal', 'hotel'].includes(l.formato)) {
        // Una franja del atlas en la mitad inferior de la textura.
        const x0 = (i % 8) * 128,
          y0 = 1024 + Math.floor(i / 8) * 240;
        const vertical = !mensaje;
        g.fillStyle = l.formato === 'hospital' ? '#a13030' : '#193747';
        g.fillRect(x0, y0, 128, 240);
        g.fillStyle = 'white';
        g.font = 'bold 35px system-ui';
        if (vertical)
          [...l.formato.toUpperCase()].forEach((c, j) => g.fillText(c, x0 + 64, y0 + 20 + 39 * j));
        else
          mensaje
            .split(' ')
            .filter(Boolean)
            .forEach((c, j) => g.fillText(c, x0 + 64, y0 + 42 + 62 * j, 120));
        plano(
          Math.min(ancho * 0.25, vertical ? 0.74 : 1.16),
          vertical ? 3.45 : 0.47,
          vertical ? 3.18 : 1.69,
          -0.75,
          x0 - a + 1,
          y0 - b + 1,
          x0 - a + 127,
          y0 - b + 239,
          ancho * 0.35,
        );
      }
    } else {
      plano(0.08, 0, 2.35, 0, 1, 1, 4, 4);
      plano(ancho, 2.31, 0.58, 0, 1, 1, 511, 63);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(puntos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const grupo = new T.Group();
  grupo.add(new T.Mesh(geo, materiales.rotulo(map)));
  if (edificios.length) grupo.add(volumen(edificios, o, muebles));
  grupo.userData.muebles = muebles;
  return grupo;
}
