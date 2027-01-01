// Modelo puro del vestuario: personas adultas ficticias, su identidad y la ropa que llevan según el lugar,
// la lluvia y la actividad. Sin DOM, Three.js, red ni reloj: la misma semilla da siempre la misma fila.
// El cuerpo, la piel y el pelo se eligen por separado y nada en la ropa depende de la piel.
import { ACTIVIDADES, LUGARES, PLAYA, REGION, ROPA, USOS } from './catalogo.js';

export { ACTIVIDADES, LUGARES };
export const EDADES = ['joven', 'adulto', 'mayor']; // 18 a 29, 30 a 59, 60 o más: todas personas adultas
const PESO_EDAD = [0.35, 0.45, 0.2];
export const FORMAS = ['delgado', 'medio', 'ancho'];
export const TALLAS = ['bajo', 'medio', 'alto'];
export const PEINADOS = ['corto', 'rapado', 'rizado', 'ondulado', 'largo', 'recogido', 'afro', 'trenzas'];
export const COLORES_PELO = ['negro', 'castaño', 'rubio', 'rojizo'];
const CANAS = { joven: 0.05, adulto: 0.3, mayor: 0.85 };
export const PIELES = 8; // índices de la paleta del juego, elegidos aparte del cuerpo y del pelo
export const COLORES = ['blanco', 'negro', 'azul', 'rojo', 'verde', 'amarillo', 'rosado', 'morado'];
export const SEGUIDAS = 8; // ninguna combinación de cuerpo, peinado y ropa se repite entre ocho seguidas
export const CERCA_DE_PLAYA = 80; // metros hasta la arena para vestirse de playa
export const LLUVIA = 0.2; // intensidad de lluvia (0 a 1) a partir de la cual llueve

// Azar determinista: FNV-1a sobre las partes y mulberry32 como generador. Ni el azar del navegador ni el reloj.
function fnv(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function generador(semilla) {
  let a = semilla | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = (...partes) => generador(fnv(partes.join('|')));
const elegir = (lista, r) => lista[Math.floor(r * lista.length)];
function congelar(o) {
  for (const v of Object.values(o)) if (v && typeof v === 'object') congelar(v);
  return Object.freeze(o);
}

// Identidad estable de la persona n de una semilla: cuerpo, piel y pelo por separado. No cambia nunca.
export function persona(seed, n) {
  const r = azar(seed, n, 'edad')();
  let edad = EDADES[EDADES.length - 1], acumulado = 0;
  for (const [i, peso] of PESO_EDAD.entries()) {
    acumulado += peso;
    if (r < acumulado) {
      edad = EDADES[i];
      break;
    }
  }
  return congelar({
    id: `${seed}:${n}`,
    cuerpo: {
      edad,
      forma: elegir(FORMAS, azar(seed, n, 'forma')()),
      talla: elegir(TALLAS, azar(seed, n, 'talla')()),
    },
    piel: Math.floor(azar(seed, n, 'piel')() * PIELES),
    pelo: {
      estilo: elegir(PEINADOS, azar(seed, n, 'pelo')()),
      color: elegir(COLORES_PELO, azar(seed, n, 'color de pelo')()),
      canas: azar(seed, n, 'canas')() < CANAS[edad],
    },
  });
}

// Un contexto imposible se ajusta, salvo el lugar, que debe existir.
function normalizar(c = {}) {
  if (!LUGARES.includes(c.lugar)) throw new Error(`vestuario: lugar desconocido "${c.lugar}"`);
  const actividad = ACTIVIDADES.includes(c.actividad) ? c.actividad : 'pasear';
  const lluvia = typeof c.lluvia === 'number' && Number.isFinite(c.lluvia) ? Math.min(1, Math.max(0, c.lluvia)) : c.lluvia ? 1 : 0;
  const lloviendo = lluvia >= LLUVIA;
  const playa = Number.isFinite(c.playa) ? Math.max(0, c.playa) : Infinity;
  const cerca = playa <= CERCA_DE_PLAYA;
  const dePlaya = actividad === 'playa' && REGION[c.lugar].costa && cerca && !lloviendo;
  return { lugar: c.lugar, actividad, lluvia, lloviendo, playa, dePlaya };
}

// Todas las combinaciones distintas de plantilla y colores de un contexto, cada una una sola vez.
const memoria = new Map();
function variantes(c) {
  const nombre = `${c.lugar}|${c.actividad}|${c.lloviendo}|${c.dePlaya}`;
  if (!memoria.has(nombre)) {
    const plantillas = c.dePlaya ? PLAYA : ROPA[c.lugar][c.actividad] ?? ROPA[c.lugar].pasear;
    const lista = [];
    plantillas.forEach((t, indice) => {
      for (const i of t.arriba === null ? [0] : COLORES.keys())
        for (const j of t.abajo === null ? [0] : COLORES.keys()) lista.push([indice, i, j]);
    });
    memoria.set(nombre, lista);
  }
  return memoria.get(nombre);
}

// Cantidad de combinaciones de ropa que una persona puede llevar en ese contexto. Siempre ocho o más.
export function combinaciones(contexto) {
  return variantes(normalizar(contexto)).length;
}

// Viste a una persona para un contexto. `k` elige otra combinación de ropa (misma persona, misma ropa
// para el mismo k). La persona no se toca: el resultado es una copia congelada con `ropa`.
export function vestir(p, contexto, k = 0) {
  const c = normalizar(contexto);
  const lista = variantes(c);
  const r = azar(p.id, c.lugar, c.actividad, c.lloviendo, c.dePlaya);
  const posicion = Math.floor(r() * lista.length);
  const [t, i, j] = lista[((posicion + k) % lista.length + lista.length) % lista.length];
  const base = (c.dePlaya ? PLAYA : ROPA[c.lugar][c.actividad] ?? ROPA[c.lugar].pasear)[t];
  let encima = base.encima;
  const accesorios = [...base.accesorios];
  if (c.lloviendo && !c.dePlaya) {
    const region = REGION[c.lugar];
    if (region.lluvia) encima = region.lluvia;
    if (r() < region.paraguas) accesorios.push('paraguas');
  }
  accesorios.sort();
  const ropa = congelar({
    uso: c.dePlaya ? 'playa' : USOS[c.actividad],
    arriba: base.arriba === null ? null : { prenda: base.arriba, color: COLORES[i] },
    abajo: base.abajo === null ? null : { prenda: base.abajo, color: COLORES[j] },
    calzado: base.calzado,
    encima,
    accesorios,
  });
  return congelar({ id: p.id, cuerpo: p.cuerpo, piel: p.piel, pelo: p.pelo, ropa });
}

// Clave de lo que se ve: cuerpo, peinado y ropa. Dos personas con la misma clave parecen la misma.
export function clave(v) {
  const { cuerpo: c, pelo: h, ropa: r } = v;
  return [
    c.forma,
    c.talla,
    h.estilo,
    h.color,
    h.canas ? 1 : 0,
    r.arriba?.prenda,
    r.arriba?.color,
    r.abajo?.prenda,
    r.abajo?.color,
    r.calzado,
    r.encima,
    r.accesorios.join('+'),
  ].join('|');
}

// Elige para una persona la primera combinación de ropa cuya clave no está entre las anteriores.
// Cambia la ropa, nunca a la persona. Si todo está bloqueado, no hay salida posible.
export function sinRepetir(p, contexto, recientes) {
  const c = normalizar(contexto);
  for (let k = 0; k < variantes(c).length; k++) {
    const v = vestir(p, c, k);
    if (!recientes.includes(clave(v))) return v;
  }
  throw new Error('vestuario: no queda ropa distinta para ocho seguidas');
}

// Fila de personas de una semilla. Cada `siguiente(contexto)` da la persona siguiente, vestida para ese
// contexto y distinta de las siete anteriores en cuerpo, peinado y ropa a la vez. Para reanudar tras
// recargar, crea la fila con la misma semilla y repite en orden los contextos anteriores con siguiente.
// La posición sola no basta: la ropa elegida depende de las siete apariencias anteriores.
export function fila(seed) {
  let n = 0;
  const recientes = [];
  return {
    get posicion() {
      return n;
    },
    siguiente(contexto) {
      const v = sinRepetir(persona(seed, n), contexto, recientes);
      recientes.push(clave(v));
      if (recientes.length >= SEGUIDAS) recientes.shift();
      n++;
      return v;
    },
  };
}
