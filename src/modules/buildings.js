import { packet } from '../world.js';
import * as T from 'three';
import { contact, foundations, paintContact } from '../gfx/contact.js';
import { facade, signAtlas } from '../buildings/material.js';

function geometry({ attrs, index, sphere }) {
  const g = new T.BufferGeometry();
  g.boundingSphere = new T.Sphere().copy(sphere);
  g.setIndex(new T.BufferAttribute(index, 1));
  for (const [name, a] of Object.entries(attrs)) {
    const Attribute = name === 'uv' ? T.Float16BufferAttribute : T.BufferAttribute;
    g.setAttribute(name, new Attribute(a.array, a.size, a.normalized));
  }
  return g;
}

export async function create({ world, scene, player, quality, gfx, clock, test }) {
  const worker = new Worker(document.querySelector('meta[name=bouw]').content, { type: 'module' });
  const { blocks, heights, styles, signs } = await new Promise((resolve, reject) => {
    worker.onmessage = (e) => resolve(e.data);
    worker.onerror = (e) => reject(Error(e.message));
    worker.postMessage({ files: packet(world, true), low: quality === 'laag', test });
  }).finally(() => worker.terminate());
  const low = quality === 'laag',
    night = { value: 0 },
    close = facade(night);
  const far = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const atlas = signAtlas(signs.length);
  // Publicar solo lotes completos, con onUpload instalado antes del primer render.
  const mask = low && contact(gfx);
  const meshes = [];
  let start = performance.now();
  const pause = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    start = performance.now();
  };
  for (const [points, names] of signs) {
    atlas.add(points, names);
    if (performance.now() - start > 4) await pause();
  }
  for (const b of blocks.values()) {
    if (mask) b.path = foundations(b.far);
    b.near = new T.Mesh(geometry(b.near), close);
    b.far = new T.Mesh(geometry(b.far), far);
    b.near.castShadow = b.near.receiveShadow = true;
    b.near.userData.static = b.far.userData.static = true;
    meshes.push(b.near, b.far);
    if (performance.now() - start > 4) await pause();
  }
  scene.add(...meshes, atlas.mesh());
  function update() {
    night.value = T.MathUtils.smoothstep(Math.abs(clock.hours - 12), 5.7, 6.7);
    const view = (gfx?.view ?? 1) / (low ? 1 : 1.25);
    for (const b of blocks.values()) {
      const dx = Math.max(0, b.x - player.x, player.x - b.x - b.size);
      const dz = Math.max(0, b.z - player.z, player.z - b.z - b.size);
      const d = (dx * dx + dz * dz) / (view * view);
      b.near.visible = d < (low ? 110 : 205) ** 2;
      b.far.visible = !b.near.visible && d < (low ? 690 : 1800) ** 2;
    }
    if (mask) paintContact(mask, blocks, player);
  }
  update();
  return { update, heights, styleOf: (id) => styles[id] };
}
