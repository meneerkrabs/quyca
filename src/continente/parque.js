import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import { inside } from '../world.js';

export const centro = { x: 863155, z: 983104 };
export function distancia(x, z, p) {
  let d = Infinity;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = p[i - 1],
      u = p[i][0] - a,
      v = p[i][1] - b;
    const f = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
    d = Math.min(d, (x - a - f * u) ** 2 + (z - b - f * v) ** 2);
  }
  return Math.sqrt(d);
}

export function superficie(borde, huecos, y) {
  const anillo = (p) => p.map(([x, z]) => new Vector2(x, z));
  const exterior = anillo(borde),
    interiores = huecos.map(anillo);
  const caras = ShapeUtils.triangulateShape(exterior, interiores);
  const g = new BufferGeometry();
  g.setIndex(caras.flatMap(([a, b, c]) => [a, c, b]));
  g.setAttribute(
    'position',
    new Float32BufferAttribute(
      [...exterior, ...interiores.flat()].flatMap((p) => [p.x, y, p.y]),
      3,
    ),
  );
  g.computeVertexNormals();
  return g;
}

export function parque(d) {
  const [X, Z] = d.origen,
    lago = d.agua[0][1],
    isla = d.isla[0][1];
  // Mediana de GLO-30 en los vértices de la orilla, no una batimetría.
  const nivel = 2551.16,
    suelo = nivel + 0.34;
  const dentro = (x, z) => inside(x - X, z - Z, d.borde);
  function terreno(x, z, h) {
    x -= X;
    z -= Z;
    if (Math.abs(x) > 900 || Math.abs(z) > 960) return h;
    if (inside(x, z, lago) || distancia(x, z, lago) < 46) return nivel - 2;
    if (inside(x, z, d.borde)) return suelo;
    const f = Math.min(1, Math.max(0, (distancia(x, z, d.borde) - 158) / 85));
    return suelo + (h - suelo) * f;
  }
  function altura(x, z, h) {
    if (!dentro(x, z)) return terreno(x, z, h);
    for (const [, p, w] of d.puente) if (distancia(x - X, z - Z, p) <= w / 2) return suelo + 0.16;
    return suelo + 0.025;
  }
  const celdas = new Map(),
    clave = (x, z) => Math.floor(x / 12) * 1000 + Math.floor(z / 12);
  function registrar(x, z, radio, kind, id) {
    const k = clave(x, z);
    if (!celdas.has(k)) celdas.set(k, []);
    celdas.get(k).push([x, z, radio, kind, id]);
  }
  for (const [, [[x, z]]] of d.arbol) registrar(x, z, 0.24, 'tree', 'tree');
  // La base mide 11 cm de lado. Cubrir las esquinas, no el reflector a cinco metros.
  for (const [id, [[x, z]]] of d.luz) registrar(x, z, 0.078, 'poste', id);
  function contacto(x, z, r) {
    x -= X;
    z -= Z;
    if (Math.abs(x) > 800 || Math.abs(z) > 850) return;
    for (const [id, p] of d.reja) if (distancia(x, z, p) < r + 0.045) return { kind: 'reja', id };
    for (const [id, p] of d.edificio)
      if (inside(x, z, p) || distancia(x, z, p) < r) return { kind: 'building', id };
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const lista = celdas.get(clave(x, z) + i * 1000 + j);
        if (lista)
          for (const [u, v, radio, kind, id] of lista)
            if ((x - u) ** 2 + (z - v) ** 2 < (r + radio) ** 2)
              return { kind, id, dx: x - u, dz: z - v };
      }
    if (
      ((inside(x, z, lago) && !inside(x, z, isla)) ||
        distancia(x, z, lago) < r ||
        distancia(x, z, isla) < r) &&
      !d.puente.some(([, p, a]) => distancia(x, z, p) < a / 2 - r)
    )
      return { kind: 'agua', id: d.agua[0][0] };
  }
  const bancas = [...d.banca.map((e) => e[1][0]), [82, -24], [59, 16], [27, 138], [168, -312]];
  const vias = new Set([...d.senda, ...d.puente].map((e) => String(e[0])));
  return {
    d,
    ventas: [
      [80, -10.6],
      [46, 85],
    ],
    bancas,
    vias,
    nivel,
    suelo,
    dentro,
    terreno,
    altura,
    contacto,
  };
}
