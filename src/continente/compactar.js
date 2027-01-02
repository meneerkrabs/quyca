// El trabajador conserva las vías compartidas para la rasante. Solo necesita las
// tuplas de dibujo y los patios expandidos durante la construcción de un lote.
export function compactar(b, x0, z0) {
  let exacto = Number.isFinite(x0) && Number.isFinite(z0);
  const indices = new Map(b.roads.map((r, i) => [r, i]));
  const Tipo = b.roads.length <= 65536 && b.roads.every(r => r.line.length <= 65537) ? Uint16Array : Uint32Array;
  const pares = new Tipo(b.tramos.length * 2),
    cortes = [];
  let k = 0;
  for (const [r, a, c, i] of b.tramos) {
    pares[k++] = indices.get(r);
    pares[k++] = i;
    if (a !== r.line[i] || c !== r.line[i + 1]) cortes.push(k - 2, ...a, ...c);
  }
  const casas = [];
  for (const f of b.buildings) {
    casas.push(f.id, f.levels, f.n);
    for (const p of [f.ring, ...f.holes]) {
      casas.push(p.length);
      for (const [x, z] of p) {
        const a = Math.round((x - x0) * 10),
          c = Math.round((z - z0) * 10);
        if (a / 10 + x0 !== x || c / 10 + z0 !== z) exacto = false;
        casas.push(x, z);
      }
    }
  }
  b.pares = pares;
  b.cortes = new Float64Array(cortes);
  // El lector de las huellas suma décimas al origen. Nunca redondear geometría externa.
  if (exacto) {
    b.x0 = x0;
    b.z0 = z0;
    for (let k = 0; k < casas.length;) {
      k += 2;
      const n = casas[k++];
      for (let j = 0; j < n; j++)
        for (let m = casas[k++]; m--;) {
          casas[k] = Math.round((casas[k] - x0) * 10);
          k++;
          casas[k] = Math.round((casas[k] - z0) * 10);
          k++;
        }
    }
  }
  b.casas = exacto ? new Int32Array(casas) : new Float64Array(casas);
  b.tramos = b.buildings = null;
}
export function abrirBloque(b) {
  const { pares, cortes, casas, roads } = b,
    tramos = [],
    buildings = [];
  let j = 0;
  for (let k = 0; k < pares.length; k += 2) {
    const r = roads[pares[k]],
      i = pares[k + 1];
    if (k === cortes[j]) {
      tramos.push([r, [cortes[j + 1], cortes[j + 2]], [cortes[j + 3], cortes[j + 4]], i]);
      j += 5;
    } else tramos.push([r, r.line[i], r.line[i + 1], i]);
  }
  for (let k = 0; k < casas.length;) {
    const id = casas[k++],
      levels = casas[k++],
      n = casas[k++];
    const [ring, ...holes] = Array.from({ length: n }, () =>
      Array.from({ length: casas[k++] }, () =>
        casas instanceof Int32Array
          ? [b.x0 + casas[k++] / 10, b.z0 + casas[k++] / 10]
          : [casas[k++], casas[k++]],
      ),
    );
    buildings.push({ id, levels, n, ring, holes });
  }
  return { ...b, buildings, tramos };
}
