import * as T from 'three';
// El mismo lote de muebles produce las cajas de colisión en ambos perfiles.
export function barreras(root) {
  const obstaculos = [],
    mat = new T.Matrix4();
  root.traverse((m) => {
    if (!m.isInstancedMesh) return;
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, mat);
      const a = mat.elements;
      if (a[13] + a[5] / 2 < 0.12 || a[13] - a[5] / 2 > 1.84) continue;
      obstaculos.push([a[12] - a[0] / 2, a[14] - a[10] / 2, a[12] + a[0] / 2, a[14] + a[10] / 2]);
    }
  });
  return obstaculos;
}
export function mover(p, lateral, frente, dt, paredes) {
  const d = (2.7 * dt) / Math.max(1, Math.hypot(lateral, frente)),
    n = Math.max(1, Math.ceil(d / 0.09));
  const u = Math.cos(p.yaw),
    v = Math.sin(p.yaw);
  const dx = ((lateral * u - frente * v) * d) / n,
    dz = ((-frente * u - lateral * v) * d) / n;
  const libre = (x, z) =>
    !paredes.some(([a, b, c, e]) => x > a - 0.23 && x < c + 0.23 && z > b - 0.23 && z < e + 0.23);
  for (let i = 0; i < n; i++) {
    if (libre(p.x + dx, p.z)) p.x += dx;
    if (libre(p.x, p.z + dz)) p.z += dz;
  }
}
