import * as T from 'three';

// Local ficticio para bailar en la playa de Spratt Bight: tarima de madera, postes con luces,
// toldo, altavoces, barra y un letrero. Modelos propios, sin logos.
export const NAME = 'Rincón del Son';
const SEED = { x: 2149, z: -5206 };

// Un punto seco y libre en la playa, cerca del centro de Spratt Bight.
export function findSpot(ctx) {
  const { space } = ctx.drive;
  // La tarima es horizontal: no basta con comprobar la altura en su centro.
  const plano = (x, z) => {
    const y = space.ground(x, z);
    for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) {
      const delta = space.ground(x + i, z + j) - y;
      if (delta > 0.13 || delta < -0.25) return false;
    }
    return true;
  };
  for (let r = 0; r <= 260; r += 12)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = SEED.x + Math.cos(a) * r,
        z = SEED.z + Math.sin(a) * r,
        pose = { x, z, yaw: 0, vehicle: 'voet' };
      if (space.shore(x, z) === 0 && space.ground(x, z) > 1.2 && space.free(pose) && !space.wall(x, z, 9) && plano(x, z)) return { x, z };
    }
  return { ...SEED };
}

// Tablones propios: franjas de madera con vetas, sin texturas de terceros.
function planks() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  for (let i = 0; i < 8; i++) {
    const y = i * 32;
    g.fillStyle = ['#8d5f2f', '#a0703a', '#94652f', '#a8763e'][i % 4];
    g.fillRect(0, y, 256, 32);
    g.fillStyle = '#5f3d1c66';
    for (let k = 0; k < 6; k++) g.fillRect((i * 97 + k * 53) % 256, y + 4 + ((k * 11) % 22), 28, 1);
    g.fillStyle = '#4a2e14';
    g.fillRect(0, y, 256, 1);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(2.5, 2);
  return map;
}

// Toldo de listas: crema y coral, como los toldos de las playas.
function awning() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f1e4c8';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#d9604f';
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 64);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(1, 1);
  return map;
}

export function venue(ctx, spot) {
  const { scene } = ctx,
    group = new T.Group(),
    y = ctx.drive.space.ground(spot.x, spot.z);
  group.name = 'baile';
  group.position.set(spot.x, y, spot.z);
  scene.add(group);
  const wood = new T.MeshLambertMaterial({ color: 0xc09560, map: planks() }),
    cloth = new T.MeshBasicMaterial({ map: awning(), side: T.DoubleSide }),
    dark = new T.MeshLambertMaterial({ color: 0x2b2f36 }),
    glow = new T.MeshBasicMaterial({ color: 0xffffff });
  const add = (geo, mat, x, yy, z) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, yy, z);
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
  // Toldo de tela con una ligera caída hacia el centro.
  const roof = new T.Mesh(new T.PlaneGeometry(10, 8, 8, 8), cloth);
  {
    const p = roof.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 5,
        z = p.getY(i) / 4;
      p.setZ(i, -0.45 * (1 - x * x) * (1 - z * z));
    }
    roof.geometry.computeVertexNormals();
  }
  roof.rotation.x = Math.PI / 2;
  roof.position.y = 3.12;
  group.add(roof);
  const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.095, 8, 6), glow, 36);
  bulbs.name = 'baile:lamps';
  const o = new T.Object3D(),
    tint = new T.Color(),
    shades = [0xffd27a, 0xff8a7a, 0x83f4dc, 0xfff1c9];
  let n = 0;
  const put = (x, yy, z) => {
    o.position.set(x, yy, z);
    o.updateMatrix();
    bulbs.setMatrixAt(n, o.matrix);
    bulbs.setColorAt(n, tint.setHex(shades[n % 4]));
    n++;
  };
  for (let i = 0; i < 9; i++) for (const z of [-3.8, 3.8]) put(-4.4 + i * 1.1, 2.95 - 0.12 * Math.sin((i / 8) * Math.PI), z);
  for (let i = 0; i < 9; i++) for (const x of [-4.8, 4.8]) put(x, 2.95 - 0.12 * Math.sin((i / 8) * Math.PI), -3.4 + i * 0.85);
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
  const dim = new T.Color(0xb8b8b8),
    lit = new T.Color(0xffffff);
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