export const prepared = new WeakMap();
export const kinds = ['palm', 'mango', 'breadfruit', 'mangrove', 'bush'];

// Las primeras celdas corresponden a árboles del mapa; después viene la cuadrícula de 10 m.
// `reserved` son zonas del juego ({ x, z, r }); las plantas dentro se omiten (la cancha de fútbol).
export function decodePlants(bytes, world, random, reserved = []) {
  const plants = [];
  for (const p of plantsFrom(bytes, world, random)) if (!inside(p, reserved)) plants.push(p);
  return plants;
}
export function inside(p, reserved) {
  return reserved.some((q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < q.r * q.r);
}
// Quita de la lista ya preparada las plantas de una zona reservada.
export function keepOut(world, reserved) {
  const plants = prepared.get(world);
  if (plants) prepared.set(world, plants.filter((p) => !inside(p, reserved)));
}
export function* plantsFrom(bytes, world, random) {
  let offset = 0, cell = -1;
  function read() {
    let value = 0;
    while (bytes[offset] === 255) { value += 255; offset++; }
    return value + bytes[offset++];
  }
  while (offset < bytes.length) {
    cell += read() + 1;
    for (let n = read(); n > 0; n--) random();
    const i = cell - world.trees.length;
    const x = i < 0 ? world.trees[cell][0] : -2250 + Math.floor(i / 1340) * 10 + random() * 9;
    const z = i < 0 ? world.trees[cell][1] : -6790 + (i % 1340) * 10 + random() * 9;
    const code = read(), kind = kinds[code % kinds.length];
    for (let n = Math.floor(code / kinds.length); n > 0; n--) random();
    const scale = 0.72 + random() * 0.61;
    yield { x, z, kind, scale, y: world.height(x, z), angle: random() * 6.28,
      r: kind === 'bush' ? 0 : scale * (kind === 'palm' ? 0.19 : 0.32) };
  }
}
