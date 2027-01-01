// El trabajador conserva las vías compartidas para la rasante. Solo necesita las
// tuplas de dibujo y los patios expandidos durante la construcción de un lote.
export function compactar(b) {
  const indices = new Map(b.roads.map((r, i) => [r, i]));
  const pares = new Uint32Array(b.tramos.length * 2),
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
      for (const [x, z] of p) casas.push(x, z);
    }
  }
  b.pares = pares;
  b.cortes = new Float64Array(cortes);
  b.casas = new Float64Array(casas);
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
  for (let k = 0; k < casas.length; ) {
    const id = casas[k++],
      levels = casas[k++],
      n = casas[k++];
    const [ring, ...holes] = Array.from({ length: n }, () =>
      Array.from({ length: casas[k++] }, () => [casas[k++], casas[k++]]),
    );
    buildings.push({ id, levels, n, ring, holes });
  }
  return { ...b, buildings, tramos };
}
