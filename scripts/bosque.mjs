import { readFile } from 'node:fs/promises';
import { deepStrictEqual } from 'node:assert';
import { plantList, randomSource } from '../src/nature/forest.js';
import { decodePlants, kinds } from '../src/plantas.js';
import { loadWorld } from '../src/world.js';

// Guardar solo los saltos de celda y de la secuencia aleatoria, no siete números por árbol.
export async function bosque() {
  const world = await loadWorld(undefined, {}, undefined, async (file) => new Response(await readFile(file)));
  const plants = plantList(world), random = randomSource(), bytes = [];
  function put(n) {
    if (!Number.isInteger(n) || n < 0) throw Error('Secuencia de plantas no válida');
    while (n >= 255) { bytes.push(255); n -= 255; }
    bytes.push(n);
  }
  let previous = -1;
  for (const { x, z, kind, scale, angle } of plants) {
    const draws = [];
    while (true) {
      const n = random();
      if (0.72 + n * 0.61 === scale && random() * 6.28 === angle) break;
      draws.push(n);
      if (draws.length > 2000000) throw Error('Cambió la secuencia de plantas');
    }
    let cell = world.trees.findIndex(([a, b]) => a === x && b === z), skip = 0, coords = 0;
    if (cell < 0) {
      const a = Math.floor((x + 2250) / 10), b = Math.floor((z + 6790) / 10);
      cell = world.trees.length + a * 1340 + b;
      skip = draws.findIndex((n) => -2250 + a * 10 + n * 9 === x);
      coords = 2;
    }
    put(cell - previous - 1);
    put(skip);
    put((draws.length - skip - coords) * kinds.length + kinds.indexOf(kind));
    previous = cell;
  }
  const result = Uint8Array.from(bytes);
  deepStrictEqual(decodePlants(result, world, randomSource()), plants);
  return result;
}

// Especializar únicamente la llamada pura en el paquete de distribución. El generador
// original sigue siendo la referencia para la compilación y las pruebas de equivalencia.
export const precalcular = {
  name: 'precalcular',
  setup(build) {
    build.onLoad({ filter: /\/nature\/forest\.js$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      const call = 'plants = plantList(world)';
      if (!source.includes(call)) throw Error('Revisar el punto de carga de las plantas');
      return { contents: `import { prepared } from '../plantas.js';\n` + source.replace(call, 'plants = prepared.get(world)') };
    });
  },
};
