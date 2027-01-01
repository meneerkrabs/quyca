import { describeBuildings } from '../buildings/style.js';
import { makeBlock, streetFronts } from '../buildings/block.js';
import { unpackWorld } from '../world.js';

self.onmessage = ({ data: { files, low, test } }) => {
  const world = unpackWorld(files);
  const styles = describeBuildings(world),
    heights = new Float32Array(styles.length);
  streetFronts(styles, world.roads, world.height, world.STEP);
  // Split busy mobile cells only; sparse districts keep their 480 m batches.
  const blocks = new Map(),
    density = new Map();
  const cell = (s) => Math.floor(s.x / 480) * 1000 + Math.floor(s.z / 480);
  for (const s of styles) density.set(cell(s), (density.get(cell(s)) || 0) + 1);
  for (const s of styles) {
    heights[s.id] = s.levels * (s.kind === 'shed' ? 2.35 : 3.3) + s.rise;
    const size = low && density.get(cell(s)) > 240 ? 240 : 480;
    const x = Math.floor(s.x / size) * size,
      z = Math.floor(s.z / size) * size,
      key = x * 1e5 + z;
    if (!blocks.has(key)) blocks.set(key, { x, z, size, items: [] });
    blocks.get(key).items.push(s);
  }
  const signs = [],
    buffers = [heights.buffer];
  function geometry(g, buffers) {
    const attrs = {};
    for (const [name, a] of Object.entries(g.attributes)) {
      attrs[name] = { array: a.array, size: a.itemSize, normalized: a.normalized };
      buffers.push(a.array.buffer);
    }
    buffers.push(g.index.array.buffer);
    g.computeBoundingSphere();
    return { attrs, index: g.index.array, sphere: g.boundingSphere };
  }
  const barrios = new Map();
  for (const [key,b] of blocks) {
    barrios.set(key,b.items);
    b.far = geometry(makeBlock(b.items, false, (...aviso) => signs.push(aviso), world.height), buffers);
    delete b.items;
  }
  // La partición cambia según el perfil, el atlas no.
  signs.sort((a,b) => a[3]-b[3]);
  const fences = [];
  for (const s of styles) for (const ring of s.fences || []) fences.push({id:s.id,ring});
  self.postMessage({ fences, blocks, heights, signs, styles: test ? styles : [] }, buffers);
  atender(barrios, world.height, geometry);
};

// No conservar el paquete de arranque ni la red vial en la clausura.
function atender(barrios, height, geometry) {
  self.onmessage = ({data:key}) => {
    const buffers = [];
    const near = geometry(makeBlock(barrios.get(key), true, null, height), buffers);
    self.postMessage({key, near}, buffers);
  };
}
