// Un eje ya decodificado por vectores. La distancia siempre se mide en planta.
export function rasante({ line, width, sentido = 0, oneway, bridge, tunnel }, altura) {
  if (!Array.isArray(line) || !Number.isFinite(width) || width <= 0 || width > 60) return null;
  if (![-1, 0, 1].includes(sentido) || (oneway && !sentido)) return null;
  const puntos = [];
  for (const [x, z] of line) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const a = puntos.at(-1);
    if (!a) {
      puntos.push({ x, z, s: 0 });
      continue;
    }
    const d = Math.hypot(x - a.x, z - a.z);
    if (!d) continue;
    if (d > 30000) return null;
    const n = Math.ceil(d / 8);
    for (let i = 1; i <= n; i++) {
      puntos.push({ x: a.x + (x - a.x) * (i / n), z: a.z + (z - a.z) * (i / n), s: a.s + d * (i / n) });
    }
  }
  if (puntos.length < 2) return null;
  const largo = puntos.at(-1).s;
  function tramo(s) {
    let i = 0, j = puntos.length - 1;
    while (j > i + 1) {
      const m = (i + j) >> 1;
      if (puntos[m].s <= s) i = m;
      else j = m;
    }
    return i;
  }
  function interpolar(s, campo) {
    const i = tramo(s), a = puntos[i], b = puntos[i + 1];
    return a[campo] + (b[campo] - a[campo]) * ((s - a.s) / (b.s - a.s));
  }
  if (bridge || tunnel) {
    const inicio = altura(...line[0]), fin = altura(...line.at(-1));
    if (!Number.isFinite(inicio) || !Number.isFinite(fin)) return null;
    for (const p of puntos) p.y = inicio + (fin - inicio) * (p.s / largo);
  } else {
    for (const p of puntos) {
      p.dem = altura(p.x, p.z);
      if (!Number.isFinite(p.dem)) return null;
    }
    for (const p of puntos) {
      const d = Math.min(8, p.s, largo - p.s);
      p.y = (interpolar(p.s - d, 'dem') + 2 * p.dem + interpolar(p.s + d, 'dem')) / 4;
    }
  }
  function pose(m, dir = 1) {
    if (!Number.isFinite(m) || m < 0 || m > largo || ![1, -1].includes(dir) || (sentido && dir !== sentido)) return null;
    const s = dir === 1 ? m : largo - m;
    const i = tramo(s), a = puntos[i], b = puntos[i + 1];
    return { tramo: i, x: interpolar(s, 'x'), y: interpolar(s, 'y'), z: interpolar(s, 'z'),
      yaw: Math.atan2(dir * (a.x - b.x), dir * (a.z - b.z)), pendiente: dir * (b.y - a.y) / (b.s - a.s) };
  }
  const malla = calzada(puntos, width / 2);
  if (!malla) return null;
  // Consultar de nuevo antes de entrar: el cargador puede haber retirado la salida.
  function transitable(dir, listo) {
    return !!pose(0, dir) && malla.vertices.every(({ x, z }) => listo(x, z));
  }
  return { largo, puntos, pose, width, transitable, ...malla };
}

// La fila central garantiza que ninguna diagonal corte el eje al girar.
function calzada(puntos, radio) {
  const vertices = [], indices = [];
  for (const [i, p] of puntos.entries()) {
    const a = puntos[i - 1] ?? p, b = puntos[i + 1] ?? p;
    const u = p.s - a.s || 1, v = b.s - p.s || 1;
    const dx = (p.x - a.x) / u + (b.x - p.x) / v;
    const dz = (p.z - a.z) / u + (b.z - p.z) / v;
    const f = radio / (Math.hypot(dx, dz) || 1);
    const k = vertices.length;
    for (const l of [-f, 0, f]) vertices.push({ x: p.x - dz * l, y: p.y, z: p.z + dx * l });
    if (p === b) break;
    for (const j of [k, k + 1]) indices.push(j, j + 1, j + 3, j + 3, j + 1, j + 4);
  }
  // No ofrecer piso si el borde interior se pliega sobre sí mismo.
  for (let k = 0; k < indices.length; k += 3) {
    const a = vertices[indices[k]], b = vertices[indices[k + 1]], c = vertices[indices[k + 2]];
    if ((b.z - a.z) * (c.x - a.x) <= (b.x - a.x) * (c.z - a.z)) return null;
  }
  // Consultar solo el tramo activo y sus dos vecinos, nunca otra vuelta de la vía.
  function piso(x, z, tramo) {
    if (!Number.isInteger(tramo) || tramo < 0 || tramo >= puntos.length - 1) return null;
    for (const i of [tramo, tramo - 1, tramo + 1]) {
      if (i < 0 || i >= puntos.length - 1) continue;
      for (let k = i * 12; k < (i + 1) * 12; k += 3) {
        const a = vertices[indices[k]], b = vertices[indices[k + 1]], c = vertices[indices[k + 2]];
        const bx = b.x - a.x, bz = b.z - a.z, cx = c.x - a.x, cz = c.z - a.z;
        const det = bx * cz - bz * cx;
        const u = ((x - a.x) * cz - (z - a.z) * cx) / det;
        const v = ((z - a.z) * bx - (x - a.x) * bz) / det;
        if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8) return a.y + u * (b.y - a.y) + v * (c.y - a.y);
      }
    }
    return null;
  }
  return { vertices, indices, piso };
}
