import { caja, permitido } from './capas.js';
import { edificiosExtra, relieve, suelo, vectores } from './datos.js';
import { dividir, terreno, calles, casas } from './malla.js';
import { N, W, H } from './mundo.js';
import { aplicar, plataforma } from './vias.js';
import { retiro } from './retiro.js';
let t, bloques, adicionales;
self.onmessage = async ({ data }) => {
  try {
    if (data.extra) {
      adicionales = await edificiosExtra(data.extra, data.cantidad);
      postMessage({ adicional: true });
      return;
    }
    if (data.buffer) {
      const o = { x: 0, z: 0 };
      const dem = await suelo(data.buffer, o);
      t = relieve(dem);
      postMessage({ dem });
      const v = await vectores(data.buffer, o, (roads) => postMessage({ vias: roads.length }));
      if (data.perfil) {
        try {
          aplicar(data.perfil,data.fuente,v.roads);
        } catch { /* La tesela conserva todas sus vías originales. */ }
        const altura = plataforma(v.roads,t.height);
        if (altura) {
          t.plataforma = altura;
          t.height = (x,z) => altura(x,z,true);
        }
      }
      bloques = dividir(t, v);
      postMessage({ listo: true, perfil: !!t.plataforma, edificios: v.buildings.length });
      return;
    }
    const { i, j, key, nivel } = data,
      g = bloques[i + j * N],
      x = t.X0 + i * W,
      z = t.Z0 + j * H;
    if (data.ampliar) {
      const grupo = {
        ...g,
        buildings: adicionales(i + j * N, data.protegidos[0]).filter((b) => permitido([caja(b)], ...data.protegidos)),
      };
      retiro(grupo);
      const lote = casas(t, grupo, x, z, true);
      postMessage(
        { key, ampliar: true, lotes: [lote], edificios: grupo.buildings, cajas: grupo.buildings.map(caja) },
        lote ? Object.values(lote).map((a) => a.buffer) : [],
      );
      return;
    }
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
    if (data.extra || data.ampliar) postMessage({ opcionalFallida: true });
    else postMessage({ error: e.message });
  }
};
