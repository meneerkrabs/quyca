// Recortar una sola vez antes de construir tanto las fachadas como las colisiones.
export function retiro(g) {
  const tramos = [];
  for (const [r, [x, z], [a, b]] of g.tramos) {
    if (r.width < 3 || r.bridge || /pedestrian|service/.test(r.kind)) continue;
    const l = Math.hypot(a - x, b - z);
    if (l) tramos.push({ x, z, l, u: (a - x) / l, v: (b - z) / l, m: r.width / 2 + 0.22 });
  }
  g.buildings = g.buildings.filter((f) => {
    for (const { x, z, l, u, v, m } of tramos) {
      const [a, b] = f.ring[0];
      if (Math.abs(x - a) > l + 80 || Math.abs(z - b) > l + 80) continue;
      let lo = Infinity,
        hi = -Infinity,
        s = Infinity,
        e = -Infinity;
      for (const [a, b] of f.ring) {
        const d = (a - x) * v - (b - z) * u,
          k = (a - x) * u + (b - z) * v;
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
        s = Math.min(s, k);
        e = Math.max(e, k);
      }
      if (lo >= m || hi <= -m || e < 0 || s > l) continue;
      const lado = hi + lo >= 0 ? 1 : -1;
      const salida = [];
      let anterior = f.ring.at(-1);
      const dist = ([a, b]) => lado * ((a - x) * v - (b - z) * u) - m;
      for (const p of f.ring) {
        const da = dist(anterior),
          db = dist(p);
        if (da * db < 0) salida.push(anterior.map((q, i) => q + ((p[i] - q) * da) / (da - db)));
        if (db >= 0) salida.push(p);
        anterior = p;
      }
      if (salida.length < 3) return false;
      f.ring = salida;
    }
    return true;
  });
}
