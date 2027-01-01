// Perfiles QV1 publicados (README de quyca-vias): firma, suma de la tesela de origen,
// número de vías y, por vía, banderas, cantidad de puntos y deltas (distancia, cota zigzag)
// en milímetros con enteros base 128. La geometría se reconstruye igual que en
// `src/continente/vias.js` del juego: la misma subdivisión de 18 m que `muestrear` en quyca-vias.

export function leerQV1(buffer, fuente, roads) {
  const b = new Uint8Array(buffer);
  let k = 36;
  function exigir(ok) { if (!ok) throw Error('Rasante inválida'); }
  function entero() {
    let n = 0;
    for (let s = 0; s <= 28; s += 7) { const a = b[k++]; exigir(a !== undefined && (s < 28 || a <= 7)); n += (a & 127) * 2 ** s; if (a < 128) return n; }
    throw Error('Entero inválido');
  }
  exigir(new DataView(buffer).getUint32(0) === 0x51563100 && Array.from(b.slice(4, 36), a => a.toString(16).padStart(2, '0')).join('') === fuente && entero() === roads.length);
  const perfiles = roads.map(r => {
    const flags = entero(), n = entero();
    exigir(flags === ((r.bridge ? 5 : 0) | (r.tunnel ? 6 : 0)) && n <= 100000 && n * 2 <= b.length - k);
    let s = 0, h = 0, i = 0;
    const line = [], cotas = new Float64Array(n), calles = [];
    for (let j = 1; j < r.line.length; j++) {
      const [x, z] = r.line[j - 1], [a, c] = r.line[j], l = Math.hypot(a - x, c - z);
      if (!l) continue;
      const m = Math.ceil(l / 18);
      for (let u = i ? 1 : 0; u <= m; u++) {
        const ds = entero(), dh = entero();
        exigir(i < n && ds === Math.round(1000 * (s + l * u / m)) - (i ? Math.round(1000 * (s + l * (u - 1) / m)) : 0));
        h += dh % 2 ? -(dh + 1) / 2 : dh / 2;
        exigir(h >= -500000 && h <= 7000000 && (!i || dh <= ds + 4));
        line.push([x + (a - x) * u / m, z + (c - z) * u / m]);
        cotas[i++] = h / 1000;
      }
      s += l;
    }
    exigir(i === n);
    return n ? { line, cotas, flags } : { line: [], cotas, flags };
  });
  exigir(k === b.length);
  return perfiles;
}

// Misma detección de cruces que `galibos(vias, registrar)` en red.mjs de quyca-vias,
// pero con las cotas ya publicadas en lugar de las del proceso nacional.
export function cruces(roads, perfiles) {
  const indice = new Map(), lista = [];
  const celdas = (a, b, visitar) => {
    for (let i = Math.floor(Math.min(a.x, b.x) / 32); i <= Math.floor(Math.max(a.x, b.x) / 32); i++)
      for (let j = Math.floor(Math.min(a.z, b.z) / 32); j <= Math.floor(Math.max(a.z, b.z) / 32); j++) visitar(i * 100000 + j);
  };
  const puntos = (r, p) => p.line.map(([x, z], i) => ({ x, z, h: p.cotas[i] }));
  // Distancia acumulada de cada perfil, igual que en `muestrear`.
  const acumulado = perfiles.map(p => {
    const ds = [0];
    for (let i = 1; i < p.line.length; i++) ds.push(ds[i - 1] + Math.hypot(p.line[i][0] - p.line[i - 1][0], p.line[i][1] - p.line[i - 1][1]));
    return ds;
  });
  for (const [k, r] of roads.entries()) if (!r.bridge && !r.tunnel && !(r.width < 3) && perfiles[k].line.length) {
    const q = puntos(r, perfiles[k]);
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1], b = q[i], l = acumulado[k][i] - acumulado[k][i - 1];
      celdas(a, b, c => { if (!indice.has(c)) indice.set(c, []); indice.get(c).push({ r, i, a, b, l, ds: acumulado[k], largo: acumulado[k].at(-1) }); });
    }
  }
  for (const [k, r] of roads.entries()) if ((r.bridge || r.tunnel) && perfiles[k].line.length) {
    const perfil = puntos(r, perfiles[k]);
    const ds = acumulado[k], total = ds.at(-1);
    for (let i = 1; i < perfil.length; i++) {
      const a = perfil[i - 1], b = perfil[i], x = b.x - a.x, z = b.z - a.z;
      celdas(a, b, c => {
        for (const { r: inferior, i: tramo, a: cc, b: dd, l, ds: dsInf, largo: largoInf } of indice.get(c) ?? []) {
          const u = dd.x - cc.x, v = dd.z - cc.z, det = x * v - z * u;
          if (!det) continue;
          const t = ((cc.x - a.x) * v - (cc.z - a.z) * u) / det, f = ((cc.x - a.x) * z - (cc.z - a.z) * x) / det;
          if (t < 0 || t > 1 || f < 0 || f > 1) continue;
          const distancia = ds[i - 1] + t * Math.hypot(x, z);
          if (distancia < 4 || distancia > total - 4) continue;
          const g = 1 - f;
          lista.push({
            obra: r, superior: { a, b, tramo: i - 1 }, inferior: { r: inferior, a: cc, b: dd, tramo, u: f },
            tunel: r.tunnel, t, f, x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), s: distancia, largo: total,
            sInf: dsInf[tramo - 1] + f * l, largoInf,
            angulo: Math.acos(Math.min(1, Math.abs((x * u + z * v) / (Math.hypot(x, z) * Math.hypot(u, v) || 1)))) * 180 / Math.PI,
            holgura: (r.tunnel ? -1 : 1) * (a.h * (1 - t) + b.h * t - (cc.h * g + dd.h * f)),
          });
        }
      });
    }
  }
  return lista;
}
