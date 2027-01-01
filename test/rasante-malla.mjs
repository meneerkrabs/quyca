import * as T from 'three';

// Misma verificación geométrica en Node y en Chrome, sin depender de la cámara.
export function comprobar(p) {
  const o = p.puntos[0], geo = new T.BufferGeometry();
  const xyz = p.vertices.flatMap(v => [v.x - o.x, v.y - o.y, v.z - o.z]);
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setIndex(p.indices);
  geo.computeBoundingSphere();
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0x80b9bd }));
  const ray = new T.Raycaster();
  let error = 0;
  for (const dir of [1, -1]) {
    for (let i = 1; i < 100; i++) {
      const a = p.pose(p.largo * i / 100, dir);
      const x = a.x + 0.5 * Math.cos(a.yaw), z = a.z - 0.5 * Math.sin(a.yaw);
      const y = p.piso(x, z, a.tramo);
      ray.set(new T.Vector3(x - o.x, a.y - o.y + 10, z - o.z), new T.Vector3(0, -1, 0));
      const [hit] = ray.intersectObject(mesh);
      if (!hit || !Number.isFinite(y)) throw Error(`Sin piso: ${dir} ${i}`);
      error = Math.max(error, Math.abs(hit.point.y + o.y - y));
    }
  }
  return { mesh, error };
}
