// Límites de jugabilidad, no especificaciones de ingeniería vial.
const MAX_PENDIENTE = 0.18, MAX_CAMBIO = 0.08;

// Solo fragmentos consecutivos de la misma vía en el orden de digitalización.
export function unir(a, b) {
  if (a.id == null || a.line.length < 2 || b.line.length < 2) return null;
  for (const k of ['id', 'sentido', 'oneway', 'width', 'bridge', 'tunnel']) {
    if (a[k] !== b[k]) return null;
  }
  const [x, z] = a.line.at(-1);
  if (x !== b.line[0][0] || z !== b.line[0][1] || a.fin !== b.inicio) return null;
  const line = a.line.concat(b.line.slice(1));
  return { ...a, line, n: line.length, fin: b.fin, owner: undefined };
}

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
      p.y = altura(p.x, p.z);
      if (!Number.isFinite(p.y)) return null;
    }
    for (let pasada = 0; pasada < 3; pasada++) {
      const cotas = puntos.map(p => {
        const d = Math.min(8, p.s, largo - p.s);
        return d ? (interpolar(p.s - d, 'y') + 2 * p.y + interpolar(p.s + d, 'y')) / 4 : p.y;
      });
      for (const [i, y] of cotas.entries()) puntos[i].y = y;
    }
  }
  let anterior;
  for (let i = 1; i < puntos.length; i++) {
    const a = puntos[i - 1], b = puntos[i];
    const g = (b.y - a.y) / (b.s - a.s);
    if (!Number.isFinite(g) || Math.abs(g) > MAX_PENDIENTE + 1e-10) return null;
    if (i > 1 && Math.abs(g - anterior) > MAX_CAMBIO + 1e-10) return null;
    anterior = g;
  }
  function pose(m, dir = 1) {
    if (!Number.isFinite(m) || m < 0 || m > largo || ![1, -1].includes(dir) || (sentido && dir !== sentido)) return null;
    const s = dir === 1 ? m : largo - m;
    let i = tramo(s);
    if (dir < 0 && i > 0 && Math.abs(s - puntos[i].s) < 1e-9) i--;
    const a = puntos[i], b = puntos[i + 1];
    return { estimada: true, tramo: i, x: interpolar(s, 'x'), y: interpolar(s, 'y'), z: interpolar(s, 'z'),
      yaw: Math.atan2(dir * (a.x - b.x), dir * (a.z - b.z)), pendiente: dir * (b.y - a.y) / (b.s - a.s) };
  }
  const malla = calzada(puntos, width / 2);
  if (!malla) return null;
  // La red decide si hay enlace. Aquí solo se comprueba la continuidad geométrica.
  function empalma(dir, siguiente, sentidoSalida) {
    const a = pose(largo, dir), b = siguiente?.pose(0, sentidoSalida);
    return !!a && !!b && Math.cos(a.yaw - b.yaw) > -0.999999 && Math.hypot(a.x - b.x, a.z - b.z) < 1e-6 &&
      Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.pendiente - b.pendiente) <= MAX_CAMBIO + 1e-10;
  }
  function transitable(dir, red) {
    const salida = pose(largo, dir);
    if (!salida || !red || !cubierta(malla.vertices, red)) return false;
    if (!tunnel) return true;
    const borde = dir === 1 ? malla.vertices.slice(-3) : malla.vertices.slice(0, 3);
    return cubierta(borde.concat(borde.map(({ x, z }) => ({
      x: x - 4 * Math.sin(salida.yaw), z: z - 4 * Math.cos(salida.yaw),
    }))), red);
  }
  return { estimada: true, largo, puntos, pose, width, empalma, transitable, ...malla };
}

// Cada caja encierra los cuatro triángulos entre dos filas completas. Se exige
// cobertura de toda celda tocada, incluso si no contiene ningún vértice.
function cubierta(vertices, { ancho, alto, celda }) {
  if (![ancho, alto].every(n => Number.isFinite(n) && n >= 0.1) || typeof celda !== 'function') return false;
  for (let k = 0; k + 5 < vertices.length; k += 3) {
    const caja = vertices.slice(k, k + 6);
    const xs = caja.map(p => Math.floor(p.x / ancho)), zs = caja.map(p => Math.floor(p.z / alto));
    if (!xs.every(Number.isSafeInteger) || !zs.every(Number.isSafeInteger)) return false;
    const finX = Math.max(...xs), finZ = Math.max(...zs);
    for (let i = Math.min(...xs); i <= finX; i++) {
      for (let j = Math.min(...zs); j <= finZ; j++) {
        const c = celda(i, j);
        if (c?.suelo !== true || c.dibujo !== true || c.colision !== true) return false;
      }
    }
  }
  return true;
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
