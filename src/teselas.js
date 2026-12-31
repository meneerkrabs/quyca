// Índice y alturas del formato de teselas QTS1 (docs/TESELAS.md). Sin dependencias: sirve en el juego y en las pruebas.
export const SECCIONES = ['alturas', 'nombres', 'vias', 'edificios', 'lugares', 'zonas', 'arboles', 'costa'];
const CABECERA = 104; // 40 bytes de cabecera y ocho entradas de (crudo, comprimido)

export function leerIndice(json) {
  if (json?.formato !== 'QTS1' || json.version !== 1) throw Error('Formato de índice desconocido');
  const mapa = new Map(json.teselas.map((t) => [`${t.ix},${t.iz}`, t]));
  return {
    ...json, mapa,
    // La tesela que contiene un punto en grados; null en el mar o donde aún no hay tesela.
    teselaEn(lon, lat) { return mapa.get(`${Math.floor(lon / json.rejilla)},${Math.floor(lat / json.rejilla)}`) ?? null; },
  };
}

// Descomprime una sección zlib con la API del navegador (también existe en Node).
export async function seccion(buffer, n) {
  const vista = new DataView(buffer);
  if (vista.getUint32(0, false) !== 0x51545331) throw Error('No es una tesela QTS1');
  let inicio = CABECERA;
  for (let i = 0; i < n; i++) inicio += vista.getUint32(44 + i * 8, true);
  const comprimido = vista.getUint32(44 + n * 8, true);
  if (!comprimido) return null;
  const datos = new Uint8Array(buffer, inicio, comprimido);
  const crudo = new Uint8Array(await new Response(new Response(datos).body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  if (crudo.length !== vista.getUint32(40 + n * 8, true)) throw Error(`Sección ${SECCIONES[n]} corrupta`);
  return crudo;
}

// Alturas de una tesela: base en dm y muestras uint16 relativas, fila 0 al norte, retícula del DEM.
export async function abrirAlturas(buffer) {
  const v = new DataView(buffer);
  const t = { version: v.getUint16(4, true), rejilla: v.getUint16(6, true) / 1000, ix: v.getInt32(8, true), iz: v.getInt32(12, true),
    nx: v.getUint16(16, true), nz: v.getUint16(18, true), X0: v.getInt32(20, true) / 10, Z0: v.getInt32(24, true) / 10,
    dx: v.getUint16(28, true) / 100, dz: v.getUint16(30, true) / 100, flags: v.getUint8(32) };
  const crudo = await seccion(buffer, 0);
  const base = new DataView(crudo.buffer).getInt32(0, true);
  const n = (t.nx + 1) * (t.nz + 1), m = new Uint16Array(n);
  if (t.flags & 1) {
    // Diferencias con zigzag y varint: el predictor es la muestra anterior.
    let p = 4, prev = 0;
    for (let i = 0; i < n; i++) {
      let shift = 0, valor = 0, b;
      do { b = crudo[p++]; valor += (b & 0x7f) * 2 ** shift; shift += 7; } while (b & 0x80);
      prev += (valor >>> 1) ^ -(valor & 1);
      m[i] = prev;
    }
    if (p !== crudo.length) throw Error('Alturas más largas que la tabla');
  } else m.set(new Uint16Array(crudo.buffer, 4, n));
  return {
    ...t, base, muestras: m,
    // Altura en metros con la misma triangulación que el terreno (world.makeHeight). En los cuatro bordes
    // devuelve exactamente la muestra compartida, así dos teselas vecinas se encuentran en la misma altura.
    altura(x, z) {
      const u = Math.max(0, Math.min(t.nx, (x - t.X0) / t.dx)), w = Math.max(0, Math.min(t.nz, (z - t.Z0) / t.dz));
      const i = Math.min(Math.floor(u), t.nx - 1), j = Math.min(Math.floor(w), t.nz - 1), a = u - i, b = w - j, k = j * (t.nx + 1) + i, fila = t.nx + 1;
      const h = a + b < 1 ? m[k] * (1 - a - b) + m[k + 1] * a + m[k + fila] * b : m[k + fila + 1] * (a + b - 1) + m[k + 1] * (1 - b) + m[k + fila] * (1 - a);
      return (base + h) / 10;
    },
  };
}
