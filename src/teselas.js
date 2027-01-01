// Índice y alturas del formato de teselas QTS1 (docs/TESELAS.md). Sin dependencias: sirve en el juego y en las pruebas.
export const SECCIONES = Object.freeze(['alturas', 'nombres', 'vias', 'edificios', 'lugares', 'zonas', 'arboles', 'costa']);
const CABECERA = 104; // 40 bytes de cabecera y ocho entradas de (crudo, comprimido)

const VERSION = 2, LIMITE = 5e6, CELDAS = 360;
const MARCO = { lon0: -81.9, lat0: 13.5, KX: 110585.9, KZ: 111195.1 };
const nacional = (x, z) => Number.isInteger(x) && x >= -820 && x < -660 && Number.isInteger(z) && z >= -50 && z < 140;

export function leerIndice(json) {
  if (json?.formato !== 'QTS1' || json.version !== VERSION || json.rejilla !== 0.1 ||
      Object.keys(MARCO).some(k => json.marco?.[k] !== MARCO[k]) || !Array.isArray(json.teselas))
    throw Error('Formato de índice desconocido');
  const mapa = new Map();
  for (const t of json.teselas) {
    const id = `${t?.ix}_${t?.iz}`;
    if (!t || !nacional(t.ix, t.iz) || mapa.has(id) || t.id !== id || typeof t.archivo !== 'string' ||
        !new RegExp(`^(?:[a-zA-Z0-9_-]+/)?t${id}\\.tesela$`).test(t.archivo) ||
        !Number.isInteger(t.bytes) || t.bytes <= CABECERA || t.bytes >= LIMITE ||
        typeof t.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(t.sha256) ||
        !Array.isArray(t.alturas_m) || t.alturas_m.length !== 2 || !t.alturas_m.every(Number.isFinite) ||
        t.alturas_m[0] > t.alturas_m[1]) throw Error('Entrada de índice no válida');
    mapa.set(id, t);
  }
  return { ...json, mapa,
    teselaEn(lon, lat) { return mapa.get(`${Math.floor(lon * 10)}_${Math.floor(lat * 10)}`) ?? null; },
  };
}

// Perfil publicado: 0,1°. Las otras rejillas solo sirven para medir el coste de construcción.
export function cabecera(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < CABECERA || buffer.byteLength >= LIMITE)
    throw Error('Longitud QTS1 no válida');
  const v = new DataView(buffer);
  const ix = v.getInt32(8, true), iz = v.getInt32(12, true), flags = v.getUint8(32);
  const X0 = (ix + 819) * 1105859 / 100, Z0 = (134 - iz) * 1111951 / 100;
  if (v.getUint32(0) !== 0x51545331 || v.getUint16(4, true) !== VERSION || v.getUint16(6, true) !== 100 ||
      !nacional(ix, iz) || v.getUint16(16, true) !== CELDAS || v.getUint16(18, true) !== CELDAS ||
      v.getInt32(20, true) / 100 !== X0 || v.getInt32(24, true) / 100 !== Z0 ||
      v.getUint32(28, true) !== 0 || flags > 3 ||
      new Uint8Array(buffer, 33, 7).some(Boolean)) throw Error('Cabecera QTS1 no válida');
  const n = (CELDAS + 1) ** 2;
  const costa = flags & 2 ? 5 + Math.round(MARCO.KX / 80) * Math.round(MARCO.KZ / 80) : 0;
  const min = [4 + n * (flags & 1 ? 1 : 2), 0, 4, 4, 4, 4, 4, costa];
  const max = [4 + n * (flags & 1 ? 3 : 2), 2e6, 8e6, 8e6, 2e6, 8e6, 2e6, costa];
  let inicio = CABECERA;
  const tabla = SECCIONES.map((nombre, i) => {
    const crudo = v.getUint32(40 + 8 * i, true), bytes = v.getUint32(44 + 8 * i, true);
    // La tabla de nombres vacía sigue siendo un flujo zlib. Solo la costa puede faltar.
    if (crudo < min[i] || crudo > max[i] || (max[i] ? bytes < 8 : bytes !== 0) || inicio + bytes > buffer.byteLength)
      throw Error(`Sección QTS1 no válida: ${nombre}`);
    const entrada = { inicio, bytes, crudo };
    inicio += bytes;
    return entrada;
  });
  if (inicio !== buffer.byteLength) throw Error('Longitud QTS1 inconsistente');
  return { tabla, version: VERSION, rejilla: 0.1, ix, iz, nx: CELDAS, nz: CELDAS, X0, Z0, dx: MARCO.KX / 3600, dz: MARCO.KZ / 3600, flags };
}

async function extraer(buffer, { inicio, bytes, crudo }) {
  if (!bytes) return null;
  const salida = new Uint8Array(crudo);
  const flujo = new Blob([new Uint8Array(buffer, inicio, bytes)]).stream().pipeThrough(new DecompressionStream('deflate'));
  let p = 0;
  for await (const bloque of flujo) {
    if (p + bloque.length > crudo) throw Error('La sección QTS1 excede lo declarado');
    salida.set(bloque, p);
    p += bloque.length;
  }
  if (p !== crudo) throw Error('Sección QTS1 incompleta');
  return salida;
}

export async function seccion(buffer, n) {
  if (!Number.isInteger(n) || n < 0 || n >= SECCIONES.length) throw Error('Sección QTS1 desconocida');
  return extraer(buffer, cabecera(buffer).tabla[n]);
}

export async function abrirAlturas(buffer) {
  const { tabla, ...t } = cabecera(buffer);
  const crudo = await extraer(buffer, tabla[0]);
  const base = new DataView(crudo.buffer).getInt32(0, true);
  const n = (t.nx + 1) * (t.nz + 1), m = new Uint16Array(n);
  if (t.flags & 1) {
    // Diferencias con zigzag y varint: el predictor es la muestra anterior.
    let p = 4, prev = 0;
    for (let i = 0; i < n; i++) {
      let shift = 0, valor = 0, b;
      do {
        if (p >= crudo.length) throw Error('QTS1: varint truncado');
        b = crudo[p++];
        if ((shift === 14 && b > 7) || (shift && !b)) throw Error('QTS1: varint fuera de formato');
        valor |= (b & 127) << shift;
        shift += 7;
      } while (b & 128);
      prev += (valor >>> 1) ^ -(valor & 1);
      if (prev < 0 || prev > 65535) throw Error('QTS1: muestra fuera de rango');
      m[i] = prev;
    }
    if (p !== crudo.length) throw Error('Alturas más largas que la tabla');
  } else {
    const vista = new DataView(crudo.buffer);
    for (let i = 0; i < n; i++) m[i] = vista.getUint16(4 + 2 * i, true);
  }
  return interpolador(t,base,m);
}

export function interpolador(t,base,m) {
  // Ajusta solo el error de coma flotante al volver a un vértice del DEM.
  function celda(u) {
    const entero = Math.round(u);
    return Math.max(0, Math.min(CELDAS, Math.abs(u - entero) < 1e-10 ? entero : u));
  }
  return {
    ...t, base, muestras: m,
    // Altura en metros con la misma triangulación que el terreno (world.makeHeight). En los cuatro bordes
    // devuelve exactamente la muestra compartida, así dos teselas vecinas se encuentran en la misma altura.
    altura(x, z) {
      const u = celda((x - t.X0) / t.dx), w = celda((z - t.Z0) / t.dz);
      const i = Math.min(Math.floor(u), t.nx - 1), j = Math.min(Math.floor(w), t.nz - 1), a = u - i, b = w - j, k = j * (t.nx + 1) + i, fila = t.nx + 1;
      // Interpola en dm absolutos en el borde, sin depender de la base de cada tesela.
      if (u === 0 || u === t.nx) {
        const p = j * fila + u;
        return (base + m[p] + b * (m[p + fila] - m[p])) / 10;
      }
      if (w === 0 || w === t.nz) {
        const p = w * fila + i;
        return (base + m[p] + a * (m[p + 1] - m[p])) / 10;
      }
      const h = a + b < 1 ? m[k] * (1 - a - b) + m[k + 1] * a + m[k + fila] * b : m[k + fila + 1] * (a + b - 1) + m[k + 1] * (1 - b) + m[k + fila] * (1 - a);
      return (base + h) / 10;
    },
  };
}
