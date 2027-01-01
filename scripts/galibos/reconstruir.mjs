// Reconstruye cada aviso de galibos.json desde los archivos publicados:
// mapa v2026-12-30 (sección 2 de vías y relieve) y perfiles QV1 de vias/v1.
// Cada fila calcula de nuevo el cruce, sus cotas y la altura libre, y la compara
// con la cifra publicada. No escribe en las fuentes: todo queda en la caché temporal.
import { recopilar } from './fuentes.mjs';
import { vias, terreno } from './tesela.mjs';
import { leerQV1, cruces } from './qv1.mjs';

export const lat = z => 13.5 - z / 111195.1;
export const lon = x => x / 110585.9 - 81.9;
export const TOLERANCIA_HOLGURA = 0.003; // mm de redondeo de las cotas QV1 (4 cotas de 0,5 mm)
export const TOLERANCIA_PUNTO = 1e-6;

function mediana5(dem, x, z) {
  return [dem.height(x, z), dem.height(x - 5, z), dem.height(x + 5, z), dem.height(x, z - 5), dem.height(x, z + 5)].sort((a, b) => a - b)[2];
}

// Devuelve { galibos, registros, estadisticas }. Cada registro tiene el índice
// de galibos.json (`registro`) y los hechos medidos para ese aviso.
export async function reconstruir(cache) {
  const { galibos, mapa, teselas } = await recopilar(cache);
  const pendientes = galibos.map((g, i) => ({ i, g, usados: 0 }));
  const registros = new Array(galibos.length);
  const sinCruce = [];
  let crucesSemilla = 0, sinRegistro = 0;
  for (const [id, t] of teselas) {
    const qts = t.qts.buffer.slice(t.qts.byteOffset, t.qts.byteOffset + t.qts.byteLength);
    const roads = await vias(qts);
    const perfiles = leerQV1(t.qv1.buffer.slice(t.qv1.byteOffset, t.qv1.byteOffset + t.qv1.byteLength), t.vias.fuente, roads);
    const dem = await terreno(qts);
    const lista = cruces(roads, perfiles);
    crucesSemilla += lista.length;
    const regs = pendientes.filter(p => p.g[0] === id);
    for (const c of lista) {
      const cand = regs.filter(p => !p.usados && Math.abs(p.g[1] - c.x) < TOLERANCIA_PUNTO && Math.abs(p.g[2] - c.z) < TOLERANCIA_PUNTO && Math.abs(p.g[3] - c.holgura) < TOLERANCIA_HOLGURA);
      if (!cand.length) { sinRegistro++; continue; }
      const p = cand[0]; p.usados++;
      const o = c.obra, inf = c.inferior.r;
      const cotaObra = c.superior.a.h * (1 - c.t) + c.superior.b.h * c.t;
      const cotaInf = c.inferior.a.h * (1 - c.f) + c.inferior.b.h * c.f;
      registros[p.i] = {
        registro: p.i,
        tesela: id,
        x: +c.x.toFixed(2), z: +c.z.toFixed(2),
        lat: +lat(c.z).toFixed(6), lon: +lon(c.x).toFixed(6),
        tunel: c.tunel,
        obra: { id: String(o.id), tipo: o.kind, nombre: o.name ?? null, ancho: o.width, largo: +c.largo.toFixed(1), posicion: +c.s.toFixed(1), extremo: +Math.min(c.s, c.largo - c.s).toFixed(1), angulo: +c.angulo.toFixed(0) },
        inferior: { id: String(inf.id), tipo: inf.kind, nombre: inf.name ?? null, ancho: inf.width, largo: +c.largoInf.toFixed(1), posicion: +c.sInf.toFixed(1), extremo: +Math.min(c.sInf, c.largoInf - c.sInf).toFixed(1) },
        holgura: p.g[3],
        holgura_recalculada: +c.holgura.toFixed(4),
        diferencia: +(c.holgura - p.g[3]).toFixed(4),
        cota_obra: +cotaObra.toFixed(2),
        cota_inferior: +cotaInf.toFixed(2),
        dem: +dem.height(c.x, c.z).toFixed(1),
        dem_mediana5: +mediana5(dem, c.x, c.z).toFixed(1),
      };
    }
    for (const p of regs) if (!p.usados) sinCruce.push(p.i);
  }
  // Copias: misma obra, misma vía inferior y mismo punto (el README de la capa ya avisa
  // de que puede haber varios registros por cruce).
  const grupos = new Map();
  for (const r of registros) if (r) {
    const k = `${r.obra.id}|${r.inferior.id}|${r.x}|${r.z}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(r.registro);
  }
  for (const lista of grupos.values()) {
    for (const [k, i] of lista.entries()) {
      const r = registros[i];
      r.cruce = `${r.obra.id}|${r.inferior.id}|${r.x}|${r.z}`;
      r.grupo = lista[0];
      r.repite = k > 0;
      r.veces = lista.length;
    }
  }
  const presentes = registros.filter(Boolean);
  const maxDiferencia = Math.max(...presentes.map(r => Math.abs(r.diferencia)));
  const estadisticas = {
    registros: galibos.length,
    reconstruidos: presentes.length,
    sin_cruce: sinCruce.length,
    cruces_fuera_de_lista: sinRegistro,
    cruces_en_teselas: crucesSemilla,
    cruces_distintos: grupos.size,
    registros_repetidos: presentes.filter(r => r.repite).length,
    diferencia_maxima_m: +maxDiferencia.toFixed(4),
    teselas: teselas.size,
  };
  return { galibos, registros, estadisticas, fuentePbf: mapa.fuentes?.osm?.sha256 ?? null };
}
