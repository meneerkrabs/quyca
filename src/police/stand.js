// El puesto de control: conos, barrera a rayas y placa POLICÍA en el hombrillo, todo en una sola malla.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shoulder } from './model.js';

export const FAR = 150; // más lejos no se dibuja
const ORANGE = 0xff6a13,
  WHITE = 0xf4f4ee,
  RED = 0xd62f2f,
  GREY = 0x39434a;

// La franja de arriba es blanca (para las piezas de color liso); abajo está la placa.
function texture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 256, 32);
  c.fillStyle = '#12306b';
  c.fillRect(0, 32, 256, 64);
  c.strokeStyle = '#fff';
  c.lineWidth = 4;
  c.strokeRect(4, 36, 248, 56);
  c.fillStyle = '#fff';
  c.font = 'bold 46px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('POLICÍA', 128, 66);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// `at` es el puesto del agente, `side` el lado de la vía (1 derecho, -1 izquierdo).
export function stand({ scene }, at, yaw, side, ground) {
  const parts = [],
    base = ground(at.x, at.z),
    color = new T.Color();
  // x: metros desde el agente alejándose de la vía; z: metros contra el sentido de la marcha.
  function world(x, z) {
    const s = shoulder(at.x, at.z, yaw, side * x);
    return { x: s.x + Math.sin(yaw) * z, z: s.z + Math.cos(yaw) * z };
  }
  function add(g, hex, x, y, z, plate = false) {
    const w = world(x, z);
    g.rotateY(yaw).translate(w.x - at.x, y + ground(w.x, w.z) - base, w.z - at.z);
    const n = g.attributes.position.count,
      colors = new Float32Array(3 * n),
      uv = g.attributes.uv;
    color.setHex(hex);
    for (let i = 0; i < n; i++) {
      color.toArray(colors, 3 * i);
      if (plate) uv.setY(i, (uv.getY(i) * 2) / 3);
      else uv.setXY(i, 0.5, 0.9);
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  // Conos en el borde del asfalto.
  for (const z of [4.2, 2.6, 1, -0.6]) {
    add(new T.BoxGeometry(0.4, 0.06, 0.4), ORANGE, -1.25, 0.03, z);
    add(new T.ConeGeometry(0.17, 0.65, 10), ORANGE, -1.25, 0.38, z);
    add(new T.CylinderGeometry(0.075, 0.108, 0.13, 10, 1, true), WHITE, -1.25, 0.37, z);
  }
  // Barrera junto al agente: dos postes, tabla a rayas y la placa encima.
  const mid = 1.2,
    z = -1.5;
  for (const dx of [-0.7, 0.7]) {
    add(new T.BoxGeometry(0.09, 2.55, 0.09), GREY, mid + dx, 1.275, z);
    add(new T.BoxGeometry(0.16, 0.06, 0.55), GREY, mid + dx, 0.03, z);
  }
  for (let i = 0; i < 8; i++)
    add(new T.BoxGeometry(0.2, 0.26, 0.11), i % 2 ? WHITE : RED, mid + side * (i - 3.5) * 0.2, 0.8, z);
  add(new T.BoxGeometry(1.55, 0.54, 0.06), WHITE, mid, 2.28, z);
  add(new T.PlaneGeometry(1.5, 0.5), 0xffffff, mid, 2.28, z + 0.035, true);
  add(new T.PlaneGeometry(1.5, 0.5).rotateY(Math.PI), 0xffffff, mid, 2.28, z - 0.035, true);

  const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshLambertMaterial({ map: texture(), vertexColors: true }));
  for (const g of parts) g.dispose();
  mesh.name = 'police:stand';
  mesh.position.set(at.x, base, at.z);
  scene.add(mesh);
  return (camera) => {
    mesh.visible = !camera || Math.hypot(camera.position.x - at.x, camera.position.z - at.z) <= FAR;
  };
}
