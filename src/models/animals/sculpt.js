import * as T from 'three';
// Centimeters. Stitch elliptic cross sections on an X, Y or Z spine.
// The last two numbers give the radii along the remaining axes in XYZ order.
export function sculpt(build) {
  const xyz = [],
    rgb = [],
    part = [],
    color = new T.Color();
  function face(c, a, b, d, id = 0) {
    color.setHex(c);
    for (const p of [a, b, d]) {
      xyz.push(...p);
      rgb.push(color.r, color.g, color.b);
      part.push(id);
    }
  }
  function tube(axis, c, path, n = 6, id = 0) {
    const u = axis === 0 ? 1 : 0,
      v = axis === 2 ? 1 : 2;
    let prev;
    for (const [i, p] of path.entries()) {
      const ring = [];
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * Math.PI) / n,
          q = p.slice(0, 3);
        q[u] += Math.cos(a) * p[3];
        q[v] += Math.sin(a) * (p[4] ?? p[3]);
        ring.push(q);
      }
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n,
          paint = typeof c === 'function' ? c(i, j) : c;
        if (prev) {
          face(paint, prev[j], prev[k], ring[j], id);
          face(paint, prev[k], ring[k], ring[j], id);
        }
        if (!i || i === path.length - 1) face(paint, ring[j], ring[k], p.slice(0, 3), id);
      }
      prev = ring;
    }
  }
  function oval(c, x, y, z, w, h, d, id = 0, n = 6) {
    tube(
      2,
      c,
      [-0.96, -0.67, 0, 0.67, 0.96].map((f) => [
        x,
        y,
        z + d * f,
        w * Math.sqrt(1 - f * f),
        h * Math.sqrt(1 - f * f),
      ]),
      n,
      id,
    );
  }
  function point(c, a, b, r, id = 0) {
    const dir = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const u = new T.Vector3(0, 1, 0);
    if (Math.abs(dir.y) > 0.9) u.set(1, 0, 0);
    u.cross(dir).normalize().multiplyScalar(r);
    const v = dir.clone().cross(u);
    const ring = [u, v, u.clone().negate(), v.clone().negate()].map((q) => q.add(new T.Vector3(...a)).toArray());
    for (let i = 0; i < 4; i++) face(c, ring[i], ring[(i + 1) % 4], b, id);
  }
  build({ face, tube, oval, point });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.scale(0.01, 0.01, 0.01);
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 1));
  g.computeVertexNormals();
  return g;
}
