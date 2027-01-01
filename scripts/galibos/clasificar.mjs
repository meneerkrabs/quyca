// Clasificación de cada aviso de altura. Las reglas son explícitas y cada resultado
// cita los hechos medidos que lo sostienen. Cuando la decisión depende de una
// referencia discutible (el umbral de 4,5 m, el relieve de 30 m o el borde de un
// túnel), la certeza baja y el motivo lo dicen.
//
// Clases:
//   galibo_bajo   la rasante publicada deja menos separación de la que exige la vía
//                 inferior (puentes) o la bóveda del túnel queda al descubierto.
//   error_de_datos el aviso no describe un paso a desnivel real: la topología o el
//                 trazado de OpenStreetMap contradicen el cruce que supone el modelo.
//   sin_problema la separación cumple la referencia real o no afecta a ningún vehículo.
export const REGLAS = {
  altura_calle: 4.5, // maxheight más frecuente en las vías inferiores de OSM (4,5 m)
  altura_peaton: 2.5, // paso de personas bajo un puente peatonal
  bus: 2.77, // techo del bus del juego (src/models/vehicles/body.js: roof 2.75 + 0.02)
  bus_pasa: 3.1, // bus + 0,33 m de margen
  peaton: 1.8, // persona de pie
  peaton_pasa: 2.0,
  tunel_boveda: 5.8, // hipótesis del juego: bóveda que dibuja src/continente/malla.js, no una medición de campo
  tunel_tolerancia: 0.5, // margen frente a la bóveda antes de llamarlo problema
  angulo_paralelo: 10, // grados; por debajo se considera trazado paralelo
  nodo_cruce: 1.5, // metros; nodo compartido a esta distancia del cruce
  objetivo: 6.4, // umbral de la lista publicada: 5,5 m libres + 0,9 m de tablero
  tolerancia_falta: 0.05, // metros; diferencia menor que esto no cuenta como falta
};
export const PEATONAL = new Set(['footway', 'cycleway', 'steps', 'path', 'pedestrian']);
export const CLASES = ['galibo_bajo', 'error_de_datos', 'sin_problema'];

export function numero(v) {
  if (v === undefined || v === null) return null;
  const m = String(v).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

function distancia(lon1, lat1, lon2, lat2) {
  const dx = (lon2 - lon1) * 111320 * Math.cos(((lat1 + lat2) / 2) * Math.PI / 180), dy = (lat2 - lat1) * 110540;
  return Math.hypot(dx, dy);
}

function recortar(v, max = 100) {
  const s = String(v);
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

// Une la evidencia de OpenStreetMap (etiquetas, nodos compartidos, rutas de bus)
// con un registro reconstruido.
export function evidenciaOsm(reg, osm) {
  const obra = osm.vias[reg.obra.id], inferior = osm.vias[reg.inferior.id];
  if (!obra || !inferior) throw Error(`Vía de OSM ausente en el cruce: ${reg.registro}`);
  const refsObra = obra.nodos, refsInf = inferior.nodos;
  const conjuntoObra = new Set(refsObra), conjuntoInf = new Set(refsInf);
  const compartidos = refsInf.filter(n => conjuntoObra.has(n));
  let compartidoM = null;
  for (const n of compartidos) {
    const p = osm.nodos[String(n)];
    if (!p) continue;
    const d = distancia(reg.lon, reg.lat, p[0], p[1]);
    if (compartidoM === null || d < compartidoM) compartidoM = d;
  }
  const tagsObra = Object.fromEntries(Object.entries(obra.tags).map(([k, v]) => [k, recortar(v)]));
  const tagsInf = Object.fromEntries(Object.entries(inferior.tags).map(([k, v]) => [k, recortar(v)]));
  const rutas = (osm.rutas_bus[reg.inferior.id] ?? []).map(r => r.ref || r.nombre || r.ruta);
  return {
    obra: tagsObra,
    inferior: tagsInf,
    rutas_bus: [...new Set(rutas)],
    nodos_obra: refsObra.length,
    nodos_inferior: refsInf.length,
    nodos_compartidos: compartidos.length,
    nodos_obra_en_inferior: refsObra.filter(n => conjuntoInf.has(n)).length,
    compartido_m: compartidoM === null ? null : +compartidoM.toFixed(1),
  };
}

const con = (n, d = 2) => n.toFixed(d).replace('.', ',');

// Clasifica un registro. `reg` es la fila de reconstruir.mjs con `osm` añadido
// (resultado de evidenciaOsm). Es una función pura: mismas entradas, misma salida.
export function clasificar(reg) {
  const osm = reg.osm;
  const obraTags = osm.obra, infTags = osm.inferior;
  const peatonalObra = PEATONAL.has(reg.obra.tipo);
  const peatonalInf = PEATONAL.has(reg.inferior.tipo);
  const maxheight = numero(infTags.maxheight);
  const comun = osm.compartido_m !== null && osm.compartido_m <= REGLAS.nodo_cruce;
  const paralelo = reg.obra.angulo < REGLAS.angulo_paralelo;
  const ambosPeatonales = peatonalObra && peatonalInf;
  const base = {
    clase: null, regla: null, certeza: null, severidad: null, motivo: null,
  };
  // 1. Topología: puente que solo une dos nodos de la misma vía inferior.
  if (osm.nodos_obra === 2 && osm.nodos_obra_en_inferior === 2) {
    return { ...base, clase: 'error_de_datos', regla: 'atajo_entre_nodos', certeza: 'alta', severidad: 'sin_efecto',
      motivo: 'La obra tiene solo dos nodos y los dos pertenecen a la vía inferior: es un atajo entre dos nodos de la misma carretera, no un paso a desnivel.' };
  }
  // 2. Topología: las dos vías comparten un nodo en el cruce.
  if (comun && !(ambosPeatonales && reg.holgura >= REGLAS.altura_peaton)) {
    const donde = ` a ${con(osm.compartido_m, 1)} m del cruce`;
    const extra = osm.nodos_obra_en_inferior > 1 ? `; ${osm.nodos_obra_en_inferior} nodos de la obra están en la vía inferior` : '';
    const fin = reg.inferior.extremo <= 1.5 ? '; la vía inferior termina en ese nodo' : '';
    return { ...base, clase: 'error_de_datos', regla: 'nodo_comun_en_cruce', certeza: 'alta', severidad: 'sin_efecto',
      motivo: `La obra y la vía inferior comparten ${osm.nodos_compartidos === 1 ? 'un nodo' : osm.nodos_compartidos + ' nodos'}${donde}${extra}${fin}: en OSM están unidas en el punto donde el modelo supone un paso a desnivel.` };
  }
  // 3. Trazado paralelo: el cruce es un roce en planta, no un cruce transversal.
  if (paralelo && !(ambosPeatonales && reg.holgura >= REGLAS.altura_peaton)) {
    return { ...base, clase: 'error_de_datos', regla: 'trazado_paralelo', certeza: 'alta', severidad: 'sin_efecto',
      motivo: `El trazado de la obra corta la vía inferior con un ángulo de ${con(reg.obra.angulo, 0)} grados: corre casi paralelo a ella y el cruce es un artificio de la proyección en planta.` };
  }
  // 3. Túneles: la holgura publicada es la cobertura sobre la bóveda.
  if (reg.tunel) {
    if (reg.holgura < 0) {
      return { ...base, clase: 'galibo_bajo', regla: 'tunel_sobre_superficie', certeza: 'alta', severidad: 'invertido',
        motivo: `La boca del túnel queda ${con(-reg.holgura)} m por encima de la vía de superficie (holgura negativa): la rasante publicada invierte la relación de subterráneo.` };
    }
    const boveda = reg.cota_obra + REGLAS.tunel_boveda;
    if (reg.holgura >= REGLAS.tunel_boveda - REGLAS.tunel_tolerancia) {
      return { ...base, clase: 'sin_problema', regla: 'cobertura_suficiente', certeza: 'alta', severidad: 'sin_efecto', referencia: REGLAS.tunel_boveda,
        motivo: `Cobertura de ${con(reg.holgura)} m, igual o casi igual a la bóveda de ${con(REGLAS.tunel_boveda, 1)} m que dibuja el juego (hipótesis del juego, no una medición de campo); el aviso solo refleja el objetivo de ${con(REGLAS.objetivo, 1)} m del modelo.` };
    }
    const margen = reg.dem - boveda;
    if (margen >= 0) {
      return { ...base, clase: 'sin_problema', regla: 'boveda_bajo_dem', certeza: 'media', severidad: 'sin_efecto', referencia: REGLAS.tunel_boveda,
        motivo: `Cobertura de ${con(reg.holgura)} m, menor que la bóveda de ${con(REGLAS.tunel_boveda, 1)} m, pero el relieve en el cruce (${con(reg.dem, 1)} m) queda ${con(margen, 1)} m sobre la bóveda (${con(boveda, 1)} m): el túnel está enterrado en el juego. El DEM de 30 m es aproximado y la bóveda de ${con(REGLAS.tunel_boveda, 1)} m es una hipótesis del juego, no una medición de campo.` };
    }
    return { ...base, clase: 'galibo_bajo', regla: 'cobertura_insuficiente', certeza: 'media', severidad: 'boveda_expuesta', referencia: REGLAS.tunel_boveda,
      motivo: `Cobertura de ${con(reg.holgura)} m y relieve en el cruce de ${con(reg.dem, 1)} m: la bóveda (${con(boveda, 1)} m) sobresale ${con(-margen, 1)} m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de ${con(REGLAS.tunel_boveda, 1)} m es una hipótesis del juego, no una medición de campo.` };
  }
  // 4. Puentes: altura libre frente a la referencia de la vía inferior.
  const referencia = peatonalInf ? REGLAS.altura_peaton : Math.min(maxheight ?? REGLAS.altura_calle, REGLAS.altura_calle);
  const mh = maxheight !== null ? recortar(infTags.maxheight, 12) : null;
  const fuente = peatonalInf ? 'vía inferior peatonal'
    : mh === null ? '4,5 m habitual en las vías de la capa'
    : maxheight < REGLAS.altura_calle ? `maxheight=${mh} en OSM`
    : `4,5 m habitual; en OSM maxheight=${mh}`;
  if (reg.holgura >= referencia - REGLAS.tolerancia_falta) {
    return { ...base, clase: 'sin_problema', regla: 'cumple_referencia', certeza: 'alta', severidad: 'sin_efecto', referencia,
      motivo: `Altura libre de ${con(reg.holgura)} m frente a la referencia de ${con(referencia)} m (${fuente}). El aviso solo refleja el objetivo de ${con(REGLAS.objetivo, 1)} m del modelo.` };
  }
  const falta = referencia - reg.holgura;
  const certeza = maxheight !== null || falta >= 0.3 ? 'alta' : 'media';
  let severidad, efecto;
  if (peatonalInf) {
    severidad = reg.holgura < REGLAS.peaton_pasa ? 'bloquea_peaton' : 'bajo_referencia';
    efecto = reg.holgura < REGLAS.peaton_pasa ? `ni una persona de ${con(REGLAS.peaton, 1)} m pasa de pie` : 'una persona pasa, pero el tablero queda bajo';
  } else if (reg.holgura < REGLAS.bus) {
    severidad = 'bloquea_bus';
    efecto = `el bus del juego (${con(REGLAS.bus)} m de techo) no pasa`;
  } else if (reg.holgura < REGLAS.bus_pasa) {
    severidad = 'aprieta_bus';
    efecto = `el bus del juego (${con(REGLAS.bus)} m) pasa con menos de ${con(REGLAS.bus_pasa - REGLAS.bus)} m de margen`;
  } else {
    severidad = 'bajo_referencia';
    efecto = `el bus del juego (${con(REGLAS.bus)} m) pasa, pero el tablero queda por debajo de la referencia`;
  }
  return { ...base, clase: 'galibo_bajo', regla: 'bajo_referencia', certeza, severidad, referencia, falta: +falta.toFixed(2),
    motivo: `Altura libre de ${con(reg.holgura)} m frente a la referencia de ${con(referencia)} m (${fuente}); faltan ${con(falta)} m. ${efecto[0].toUpperCase() + efecto.slice(1)}.` };
}
