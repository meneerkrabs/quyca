import * as T from 'three';
import { PITCH } from './model.js';
import { toWorld } from './model.js';

// Cancha de fútbol playa en Spratt Bight: arena rastrillada con líneas, dos arcos con red, banderas
// de esquina, un letrero y el balón. Modelos y texturas propios, dibujados en un canvas.
export const SIGN = ['Fútbol playa', 'Spratt Bight · tres contra tres'];
const MARGIN = 1;

// Une geometrías en una sola malla con color por vértice: menos draw calls en el teléfono.
export function merge(parts) {
  const pos = [], nor = [], col = [], c = new T.Color();
  for (const { geometry, color = 0xffffff, matrix } of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    const p = g.attributes.position, n = g.attributes.normal;
    c.setHex(color);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
    geometry.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}
const mat = (x, y, z, ry = 0) => new T.Matrix4().makeRotationY(ry).setPosition(x, y, z);

// Arena rastrillada con las líneas de la cancha: 22 x 14 m con un metro de margen, a 32 px por metro.
function courtTexture() {
  const px = 32, W = (PITCH.length + 2 * MARGIN) * px, H = (PITCH.width + 2 * MARGIN) * px;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.fillStyle = '#efd58f';
  g.fillRect(0, 0, W, H);
  // Vetas suaves de rastrillo.
  g.fillStyle = '#e8cc8455';
  for (let y = 0; y < H; y += 9) g.fillRect(0, y + ((y / 9) % 3), W, 2);
  g.fillStyle = '#f7e3a633';
  for (let y = 4; y < H; y += 9) g.fillRect(0, y, W, 1);
  const m = MARGIN * px, L = PITCH.length * px, Wd = PITCH.width * px, cx = W / 2, cy = H / 2;
  g.strokeStyle = '#fffdf5';
  g.lineWidth = 4;
  g.strokeRect(m + 2, m + 2, L - 4, Wd - 4);
  g.beginPath();
  g.moveTo(cx, m);
  g.lineTo(cx, m + Wd);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, 2 * px, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#fffdf5';
  g.beginPath();
  g.arc(cx, cy, 5, 0, Math.PI * 2);
  g.fill();
  // Área chica: un rectángulo delante de cada arco.
  for (const side of [0, 1]) {
    const x0 = side ? m + L - 2.5 * px : m;
    g.strokeRect(x0, cy - 2.5 * px, 2.5 * px, 5 * px);
  }
  // Banderas de esquina: un arco pequeño.
  for (const [x, y, a0] of [[m, m, 0], [m + L, m, Math.PI / 2], [m + L, m + Wd, Math.PI], [m, m + Wd, -Math.PI / 2]]) {
    g.beginPath();
    g.arc(x, y, 0.5 * px, a0, a0 + Math.PI / 2);
    g.stroke();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Red: una trama de hilos transparente.
function netTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#ffffffd0';
  g.lineWidth = 2;
  for (let i = 0; i <= 128; i += 16) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 128);
    g.moveTo(0, i);
    g.lineTo(128, i);
    g.stroke();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

// Balón propio: esfera clara con manchas oscuras, como los de playa.
function ballTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fbfaf3';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1d2a3a';
  for (let i = 0; i < 12; i++) {
    const x = (i % 6) * 42 + (i % 2) * 21, y = i < 6 ? 34 : 94;
    g.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13);
    }
    g.closePath();
    g.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function signTexture(lines) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#0f5c63';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#ffce7a';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = '#fff8e6';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 50px system-ui';
  g.fillText(lines[0], 256, 48);
  g.fillStyle = '#ffce7a';
  g.font = '600 26px system-ui';
  g.fillText(lines[1], 256, 96, 470);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// `ground(x, z)` es el suelo visible; `sgn` vale -1 cuando el eje corto de la cancha apunta al mar.
export function venue(ctx, spot, ground) {
  const { scene } = ctx, sgn = Math.sign(spot.vx * -spot.uz + spot.vz * spot.ux) || 1;
  const group = new T.Group();
  group.name = 'futbol';
  group.position.set(spot.x, spot.y, spot.z);
  group.rotation.y = Math.atan2(-spot.uz, spot.ux);
  scene.add(group);
  const local = (u, v) => toWorld(spot, u, v);
  const height = (u, v) => ground(local(u, v).x, local(u, v).z);
  // Superficie: sigue el terreno, cuatro centímetros por encima de la arena.
  const L = PITCH.length + 2 * MARGIN, W = PITCH.width + 2 * MARGIN;
  const surface = new T.PlaneGeometry(L, W, L, W).rotateX(-Math.PI / 2);
  {
    const p = surface.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getZ(i) * sgn;
      p.setY(i, height(u, v) - spot.y + 0.04);
    }
    surface.computeVertexNormals();
  }
  const court = new T.Mesh(surface, new T.MeshLambertMaterial({ map: courtTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  court.name = 'futbol:court';
  group.add(court);
  // Arcos: postes y travesaño blancos; redes detrás, a los lados y arriba.
  const half = PITCH.length / 2, g = PITCH.goal / 2, bar = PITCH.bar, net = PITCH.net, r = 0.06;
  const frames = [], nets = [], flags = [];
  for (const side of [-1, 1]) {
    const u = side * half, y0 = height(u, 0);
    for (const v of [-g, g]) frames.push({ geometry: new T.CylinderGeometry(r, r, bar + 0.1, 8), matrix: mat(u, y0 - spot.y + (bar + 0.1) / 2, v * sgn) });
    frames.push({ geometry: new T.CylinderGeometry(r, r, PITCH.goal + 0.12, 8).rotateX(Math.PI / 2), matrix: mat(u, y0 - spot.y + bar, 0) });
    // Red: plano de atrás y dos laterales, más la cubierta.
    const back = new T.PlaneGeometry(PITCH.goal, bar).rotateY(Math.PI / 2);
    const yNet = y0 - spot.y + bar / 2;
    nets.push({ geometry: back, matrix: mat(u + side * net, yNet, 0) });
    for (const v of [-g, g]) nets.push({ geometry: new T.PlaneGeometry(net, bar), matrix: mat(u + side * net / 2, yNet, v * sgn) });
    nets.push({ geometry: new T.PlaneGeometry(net, PITCH.goal).rotateX(-Math.PI / 2), matrix: mat(u + side * net / 2, y0 - spot.y + bar, 0) });
    // Palo del banderín de esquina: en cada esquina de la línea de gol.
    for (const v of [-W / 2 + MARGIN, W / 2 - MARGIN]) {
      const y1 = height(u, v);
      frames.push({ geometry: new T.CylinderGeometry(0.025, 0.03, 1.5, 6), color: 0xf2f2ea, matrix: mat(u, y1 - spot.y + 0.75, v * sgn) });
      flags.push({ geometry: new T.PlaneGeometry(0.45, 0.3).translate(0.225, 0, 0), color: side > 0 ? 0xffce7a : 0xf55949, matrix: mat(u, y1 - spot.y + 1.3, v * sgn, sgn > 0 ? Math.PI / 2 : -Math.PI / 2) });
    }
  }
  // Letrero a un costado, hacia tierra adentro, con dos postes de madera. Mira hacia donde se llega
  // desde el pueblo, así que quien viene ve el nombre antes de rodearlo.
  const su = 0, sv = W / 2 + 1.6, sy = height(su, sv) - spot.y;
  for (const v of [-1.4, 1.4]) frames.push({ geometry: new T.CylinderGeometry(0.07, 0.08, 2.4, 8), color: 0x6b4a2b, matrix: mat(su + v, sy + 1.2, sv * sgn) });
  frames.push({ geometry: new T.BoxGeometry(3.2, 0.9, 0.08), color: 0x0b3f45, matrix: mat(su, sy + 2.1, sv * sgn) });
  const frameMesh = new T.Mesh(merge(frames), new T.MeshLambertMaterial({ vertexColors: true }));
  frameMesh.name = 'futbol:frames';
  frameMesh.userData.static = true;
  group.add(frameMesh);
  // Los postes son sólidos: quien pase a pie no los atraviesa.
  const posts = [];
  for (const side of [-1, 1]) for (const v of [-g, g]) posts.push(toWorld(spot, side * half, v));
  for (const v of [-1.4, 1.4]) posts.push(toWorld(spot, v, sv * sgn));
  const netMap = netTexture();
  const netMesh = new T.Mesh(merge(nets), new T.MeshBasicMaterial({ map: netMap, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false }));
  netMesh.name = 'futbol:nets';
  netMesh.userData.static = true;
  group.add(netMesh);
  const flagMesh = new T.Mesh(merge(flags), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  flagMesh.name = 'futbol:flags';
  flagMesh.userData.static = true;
  group.add(flagMesh);
  const sign = new T.Mesh(new T.PlaneGeometry(3.1, 0.8), new T.MeshBasicMaterial({ map: signTexture(SIGN), side: T.DoubleSide }));
  sign.name = 'futbol:sign';
  // Mira hacia tierra adentro, un poco por delante del tablero.
  sign.position.set(su, sy + 2.1, sv * sgn + sgn * 0.05);
  sign.rotation.y = sgn > 0 ? 0 : Math.PI;
  sign.userData.static = true;
  group.add(sign);
  // Balón y su sombra.
  const ball = new T.Mesh(new T.SphereGeometry(0.22, 14, 12), new T.MeshLambertMaterial({ map: ballTexture() }));
  ball.name = 'futbol:ball';
  group.add(ball);
  const shadow = new T.Mesh(new T.CircleGeometry(0.27, 14).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x1c1721, transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.name = 'futbol:shadow';
  group.add(shadow);
  // El aro es una guía visual sobre la arena. No altera el tamaño ni los contactos del balón.
  const ring = new T.Mesh(new T.RingGeometry(.34, .46, 32).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color:0x072437, depthWrite:false }));
  ring.name = 'futbol:ring';
  group.add(ring);
  return {
    group,
    sgn,
    posts,
    sign: { u: su, v: sv * sgn },
    // Coloca el balón en coordenadas de cancha; rueda según lo recorrido.
    ball(u, v, y, vu, vv, dt) {
      const gy = height(u, v) - spot.y;
      ball.position.set(u, gy + y, v * sgn);
      ball.rotation.x += (vv * dt) / 0.22;
      ball.rotation.z -= (vu * dt) / 0.22;
      shadow.position.set(u, gy + 0.06, v * sgn);
      const k = 1 + Math.max(0, y - 0.22) * 0.35;
      shadow.scale.setScalar(k);
      shadow.material.opacity = 0.58 / k;
      ring.position.set(u, gy + .085, v * sgn);
    },
    hideBall() {
      ball.visible = shadow.visible = ring.visible = false;
    },
    showBall() {
      ball.visible = shadow.visible = ring.visible = true;
    },
    update(camera) {
      group.visible = Math.hypot(camera.position.x - spot.x, camera.position.z - spot.z) < 180;
    },
  };
}
