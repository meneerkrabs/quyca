import * as T from 'three';

// Local ficticio para bailar en la playa de Spratt Bight: tarima de madera, postes con luces,
// altavoces, barra y un letrero. Modelos propios, sin logos.
export const NAME = 'Rincón del Son';
const SEED = { x: 2149, z: -5206 };

// Un punto seco y libre en la playa, cerca del centro de Spratt Bight.
export function findSpot(ctx) {
  const { space } = ctx.drive;
  for (let r = 0; r <= 260; r += 12)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = SEED.x + Math.cos(a) * r,
        z = SEED.z + Math.sin(a) * r,
        pose = { x, z, yaw: 0, vehicle: 'voet' };
      if (space.shore(x, z) === 0 && space.ground(x, z) > 1.2 && space.free(pose) && !space.wall(x, z, 9)) return { x, z };
    }
  return { ...SEED };
}

export function venue(ctx, spot) {
  const { scene } = ctx,
    group = new T.Group(),
    y = ctx.drive.space.ground(spot.x, spot.z);
  group.name = 'baile';
  group.position.set(spot.x, y, spot.z);
  scene.add(group);
  const wood = new T.MeshLambertMaterial({ color: 0x8a5a2b }),
    dark = new T.MeshLambertMaterial({ color: 0x2b2f36 }),
    glow = new T.MeshBasicMaterial({ color: 0xffd27a });
  const add = (geo, mat, x, yy, z, ry = 0) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, yy, z);
    m.rotation.y = ry;
    group.add(m);
    return m;
  };
  add(new T.BoxGeometry(10, 0.14, 8), wood, 0, 0.07, 0);
  add(new T.BoxGeometry(10.1, 0.05, 8.1), dark, 0, 0.005, 0);
  for (const [x, z] of [
    [-4.8, -3.8],
    [4.8, -3.8],
    [-4.8, 3.8],
    [4.8, 3.8],
  ])
    add(new T.CylinderGeometry(0.08, 0.1, 3.1, 8), dark, x, 1.55, z);
  add(new T.BoxGeometry(9.8, 0.1, 0.1), dark, 0, 3.1, -3.8);
  add(new T.BoxGeometry(9.8, 0.1, 0.1), dark, 0, 3.1, 3.8);
  add(new T.BoxGeometry(0.1, 0.1, 7.8), dark, -4.8, 3.1, 0);
  add(new T.BoxGeometry(0.1, 0.1, 7.8), dark, 4.8, 3.1, 0);
  const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.075, 8, 6), glow, 36);
  bulbs.name = 'baile:lamps';
  const o = new T.Object3D();
  let n = 0;
  for (let i = 0; i < 9; i++)
    for (const z of [-3.8, 3.8]) {
      o.position.set(-4.4 + i * 1.1, 2.95 - 0.12 * Math.sin((i / 8) * Math.PI), z);
      o.updateMatrix();
      bulbs.setMatrixAt(n++, o.matrix);
    }
  for (let i = 0; i < 9; i++)
    for (const x of [-4.8, 4.8]) {
      o.position.set(x, 2.95 - 0.12 * Math.sin((i / 8) * Math.PI), -3.4 + i * 0.85);
      o.updateMatrix();
      bulbs.setMatrixAt(n++, o.matrix);
    }
  bulbs.count = n;
  group.add(bulbs);
  add(new T.BoxGeometry(0.7, 1.1, 0.55), dark, -4.2, 0.69, -3.3);
  add(new T.BoxGeometry(0.7, 1.1, 0.55), dark, 4.2, 0.69, -3.3);
  add(new T.BoxGeometry(3.4, 1.0, 0.7), wood, 0, 0.64, -3.4);
  add(new T.BoxGeometry(3.6, 0.06, 0.9), dark, 0, 1.17, -3.4);
  // Letrero con el nombre del local: texto propio, siempre en español.
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const g2 = canvas.getContext('2d');
  g2.fillStyle = '#1d1b18';
  g2.fillRect(0, 0, 512, 128);
  g2.fillStyle = '#ffd27a';
  g2.font = 'bold 64px system-ui';
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  g2.fillText(NAME, 256, 66);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const sign = add(new T.PlaneGeometry(3.2, 0.8), new T.MeshBasicMaterial({ map, side: T.DoubleSide }), 0, 3.6, -3.8);
  sign.name = 'baile:sign';
  const dim = new T.Color(0x6b5a3a),
    lit = new T.Color(0xffd27a);
  return {
    group,
    center: { x: spot.x, z: spot.z, y },
    pulse(phase) {
      glow.color.copy(dim).lerp(lit, Math.max(0, 1 - phase) ** 2);
    },
    update(camera) {
      group.visible = Math.hypot(camera.position.x - spot.x, camera.position.z - spot.z) < 240;
    },
  };
}
