// Una clave por vértice y tesela. Solo el mismo extremo OSM une dos teselas.
export function redVial() {
  const nodos = new Map(),
    extremos = new Map();
  function agregar(r) {
    if (
      !/^(trunk|primary|secondary|tertiary|unclassified|residential|living_street)$/.test(r.kind) ||
      r.width < 3
    )
      return;
    let previo;
    for (const [i, [x, z]] of r.line.entries()) {
      const k = r.owner + ':' + x + ':' + z;
      if (!nodos.has(k)) nodos.set(k, { x, z, arcos: [] });
      const n = nodos.get(k);
      if (!i || i === r.line.length - 1) {
        const llave = r.id + ':' + x + ':' + z,
          otro = extremos.get(llave);
        if (otro && otro !== n) {
          otro.arcos.push([n, 0, r]);
          n.arcos.push([otro, 0, r]);
        }
        extremos.set(llave, n);
      }
      if (previo) {
        const d = Math.hypot(x - previo.x, z - previo.z);
        if (r.sentido !== -1) previo.arcos.push([n, d, r]);
        if (!r.sentido || r.sentido === -1) n.arcos.push([previo, d, r]);
      }
      previo = n;
    }
  }
  function ruta(a, b, radio = 300) {
    const cola = [],
      costes = new Map();
    function poner(n, c, prev, r, d) {
      if ((costes.get(n) ?? Infinity) <= c) return;
      costes.set(n, c);
      let i = cola.length;
      while (i && cola[(i - 1) >> 1].c > c) {
        cola[i] = cola[(i - 1) >> 1];
        i = (i - 1) >> 1;
      }
      cola[i] = { n, c, prev, r, d };
    }
    for (const n of nodos.values()) {
      const d = Math.hypot(n.x - a[0], n.z - a[1]);
      if (d <= radio) poner(n, d * 2, null, null, 0);
    }
    while (cola.length) {
      const q = cola[0],
        ultimo = cola.pop();
      if (cola.length) {
        let i = 0;
        while (2 * i + 1 < cola.length) {
          let j = 2 * i + 1;
          if (cola[j + 1]?.c < cola[j].c) j++;
          if (cola[j].c >= ultimo.c) break;
          cola[i] = cola[j];
          i = j;
        }
        cola[i] = ultimo;
      }
      const { n, c } = q;
      if (c > costes.get(n)) continue;
      if (Math.hypot(n.x - b[0], n.z - b[1]) <= radio) {
        const camino = [];
        for (let v = q; v; v = v.prev) {
          if (v.prev && v.prev.d === v.d) continue;
          camino.push({
            x: v.n.x,
            z: v.n.z,
            d: v.d,
            id: v.r?.id.toString(),
            puente: v.r?.bridge,
            tunel: v.r?.tunnel,
            via: v.r?.name,
          });
        }
        return camino.reverse();
      }
      for (const [m, d, r] of n.arcos)
        poner(m, c + d * ({ trunk: 1, primary: 1.1, secondary: 1.4 }[r.kind] ?? 2), q, r, q.d + d);
    }
    return null;
  }
  return { agregar, ruta };
}
