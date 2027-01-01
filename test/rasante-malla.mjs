import * as T from 'three';

// Misma verificación geométrica en Node y en Chrome, sin depender de la cámara.
export function comprobar(p, poses) {
  const o = p.puntos[0], geo = new T.BufferGeometry();
  const xyz = p.vertices.flatMap(v => [v.x - o.x, v.y - o.y, v.z - o.z]);
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setIndex(p.indices);
  geo.computeBoundingSphere();
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0x80b9bd }));
  const ray = new T.Raycaster();
  let error = 0;
  // Reservar espacio para los dos ejes del vehículo en los extremos.
  poses ??= [1, -1].flatMap(dir => Array.from({ length: 99 }, (_, i) =>
    p.pose(1.5 + (p.largo - 3) * i / 98, dir)));
  for (const a of poses) {
    for (const l of [-0.75, 0.75]) for (const f of [-1.2, 1.2]) {
      const x = a.x + l * Math.cos(a.yaw) - f * Math.sin(a.yaw);
      const z = a.z - l * Math.sin(a.yaw) - f * Math.cos(a.yaw);
      const y = p.piso(x, z, a.tramo);
      ray.set(new T.Vector3(x - o.x, a.y - o.y + 10, z - o.z), new T.Vector3(0, -1, 0));
      const [hit] = ray.intersectObject(mesh);
      if (!hit || !Number.isFinite(y)) throw Error(`Sin piso: ${a.tramo} ${l} ${f}`);
      error = Math.max(error, Math.abs(hit.point.y + o.y - y));
    }
  }
  return { mesh, error };
}
