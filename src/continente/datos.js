import { cabecera, seccion, abrirAlturas, interpolador } from '../teselas.js';
const tipos =
  'trunk primary secondary tertiary unclassified residential living_street service track pedestrian footway path cycleway steps runway taxiway'.split(
    ' ',
  );
const suelos =
  ' asphalt paved unpaved gravel concrete dirt compacted paving_stones cobblestone ground sand grass metal wood sett concrete:plates'.split(
    ' ',
  );
export const ancho = 11058.59,
  alto = 11119.51;
export function relieve(datos) {
  const { base, muestras, costa, ...t } = datos;
  const { altura } = interpolador(t, base, muestras);
  function distancia(x, z) {
    if (!costa) return Infinity;
    const i = Math.min(1381, Math.max(0, Math.floor((x - t.X0) / 8)));
    const j = Math.min(1389, Math.max(0, Math.floor((z - t.Z0) / 8)));
    return (costa[5 + j * 1382 + i] - 128) * 8;
  }
  return {
    ...t,
    distancia,
    tierra: (x, z) => distancia(x, z) >= 0,
    height: (x, z) => (costa ? (distancia(x, z) >= 0 ? Math.max(0.3, altura(x, z)) : -2) : altura(x, z)),
  };
}
export async function suelo(b, o) {
  const { altura, ...t } = await abrirAlturas(b);
  return { ...t, X0: t.X0 - o.x, Z0: t.Z0 - o.z, costa: await seccion(b, 7) };
}

function lector(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let k = 0;
  const u8 = () => d.getUint8(k++),
    u16 = () => d.getUint16((k += 2) - 2, true);
  function delta() {
    let v = 0;
    for (let s = 0; s <= 49; s += 7) {
      const a = u8();
      v += (a & 127) * 2 ** s;
      if (a < 128) return v % 2 ? -(v + 1) / 2 : v / 2;
    }
    throw Error('Coordenada inválida');
  }
  function puntos(n, x, z) {
    const line = [];
    let a = 0,
      c = 0;
    for (let i = 0; i < n; i++) {
      a += delta();
      c += delta();
      if (Math.max(Math.abs(a), Math.abs(c)) > 300000) throw Error('Punto fuera del marco');
      line.push([x + a / 10, z + c / 10]);
    }
    return line;
  }
  return {
    delta,
    u8,
    u16,
    puntos,
    u32: () => d.getUint32((k += 4) - 4, true),
    id: () => d.getBigUint64((k += 8) - 8, true),
    texto() {
      const n = u16();
      const texto = new TextDecoder().decode(new Uint8Array(bytes.buffer, bytes.byteOffset + k, n));
      k += n;
      return texto;
    },
    get quedan() {
      return bytes.length - k;
    },
  };
}
export async function vectores(b, o, publicar = () => {}) {
  const { ix, iz, X0, Z0 } = cabecera(b),
    owner = `${ix}_${iz}`,
    x = X0 - o.x,
    z = Z0 - o.z;
  const nombres = [],
    roads = [],
    buildings = [],
    areas = [],
    trees = [];
  let r = lector(await seccion(b, 1));
  while (r.quedan) nombres.push(r.texto());
  r = lector(await seccion(b, 2));
  for (let n = r.u32(); n--;) {
    const id = r.id(),
      kind = tipos[r.u8()],
      width = r.u8() / 2,
      sentido = r.u8(),
      flags = r.u8();
    if (!kind || !width || width > 60) throw Error('Vía inválida');
    roads.push({
      owner,
      id,
      kind,
      width,
      oneway: sentido !== 0,
      sentido: sentido === 255 ? -1 : sentido,
      tunnel: !!(flags & 2),
      bridge: !!(flags & 1),
      surface: suelos[r.u8()],
      name: nombres[r.u16()],
      n: r.u16(),
    });
  }
  const ax = Math.round(X0 * 10),
    az = Math.round(Z0 * 10);
  for (const v of roads) {
    const line = r.puntos(v.n, 0, 0);
    v.line = line.map(([a, c]) => [
      (ax + Math.round(a * 10)) / 10 - o.x,
      (az + Math.round(c * 10)) / 10 - o.z,
    ]);
    const clave = ([a, c]) => `${v.id}:${ax + Math.round(a * 10)}:${az + Math.round(c * 10)}`;
    v.inicio = clave(line[0]);
    v.fin = clave(line.at(-1));
  }
  publicar(roads);
  for (const [num, lista] of [
    [3, buildings],
    [5, areas],
  ]) {
    r = lector(await seccion(b, num));
    for (let i = 0, n = r.u32(); i < n; i++) {
      const item = num === 3 ? { id: i, levels: r.u8() } : { kind: nombres[r.u16()], name: nombres[r.u16()] };
      item.n = r.u8();
      lista.push(item);
    }
    for (const f of lista) f.largos = Array.from({ length: f.n }, num === 3 ? r.u16 : r.u32);
    for (const f of lista) {
      const [ring, ...holes] = f.largos.map((n) => r.puntos(n, x, z));
      f.ring = ring;
      f.holes = holes;
      delete f.largos;
      if (!ring || ring.length < 3) throw Error('Anillo inválido');
    }
  }
  r = lector(await seccion(b, 6));
  for (let n = r.u32(); n--;) {
    const a = x + r.delta() / 10;
    let c = r.delta() / 10;
    // Las muestras originales multiplicaron también Z0 por KZ al codificar árboles.
    if (c < -0.1 || (Z0 < 0 && c > alto + 0.1)) {
      // El escritor retuvo solo 28 bits zigzag. La caja de 0,1° determina el período.
      const periodo = 2 ** 27 / 10;
      c += (111195.1 - 1) * Z0;
      c -= Math.round(c / periodo) * periodo;
    }
    if (c < -0.1 || c > alto + 0.1) throw Error('Árbol fuera de la tesela');
    trees.push({ x: a, z: z + c, r: 0.21 });
  }
  return { roads, buildings, areas, trees };
}
export function extremos(roads) {
  const inicios = new Map(roads.map((v) => [v.inicio, v])),
    enlaces = new Map();
  for (const v of roads) {
    const otro = inicios.get(v.fin);
    if (otro && otro !== v) enlaces.set(v.fin, [v, otro]);
  }
  return enlaces;
}
// El índice retiene bytes y desplazamientos, no miles de anillos de objetos JS.
export async function edificiosExtra(buffer, cantidad, auditoria = false) {
  const { X0, Z0 } = cabecera(buffer),
    bytes = await seccion(buffer, 3),
    r = lector(bytes);
  const n = r.u32();
  if (n !== cantidad || n > 160000 || bytes.length > 4e6) throw Error('Cantidad de edificios no válida');
  const inicio = new Uint32Array(n),
    anillos = new Uint32Array(n + 1),
    grupos = Array.from({ length: 324 }, () => []);
  for (let i = 0; i < n; i++) {
    const nivel = r.u8(),
      num = r.u8();
    if (nivel || !num) throw Error('Perfil de huella no admitido');
    anillos[i + 1] = anillos[i] + num;
  }
  if (anillos[n] > r.quedan / 8) throw Error('Demasiados anillos');
  const largos = new Uint16Array(anillos[n]);
  for (let i = 0; i < largos.length; i++) {
    largos[i] = r.u16();
    if (largos[i] < 3 || largos[i] > 512) throw Error('Huella fuera de límites');
  }
  for (let i = 0; i < n; i++) {
    inicio[i] = bytes.length - r.quedan;
    const puntos = r.puntos(largos[anillos[i]], 0, 0),
      [x, z] = puntos[0];
    if (!auditoria && puntos.some(([a, b]) => a < -100 || b < -100 || a > ancho + 100 || b > alto + 100))
      throw Error('Edificio fuera de tesela');
    for (let j = anillos[i] + 1; j < anillos[i + 1]; j++) r.puntos(largos[j], 0, 0);
    const celda = (v) => Math.max(0, Math.min(17, Math.floor(v * 18)));
    const grupo = grupos[celda(x / ancho) + 18 * celda(z / alto)];
    grupo.push(i);
  }
  if (r.quedan) throw Error('Datos sobrantes');
  return (k, referencia) => {
    let ids = grupos[k];
    if (referencia && ids.length > 320) {
      const distancia = (i) => {
        const [[x, z]] = lector(bytes.subarray(inicio[i])).puntos(1, X0, Z0);
        return Math.hypot(x - referencia.x, z - referencia.z);
      };
      ids = ids.map(i => [i, distancia(i)]).sort((a,b) => a[1] - b[1]).map(a => a[0]);
    }
    return (auditoria ? ids : ids.slice(0, 320)).map((i) => ({
      id: 1000000 + i,
      levels: 0,
      ring: lector(bytes.subarray(inicio[i])).puntos(largos[anillos[i]], X0, Z0),
    }));
  };
}
