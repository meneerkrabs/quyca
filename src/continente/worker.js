import { relieve, suelo, vectores } from './datos.js';
import { dividir, terreno, calles, casas } from './malla.js';
import { N, W, H } from './mundo.js';
import { retiro } from './retiro.js';
let t, bloques;
self.onmessage = async ({ data }) => {
  try {
    if (data.buffer) {
      const o = { x: 0, z: 0 };
      const dem = await suelo(data.buffer, o);
      t = relieve(dem);
      postMessage({ dem });
      const v = await vectores(data.buffer, o, (roads) => postMessage({ vias: roads.length }));
      bloques = dividir(t, v);
      postMessage({ listo: true, edificios: v.buildings.length });
      return;
    }
    const { i, j, key, nivel } = data,
      g = bloques[i + j * N],
      x = t.X0 + i * W,
      z = t.Z0 + j * H;
    const lotes = [terreno(t, i, j, nivel > 0, g.areas, g.densidad)];
    let datos;
    if (nivel) {
      if (!g.preparado) {
        retiro(g);
        g.preparado = true;
      }
      lotes.push(calles(t, g, x, z), casas(t, g, x, z, nivel === 2));
      if (nivel === 2) datos = { roads: g.roads, buildings: g.buildings, trees: g.trees };
    }
    const transfer = lotes.filter(Boolean).flatMap((l) =>
      Object.values(l)
        .filter(Boolean)
        .map((a) => a.buffer),
    );
    postMessage({ key, nivel, lotes, datos }, transfer);
  } catch (e) {
    postMessage({ error: e.message });
  }
};
