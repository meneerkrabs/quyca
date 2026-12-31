import * as T from 'three';
// Bak kleine facetten samen in één geometrie per model.
export function sculpt(build) {
  const pos = [],
    colors = [],
    v = new T.Vector3(),
    c = new T.Color(),
    e = new T.Euler();
  const shapes = {
    b: new T.BoxGeometry(),
    o: new T.OctahedronGeometry(),
    r: new T.DodecahedronGeometry(),
    t: new T.CylinderGeometry(0.7, 1, 1, 7),
    s: new T.ConeGeometry(1, 1, 6),
  };
  build((key, color, x, y, z, w, h, d, roll = 0, pitch = 0, yaw = 0) => {
    const g = shapes[key],
      p = g.attributes.position;
    c.set(color);
    e.set(pitch, yaw, roll);
    for (let i = 0; i < (g.index?.count ?? p.count); i++) {
      v.fromBufferAttribute(p, g.index ? g.index.getX(i) : i);
      v.set(v.x * w, v.y * h, v.z * d).applyEuler(e);
      pos.push(v.x + x, v.y + y, v.z + z);
      colors.push(c.r, c.g, c.b);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
export function mesh(build) {
  return new T.Mesh(sculpt(build), new T.MeshLambertMaterial({ vertexColors: true }));
}
export function dispose(root) {
  root.traverse((m) => {
    m.geometry?.dispose();
    m.material?.map?.dispose();
    m.material?.dispose();
    if (m.isInstancedMesh) m.dispose();
  });
  root.removeFromParent();
}
export function skiff() {
  return mesh((add) => {
    for (let i = 0; i < 9; i++) {
      const w = 2.25 - 0.08 * Math.max(i - 4, 0) ** 2,
        z = 2.4 - i * 0.6;
      add('b', 0x116782, 0, 0.18, z, w, 0.6, 0.61);
      add('b', 0xfff3cf, 0, 0.52, z, w + 0.08, 0.12, 0.61);
      for (const sign of [-1, 1]) add('b', 0xf66d37, (sign * w) / 2, 0.66, z, 0.09, 0.15, 0.64);
    }
    for (const z of [-1.5, 1]) add('b', 0x97522b, 0, 0.8, z, 2, 0.13, 0.35);
    add('b', 0x132839, 0, 0.6, 2.86, 0.58, 1.05, 0.6);
    for (const x of [-0.92, 0.92]) for (const z of [-1.3, 1.2]) add('b', 0xe7ffff, x, 1.62, z, 0.06, 2, 0.06);
    // Stuurhut met contrasterende patrijspoorten en reddingsboei.
    add('b', 0x0e8998, 0, 2.85, 0, 2.32, 0.18, 3.56);
    add('b', 0xffca43, 0, 2.96, 0, 0.37, 0.06, 3.58);
    for (const sign of [-1, 1]) {
      add('b', 0xf8f5df, 0, 1.66, sign * 1.66, 2.02, 2.17, 0.1);
      add('b', 0xf8f5df, sign * 0.985, 1.66, 0, 0.09, 2.17, 3.31);
      for (const i of [-1, 1]) {
        add('b', 0x115264, i * 0.46, 2.2, sign * 1.73, 0.84, 0.81, 0.09);
        add('b', 0x155264, sign * 1.04, 2.2, i * 0.75, 0.07, 0.81, 1.36);
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * i) / 6;
      add(
        'b',
        i % 3 ? 0xf64719 : 0xfff7d6,
        Math.cos(a) * 0.36,
        1.27 + Math.sin(a) * 0.36,
        1.78,
        0.13,
        0.21,
        0.14,
        a,
      );
    }
    add('t', 0xf2ffff, 0.74, 3.29, 1, 0.026, 0.91, 0.026);
    add('b', 0xffb023, 0.74, 3.58, 1.24, 0.04, 0.33, 0.52);
    add('b', 0x2282cf, 0.74, 3.51, 1.24, 0.05, 0.13, 0.52);
    add('b', 0xe52840, 0.74, 3.4, 1.24, 0.05, 0.08, 0.52);
  });
}
export function tackle(isRod) {
  return mesh((add) => {
    if (isRod) {
      add('t', 0x522d25, 0.42, -0.23, -1.15, 0.024, 1.65, 0.024, 0.23, -1.21);
      add('t', 0xfabe38, 0.5, -0.36, -0.75, 0.05, 0.18, 0.05, 0.23, -1.21);
    } else add('t', 0xf6ca56, 0.34, -0.21, -0.76, 0.09, 0.12, 0.09, 0.89);
    add('b', 0xf6fffa, 0.28, -0.34, -4, 0.009, 5, 0.009, 0, 1.45);
    add('t', 0xff4321, 0.28, -0.64, -6.46, 0.089, 0.32, 0.089);
    add('t', 0xffefaf, 0.28, -0.51, -6.46, 0.08, 0.15, 0.08);
    for (let i = 0; i < 14; i++)
      add(
        'o',
        0x94f9fe,
        0.28 + 0.32 * Math.cos(i * 0.45),
        -0.74,
        -6.46 + 0.32 * Math.sin(i * 0.45),
        0.083,
        0.008,
        0.025,
        0,
        0,
        -i * 0.45 - 1.57,
      );
  });
}
export function wake() {
  const foam = mesh((add) => {
    for (let i = 0; i < 42; i++)
      for (const side of [-1, 1]) {
        const z = i * 0.22;
        add(
          'o',
          i % 3 ? 0xbafffa : 0xebffff,
          side * (0.91 + z * 0.32 + 0.13 * Math.sin(i * 17)),
          0.19 + 0.055 * Math.cos(i * 20),
          1 + z,
          0.13 + 0.1 * Math.cos(i),
          0.08,
          0.38,
          0,
          -0.17,
          0.29 * side,
        );
        if (i < 28) add('o', 0x82ecf1, 0.45 * Math.sin(i), 0.17, 3 + z, 0.48, 0.05, 0.35);
      }
  });
  foam.material.transparent = true;
  foam.material.opacity = 0.58;
  return foam;
}
