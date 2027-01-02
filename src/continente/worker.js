import { seleccionar } from '../bogota/ficha.js';
import { identificar, construir } from '../bogota/fachadas.js';
import { plantar } from './arbolado.js';
import { compactar, abrirBloque } from './compactar.js';
import { caja, permitido } from './capas.js';
import { edificiosExtra, relieve, suelo, vectores } from './datos.js';
import { dividir, terreno, calles, casas } from './malla.js';
import { N, W, H } from './mundo.js';
import { aplicar, plataforma } from './vias.js';
import { retiro } from './retiro.js';
import { silueta } from './horizonte.js';
import { centro, parque } from './parque.js';
let frentes, estimadas, t, bloques, adicionales, jardin;
self.onmessage = async ({ data }) => {
  try {
    if (data.retirarParque) {
      jardin = undefined;
      return;
    }
    if (data.parque) jardin = parque(data.parque);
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
          aplicar(data.perfil, data.fuente, v.roads);
        } catch {
          /* La tesela conserva todas sus vías originales. */
        }
        const altura = plataforma(v.roads, t.height);
        if (altura) {
          t.plataforma = altura;
          t.height = (x, z) => altura(x, z, true);
        }
      }
      const ciudad =
        centro.x >= t.X0 && centro.x < t.X0 + 11058.59 && centro.z >= t.Z0 && centro.z < t.Z0 + 11119.51
          ? silueta(v.buildings, t.height, centro.x, centro.z, 2551.5)
          : undefined;
      const calle = identificar(t, v);
      frentes = calle?.ids;
      estimadas = new Set(data.fichas?.estimado);
      if (data.fichas?.fichas.length) {
        frentes ??= new Map();
        for (const f of data.fichas.fichas) {
          const previo = frentes.get(f.huella);
          if (previo === undefined || (typeof previo !== 'number' && previo.nivel > f.nivel)) frentes.set(f.huella, f);
        }
      }
      bloques = dividir(t, v, calle?.rellenos);
      bloques.forEach((b) => compactar(b, t.X0, t.Z0));
      // Los extremos solo se necesitan en el hilo principal, no en los 324 bloques.
      for (const r of v.roads) {
        r.inicio = undefined;
        r.fin = undefined;
      }
      postMessage({ ciudad, listo: true, perfil: !!t.plataforma, edificios: v.buildings.length });
      return;
    }
    const { i, j, key, nivel } = data,
      base = nivel || data.ampliar ? abrirBloque(bloques[i + j * N]) : bloques[i + j * N],
      x = t.X0 + i * W,
      z = t.Z0 + j * H;
    const cerca =
      jardin &&
      Math.abs(x + W / 2 - jardin.d.origen[0]) < W / 2 + 900 &&
      Math.abs(z + H / 2 - jardin.d.origen[1]) < H / 2 + 960;
    const g =
      cerca && (nivel || data.ampliar)
        ? {
            ...base,
            tramos: base.tramos.filter(([r]) => !jardin.vias.has(String(r.id))),
            trees: base.trees.filter((a) => !jardin.dentro(a.x, a.z)),
            roads: base.roads.filter(
              (r) => !jardin.vias.has(String(r.id)) && !r.line.every((p) => jardin.dentro(...p)),
            ),
            buildings: base.buildings.filter((b) => !jardin.dentro(...b.ring[0])),
          }
        : base;
    const mapa = cerca ? { ...t, height: (x, z) => jardin.altura(x, z, t.height(x, z)) } : t;
    if (data.ampliar) {
      const grupo = {
        ...g,
        buildings: adicionales(i + j * N, data.protegidos[0]).filter(
          (b) => (!cerca || !jardin.dentro(...b.ring[0])) && permitido([caja(b)], ...data.protegidos),
        ),
      };
      retiro(grupo);
      const lotes = edificar(mapa, grupo, x, z, true);
      postMessage(
        { key, ampliar: true, lotes, edificios: grupo.buildings, cajas: grupo.buildings.map(caja) },
        lotes.filter(Boolean).flatMap(l => Object.values(l).map(a => a.buffer).filter(Boolean)),
      );
      return;
    }
    const lotes = [
      terreno(
        cerca ? { ...t, height: (x, z) => jardin.terreno(x, z, t.height(x, z)) } : t,
        i,
        j,
        nivel > 0,
        g.areas,
        g.densidad,
      ),
    ];
    let datos;
    if (nivel) {
      if (!g.preparado) {
        retiro(g);
        g.preparado = true;
      }
      lotes.push(calles(mapa, g, x, z), ...edificar(mapa, g, x, z, nivel === 2));
      if (nivel === 2) datos = { roads: g.roads, buildings: g.buildings, trees: g.trees,
        areas: g.areas.filter(a => /water|military|private|restricted|prison/.test(a.kind)) };
    }
    const transfer = lotes.filter(Boolean).flatMap((l) =>
      Object.values(l)
        .filter(Boolean)
        .map((a) => a.buffer),
    );
    const arboles = nivel && g.trees.length ? plantar(mapa, g, x, z, datos && (datos.visibles = [])) : null;
    if (arboles) transfer.push(arboles.buffer);
    postMessage({ key, nivel, lotes, datos, arboles }, transfer);
  } catch (e) {
    if (data.extra || data.ampliar) postMessage({ opcionalFallida: true });
    else postMessage({ error: e.message });
  }
};
// Aplicar el mismo filtro tras el retiro a las dos capas de huellas.
function edificar(mapa, grupo, x, z, detalle) {
  const especiales = frentes && grupo.buildings.filter(b => {
    const f = frentes.get(b.id);
    if (typeof f === 'number') return true;
    if (!f && estimadas.has(b.id) && b.levels <= 2) b.fachada = 'C';
    if (!f || !seleccionar(b.ring, f)) return false;
    b.fachada = f.nivel;
    return true;
  });
  if (!especiales?.length) return [casas(mapa, grupo, x, z, detalle)];
  const incluidas = new Set(especiales);
  const resto = { ...grupo, buildings: grupo.buildings.filter(b => !incluidas.has(b)) };
  return [construir(mapa, especiales, frentes, x, z, detalle), casas(mapa, resto, x, z, detalle)];
}
