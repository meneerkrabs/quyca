import * as T from 'three';
import { place } from '../props/place.js';
import { model } from '../props/models.js';
import { signs } from '../props/signs.js';

const cell = (x) => Math.floor(x / 250),
  key = (x, z) => x * 65536 + z;
export function create(ctx) {
  const start = performance.now(),
    lamps = [],
    matrix = new T.Matrix4(),
    low = ctx.quality === 'laag';
  ctx.scene.getObjectByName('wegen')?.traverse((m) => {
    if (m.isInstancedMesh)
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, matrix);
        lamps.push(new T.Vector3().setFromMatrixPosition(matrix));
      }
  });
  const items = place(ctx.world, ctx.trunks, lamps, ctx.reserved),
    blocks = new Map();
  for (const p of items) {
    if (p.solid) ctx.trunks.push({ x: p.x, z: p.z, r: p.solid });
    const k = key(cell(p.x), cell(p.z));
    if (!blocks.has(k)) blocks.set(k, []);
    blocks.get(k).push(p);
  }
  const placementMs = performance.now() - start;
  const group = new T.Group();
  group.name = 'props';
  ctx.scene.add(group);
  const plain = new T.MeshLambertMaterial(),
    pool = {},
    templates = new Map();
  function batch(id, geo, capacity, mat = plain) {
    const mesh = new T.InstancedMesh(geo, mat, capacity);
    mesh.castShadow = mesh.receiveShadow = mat.isMeshLambertMaterial === true;
    mesh.count = 0;
    mesh.frustumCulled = false;
    group.add(mesh);
    pool[id] = { mesh, capacity, cost: geo.index.count / 3 };
  }
  const factor = low ? 1 : 3;
  batch('box', new T.BoxGeometry(), 4200 * factor);
  batch('tube', new T.CylinderGeometry(0.5, 0.5, 1, 8), 1600 * factor);
  batch('ball', new T.SphereGeometry(0.5, 8, 5), 800 * factor);
  batch('shade', new T.ConeGeometry(0.5, 1, 12), 160 * factor);
  batch('ring', new T.TorusGeometry(0.46, 0.04, 4, 14), 120 * factor);
  for (const [id, mat] of Object.entries(signs(ctx.t))) batch(id, new T.PlaneGeometry(), 96, mat);
  const palette = [0x059999, 0xf25437, 0x166faf, 0xffb51d].map((n) => new T.Color(n));
  const visible = [];
  const base = new T.Matrix4(),
    wire = new T.Object3D(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    dark = new T.Color(0x242833);
  let px = Infinity,
    pz = Infinity, view,
    left;
  function emit(batch, m, color) {
    const { mesh, cost } = batch;
    if (left < cost || mesh.count >= batch.capacity) return;
    mesh.setMatrixAt(mesh.count, m);
    mesh.setColorAt(mesh.count++, color);
    left -= cost;
  }
  function cable(p, near) {
    const q = p.to,
      n = near ? 9 : 5;
    for (const offset of near ? [-0.6, 0.6] : [0]) {
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        b.set(
          p.x + (q.x - p.x) * t + offset * ((1 - t) * Math.cos(p.yaw) + t * Math.cos(q.yaw)),
          p.y + (q.y - p.y) * t + 7.96 - 4.6 * t * (1 - t),
          p.z + (q.z - p.z) * t - offset * ((1 - t) * Math.sin(p.yaw) + t * Math.sin(q.yaw)),
        );
        if (i) {
          wire.position.lerpVectors(a, b, 0.5);
          wire.lookAt(b);
          wire.scale.set(0.039, 0.039, a.distanceTo(b) + 0.01);
          wire.updateMatrix();
          emit(pool.box, wire.matrix, dark);
        }
        a.copy(b);
      }
    }
  }
  function update() {
    const { x, z } = ctx.camera.position;
    if (view === ctx.gfx?.view && (px - x) ** 2 + (pz - z) ** 2 < 25) return;
    view = ctx.gfx?.view;
    const scale = (view ?? 1) / (low ? 1 : 1.25);
    const reach = Math.min(250, 240 * scale);
    px = x;
    pz = z;
    left = low ? 50000 : 150000;
    for (const mesh of group.children) mesh.count = 0;
    visible.length = 0;
    for (let i = cell(x) - 1; i <= cell(x) + 1; i++)
      for (let j = cell(z) - 1; j <= cell(z) + 1; j++)
        for (const p of blocks.get(key(i, j)) || []) {
          p.d = (p.x - x) ** 2 + (p.z - z) ** 2;
          if (p.d < reach ** 2) visible.push(p);
        }
    visible.sort((a, b) => a.d - b.d);
    for (const p of visible) {
      const near = p.d < ((low ? 47 : 77) * scale) ** 2,
        color = palette[Math.floor(Math.abs(p.x)) % 4],
        id = p.kind + near;
      if (!templates.has(id)) {
        const parts = model(p.kind, near);
        templates.set(id, { parts, cost: parts.reduce((s, a) => s + pool[a.shape].cost, 0) });
      }
      const { parts, cost } = templates.get(id);
      if (left < cost) break;
      base.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
      for (const part of parts)
        emit(pool[part.shape], matrix.multiplyMatrices(base, part.matrix), part.color ?? color);
      if (p.to && (p.to.x - x) ** 2 + (p.to.z - z) ** 2 < reach ** 2) cable(p, near);
      if (p.moored)
        for (const [i, q] of p.moored.entries()) {
          const s = i ? 0.93 : -0.93;
          a.set(s, 1, 2).applyMatrix4(base);
          b.set(q.x, 0.78, q.z);
          wire.position.lerpVectors(a, b, 0.5);
          wire.lookAt(b);
          wire.scale.set(0.047, 0.047, a.distanceTo(b));
          wire.updateMatrix();
          emit(pool.box, wire.matrix, dark);
        }
    }
    for (const mesh of group.children) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, mesh.count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
  update();
  return { update, items, group, placementMs, lamps };
}
