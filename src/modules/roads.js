import * as THREE from 'three';

const COLOR = { runway: 0x4c5760, taxiway: 0x545e66, footway: 0xb9b2a2, path: 0xb49a74, track: 0xb49a74, pedestrian: 0xc4b9a4, steps: 0xb9b2a2 };
export function create({ scene, world }) {
  const pos = [], col = [];
  const quad = (a, b, c, d, k) => { for (const p of [a, b, c, c, d, a]) { pos.push(...p); col.push(k.r, k.g, k.b); } };
  for (const r of world.roads) {
    const color = new THREE.Color(COLOR[r.kind] ?? 0x63686d), line = new THREE.Color(0xf3d36b);
    for (let j = 1; j < r.line.length; j++) {
      const [ax, az] = r.line[j - 1], dx = r.line[j][0] - ax, dz = r.line[j][1] - az, L = Math.hypot(dx, dz);
      if (!L) continue;
      const n = Math.ceil(L / 6), at = (k, w, up = 0.12) => { const x = ax + (k * dx) / n + (w * dz) / L, z = az + (k * dz) / n - (w * dx) / L; return [x, world.height(x, z) + up, z]; };
      for (let k = 0; k < n; k++) {
        const w = r.width / 2;
        quad(at(k, w), at(k + 1, w), at(k + 1, -w), at(k, -w), color);
        if (r.width >= 6 && r.width <= 9 && k % 2) quad(at(k, .08, .16), at(k + 1, .08, .16), at(k + 1, -.08, .16), at(k, -.08, .16), line);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); mesh.name = 'wegen';
  scene.add(mesh);
  return { mesh };
}
