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

export async function create({ world, drive, scene, player, quality, gfx, clock, test }, upload) {
  const worker = new Worker(document.querySelector('meta[name=bouw]').content, { type: 'module' });
  const { fences, blocks, heights, styles, signs } = await new Promise((resolve, reject) => {
    worker.onmessage = (e) => resolve(e.data);
    worker.onerror = (e) => reject(Error(e.message));
    worker.postMessage({ files: packet(world, true), low: quality === 'laag', test });
  }).catch(error => { worker.terminate(); throw error; });
  const low = quality === 'laag',
    night = { value: 0 },
    close = facade(night);
  const far = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const atlas = signAtlas(signs);
  // Publicar solo lotes completos, con onUpload instalado antes del primer render.
  const mask = low && contact(gfx);
  const meshes = [];
  let start = performance.now();
  const pause = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    start = performance.now();
  };
  for (const aviso of signs) {
    atlas.add(...aviso);
    if (performance.now() - start > 4) await pause();
  }
  for (const [key,b] of blocks) {
    b.key = key;
    if (mask) b.path = foundations(b.far);
    b.far = new T.Mesh(geometry(b.far), far);
    b.far.name = 'casas-lejos';
    b.far.userData.static = true;
    meshes.push(b.far);
    if (performance.now() - start > 4) await pause();
  }
  drive.space.addFences(fences);
  scene.add(...meshes, atlas.mesh());
  // La precarga de programas de escritorio recorre también las mallas
  // ocultas. Compartir una geometría hasta que llegue la primera fachada.
  let preview;
  if (!low && gfx.shadows && meshes.length) {
    preview = new T.Mesh(meshes[0].geometry, close);
    preview.visible = false;
    scene.add(preview);
  }
  // Un único encargo en vuelo. Cada cuadro elige de nuevo el barrio más
  // próximo, incluso si el jugador acaba de saltar al otro lado de la isla.
  let pending = false, ready, failed = false;
  worker.onmessage = ({data}) => { ready = data; };
  worker.onerror = () => {
    failed = true;
    pending = false;
    worker.terminate();
  };
  function update() {
    night.value = T.MathUtils.smoothstep(Math.abs(clock.hours - 12), 5.7, 6.7);
    const view = (gfx?.view ?? 1) / (low ? 1 : 1.25);
    const limit = low ? 110 : 205;
    const preload = limit + 22 + Math.min(75, Math.abs(player.speed || 0)*2);
    let next, best = preload**2, removed = false;
    for (const b of blocks.values()) {
      const key = b.key;
      const dx = Math.max(0, b.x - player.x, player.x - b.x - b.size);
      const dz = Math.max(0, b.z - player.z, player.z - b.z - b.size);
      const d = (dx * dx + dz * dz) / (view * view);
      if (ready?.key === key && d < preload**2) {
        const mesh = new T.Mesh(geometry(ready.near), close);
        mesh.name = 'casas-cerca';
        mesh.castShadow = mesh.receiveShadow = mesh.userData.static = true;
        upload(mesh);
        if (preview) { scene.remove(preview); preview = null; }
        scene.add(mesh);
        b.near = mesh;
      }
      if (b.near && d > (limit+130)**2 && !removed) {
        scene.remove(b.near);
        b.near.geometry.dispose();
        b.near = null;
        removed = true;
      }
      if (!b.near && d < best) { next = key; best = d; }
      b.close = d < limit**2;
      if (b.near) b.near.visible = b.close;
      b.far.visible = !b.near?.visible && d < (low ? 690 : 1800)**2;
    }
    if (ready) { ready = null; pending = false; }
    if (!pending && !failed && next !== undefined) {
      pending = true;
      worker.postMessage(next);
    }
    if (mask) paintContact(mask, blocks, player);
  }
  update();
  return { update, heights, styleOf: (id) => styles[id], get pending() { return pending; } };
}
