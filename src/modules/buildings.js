import { oscuridad, ocupacion } from '../noche.js';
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

// Un worker que falla o no contesta se sustituye una vez; después se informa del error.
function launch(message, wait) {
  const worker = new Worker(document.querySelector('meta[name=bouw]').content, { type: 'module' });
  let timer;
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error('Edificios: sin respuesta')), wait);
    worker.onmessage = (e) => resolve({ worker, data: e.data });
    worker.onerror = (e) => reject(Error(e.message || 'Edificios: error del worker'));
    worker.postMessage(message);
  }).finally(() => clearTimeout(timer)).catch(error => { worker.terminate(); throw error; });
}

export async function create({ world, drive, scene, player, quality, gfx, clock, test, bus }, upload) {
  const message = { files: packet(world, true), low: quality === 'laag', test };
  const { worker, data } = await launch(message, 20000).catch(() => launch(message, 40000));
  const { fences, blocks, heights, styles, signs } = data;
  const low = quality === 'laag',
    night = { value: 0 },
    casas = { value: 0 }, close = facade(night,casas);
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
  // Un enlace o una partida anterior puede caer justo sobre una reja nueva.
  const release = () => {
    if (!player.busy && !drive.space.free(player)) bus.emit('teleport', { x: player.x, z: player.z });
  };
  release();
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
  let pending = false, ready, failed = false, waiting = 0;
  worker.onmessage = ({data}) => { ready = data; };
  function fail() {
    failed = true;
    pending = false;
    worker.terminate();
  }
  worker.onerror = fail;
  function update(dt = 0) {
    // Tiempo de juego, no de reloj: una pestaña suspendida no cuenta como fallo.
    // Sin detalle quedan las casas lejanas, que ya están completas.
    if (pending && !ready && (waiting += dt) > 20) fail();
    night.value = oscuridad(clock.hours);
    casas.value = ocupacion(clock.hours);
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
      waiting = 0;
      worker.postMessage(next);
    }
    if (mask) paintContact(mask, blocks, player);
  }
  update();
  return { update, release, fences, heights, styleOf: (id) => styles[id], get pending() { return pending; } };
}
