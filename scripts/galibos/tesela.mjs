// Lector mínimo de las teselas QTS1 del mapa v2026-12-30 (docs/TESELAS.md):
// alturas, nombres y la sección 2 de vías con sus identificadores de OpenStreetMap.
// Reproduce el formato de `src/teselas.js` y `src/continente/datos.js` del juego
// porque esta rama todavía no los incluye. Solo lectura.
const SECCIONES = ['alturas', 'nombres', 'vias', 'edificios', 'lugares', 'zonas', 'arboles', 'costa'];
const CABECERA = 104, CELDAS = 360;
const MARCO = { lon0: -81.9, lat0: 13.5, KX: 110585.9, KZ: 111195.1 };
const TIPOS = 'trunk primary secondary tertiary unclassified residential living_street service track pedestrian footway path cycleway steps runway taxiway'.split(' ');

export function cabecera(buffer) {
  const v = new DataView(buffer);
  if (v.getUint32(0) !== 0x51545331 || v.getUint16(4, true) !== 2) throw Error('Cabecera QTS1 no válida');
  const ix = v.getInt32(8, true), iz = v.getInt32(12, true), flags = v.getUint8(32);
  const X0 = (ix + 819) * 1105859 / 100, Z0 = (134 - iz) * 1111951 / 100;
  let inicio = CABECERA;
  const tabla = SECCIONES.map((_, i) => {
    const crudo = v.getUint32(40 + 8 * i, true), bytes = v.getUint32(44 + 8 * i, true);
    const e = { inicio, bytes, crudo };
    inicio += bytes;
    return e;
  });
  if (inicio !== buffer.byteLength) throw Error('Longitud QTS1 inconsistente');
  return { tabla, ix, iz, X0, Z0, nx: CELDAS, nz: CELDAS, dx: MARCO.KX / 3600, dz: MARCO.KZ / 3600, flags };
}

async function inflar(buffer, { inicio, bytes, crudo }) {
  const salida = new Uint8Array(crudo);
  if (!bytes) return salida;
  const flujo = new Blob([new Uint8Array(buffer, inicio, bytes)]).stream().pipeThrough(new DecompressionStream('deflate'));
  let p = 0;
  for await (const bloque of flujo) { salida.set(bloque, p); p += bloque.length; }
  if (p !== crudo) throw Error('Sección QTS1 incompleta');
  return salida;
}

export async function seccion(buffer, n) {
  const t = cabecera(buffer).tabla[n];
  return t.bytes ? inflar(buffer, t) : null;
}

// Altura del terreno con la triangulación del juego, en metros.
export async function terreno(buffer) {
  const t = cabecera(buffer), crudo = await inflar(buffer, t.tabla[0]);
  const base = new DataView(crudo.buffer).getInt32(0, true), n = (t.nx + 1) * (t.nz + 1), m = new Uint16Array(n);
  if (t.flags & 1) {
    let p = 4, prev = 0;
    for (let i = 0; i < n; i++) {
      let shift = 0, valor = 0, b;
      do { b = crudo[p++]; valor |= (b & 127) << shift; shift += 7; } while (b & 128);
      prev += (valor >>> 1) ^ -(valor & 1);
      m[i] = prev;
    }
    if (p !== crudo.length) throw Error('Alturas más largas que la tabla');
  } else {
    const v = new DataView(crudo.buffer);
    for (let i = 0; i < n; i++) m[i] = v.getUint16(4 + 2 * i, true);
  }
  const costa = t.flags & 2 ? await seccion(buffer, 7) : null;
  function celda(u) { const e = Math.round(u); return Math.max(0, Math.min(CELDAS, Math.abs(u - e) < 1e-10 ? e : u)); }
  function altura(x, z) {
    const u = celda((x - t.X0) / t.dx), w = celda((z - t.Z0) / t.dz);
    const i = Math.min(Math.floor(u), t.nx - 1), j = Math.min(Math.floor(w), t.nz - 1), a = u - i, b = w - j, k = j * (t.nx + 1) + i, fila = t.nx + 1;
    if (u === 0 || u === t.nx) { const p = j * fila + u; return (base + m[p] + b * (m[p + fila] - m[p])) / 10; }
    if (w === 0 || w === t.nz) { const p = w * fila + i; return (base + m[p] + a * (m[p + 1] - m[p])) / 10; }
    const h = a + b < 1 ? m[k] * (1 - a - b) + m[k + 1] * a + m[k + fila] * b : m[k + fila + 1] * (a + b - 1) + m[k + 1] * (1 - b) + m[k + fila] * (1 - a);
    return (base + h) / 10;
  }
  function distancia(x, z) {
    if (!costa) return Infinity;
    const i = Math.min(1381, Math.max(0, Math.floor((x - t.X0) / 8))), j = Math.min(1389, Math.max(0, Math.floor((z - t.Z0) / 8)));
    return (costa[5 + j * 1382 + i] - 128) * 8;
  }
  return { X0: t.X0, Z0: t.Z0, distancia,
    height: (x, z) => costa ? (distancia(x, z) >= 0 ? Math.max(0.3, altura(x, z)) : -2) : altura(x, z) };
}

function lector(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let k = 0;
  const u8 = () => d.getUint8(k++), u16 = () => d.getUint16((k += 2) - 2, true);
  function delta() {
    let v = 0;
    for (let s = 0; s <= 49; s += 7) { const a = u8(); v += (a & 127) * 2 ** s; if (a < 128) return v % 2 ? -(v + 1) / 2 : v / 2; }
    throw Error('Coordenada inválida');
  }
  function puntos(n, x, z) {
    const line = []; let a = 0, c = 0;
    for (let i = 0; i < n; i++) { a += delta(); c += delta(); line.push([x + a / 10, z + c / 10]); }
    return line;
  }
  return { delta, u8, u16, puntos, u32: () => d.getUint32((k += 4) - 4, true), id: () => d.getBigUint64((k += 8) - 8, true),
    texto() { const n = u16(); const s = new TextDecoder().decode(new Uint8Array(bytes.buffer, bytes.byteOffset + k, n)); k += n; return s; },
    get quedan() { return bytes.length - k; } };
}

// Vías de la sección 2 en metros nacionales, con `id` de OpenStreetMap, tipo, ancho,
// sentido, puente, túnel, nombre y línea. Mismos criterios que `vectores()` en el juego.
export async function vias(buffer) {
  const { X0, Z0 } = cabecera(buffer);
  let r = lector(await seccion(buffer, 1));
  const nombres = [];
  while (r.quedan) nombres.push(r.texto());
  r = lector(await seccion(buffer, 2));
  const roads = [];
  for (let n = r.u32(); n--;) {
    const id = r.id(), kind = TIPOS[r.u8()], width = r.u8() / 2, sentido = r.u8(), flags = r.u8(), surface = r.u8(), nombre = r.u16(), puntos = r.u16();
    if (!kind || !width || width > 60) throw Error('Vía inválida');
    roads.push({ id, kind, width, oneway: sentido !== 0, sentido: sentido === 255 ? -1 : sentido, tunnel: !!(flags & 2), bridge: !!(flags & 1), name: nombres[nombre], n: puntos });
  }
  const ax = Math.round(X0 * 10), az = Math.round(Z0 * 10);
  for (const v of roads) v.line = r.puntos(v.n, 0, 0).map(([a, c]) => [(ax + Math.round(a * 10)) / 10, (az + Math.round(c * 10)) / 10]);
  return roads;
}
