import { plantsFrom, prepared } from './plantas.js';
import { randomSource } from './nature/forest.js';
import { packet } from './world.js';

export async function forestData() {
  const response = await fetch(document.querySelector('meta[name=bosque]').content, { priority: 'low' });
  if (!response.ok) throw Error(`Bosque: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

// El mismo módulo de colocación corre en paralelo con la geometría de los edificios.
// Las posiciones de las lámparas vienen de las matrices Float32 de las vías reales.
const pending = new WeakMap();
export function streets({ THREE, scene, world, reserved }, bytes) {
  const lamps = [], matrix = new THREE.Matrix4();
  scene.getObjectByName('wegen')?.traverse((m) => {
    if (!m.isInstancedMesh) return;
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix);
      lamps.push(new THREE.Vector3().setFromMatrixPosition(matrix));
    }
  });
  const worker = new Worker(document.querySelector('meta[name=calles]').content, { type: 'module' });
  const result = new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => { pending.set(world, data); resolve(); };
    worker.onerror = (e) => reject(Error(e.message));
    worker.postMessage({ files: packet(world), bytes, lamps, reserved: reserved ?? [] });
  }).finally(() => worker.terminate());
  return result;
}

export async function preparePlants(world, bytes) {
  const plants = [];
  let start = performance.now();
  for (const p of plantsFrom(bytes, world, randomSource())) {
    plants.push(p);
    if (plants.length % 1024 === 0 && performance.now() - start > 4) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  prepared.set(world, plants);
}

export function place(world) {
  const items = pending.get(world);
  pending.delete(world);
  return items;
}
