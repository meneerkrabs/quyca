// Caracteres de luz ficticios para el juego. Toman la idea general de los
// destellos, las ocultaciones y los haces giratorios, sin copiar el caracter de
// ningún faro real. No sirven para navegar en la realidad.
import { repartir, resto } from './decimal.js';

export const COLORES = Object.freeze(['blanco', 'rojo', 'verde', 'ambar']);
export const TIPOS = Object.freeze(['fija', 'destellos', 'ocultaciones', 'isofaso', 'giratorio']);

export function finito(valor, nombre) {
  if (!Number.isFinite(valor)) throw new TypeError(`${nombre} no finito`);
  return valor;
}

export function rango(valor, nombre, min, max) {
  finito(valor, nombre);
  if (valor < min || valor > max) throw new RangeError(`${nombre} fuera de rango`);
  return valor;
}

export function positivo(valor, nombre) {
  finito(valor, nombre);
  if (!(valor > 0)) throw new RangeError(`${nombre} no positivo`);
  return valor;
}

export function entero(valor, nombre, min, max) {
  finito(valor, nombre);
  if (!Number.isInteger(valor) || valor < min || valor > max) throw new RangeError(`${nombre} fuera de rango`);
  return valor;
}

export function dentro(valor, nombre, lista) {
  if (!lista.includes(valor)) throw new RangeError(`${nombre} desconocido`);
  return valor;
}

// Ángulos en grados como en la brújula: 0 al norte y creciendo hacia el este.
// En el juego x va al este y z al sur, así que el rumbo de (dx, dz) es
// atan2(dx, -dz).
export function angulo(valor, nombre) {
  finito(valor, nombre);
  return resto(valor, 360);
}

// Distancia entre dos rumbos, de 0 a 180 grados.
export function diferencia(a, b) {
  return Math.abs((((a - b) % 360) + 540) % 360 - 180);
}

// Tramos encendidos dentro del período a partir de los apagados.
function complemento(apagados, periodo) {
  const encendidos = [];
  let fin = 0;
  for (const [a, b] of apagados) {
    if (a > fin) encendidos.push([fin, a]);
    fin = b;
  }
  if (fin < periodo) encendidos.push([fin, periodo]);
  return encendidos;
}

function congelar(caracter) {
  return Object.freeze({ ...caracter, pulsos: Object.freeze(caracter.pulsos.map(p => Object.freeze(p))) });
}

// Un caracter es el ritmo de una luz. `pulsos` son los tramos encendidos
// dentro del período, con el inicio incluido y el fin excluido: en el instante
// del fin la luz ya está apagada. El giro no tiene pulsos: el destello depende
// del rumbo del observador. El tiempo va en segundos del juego.
//   fija: siempre encendida.
//   destellos: `grupo` destellos de `duracion` separados por `pausa`.
//   ocultaciones: luz fija con `grupo` eclipses al empezar el período.
//   isofaso: media período encendida y media apagada.
//   giratorio: `haces` haces de `ancho` grados que dan una vuelta por período.
export function crearCaracter(def) {
  if (!def) throw new TypeError('Carácter ausente');
  if (!TIPOS.includes(def.tipo)) throw new RangeError('Tipo de caracter desconocido');
  const { tipo } = def;
  if (tipo === 'fija') return congelar({ tipo, periodo: 1, pulsos: [[0, 1]], haces: 0, ancho: 0 });
  const periodo = positivo(def.periodo, 'Período');
  if (tipo === 'giratorio') {
    const haces = entero(def.haces, 'Haces', 1, 4);
    const ancho = rango(def.ancho, 'Ancho de haz', 0.001, 180);
    return congelar({ tipo, periodo, pulsos: [], haces, ancho });
  }
  if (tipo === 'isofaso') return congelar({ tipo, periodo, pulsos: [[0, periodo / 2]], haces: 0, ancho: 0 });
  const grupo = entero(def.grupo, 'Grupo', 1, 12);
  const duracion = positivo(def.duracion, 'Duración');
  const pausa = rango(def.pausa ?? 0, 'Pausa', 0, Infinity);
  if (grupo > 1 && pausa === 0) throw new RangeError('Un grupo necesita pausa entre destellos');
  const tramos = repartir(grupo, duracion, pausa, periodo);
  if (!tramos) throw new RangeError('El grupo no cabe en el período');
  return congelar({ tipo, periodo, pulsos: tipo === 'destellos' ? tramos : complemento(tramos, periodo), haces: 0, ancho: 0 });
}

// Estado del caracter en un instante: `fase` en segundos dentro del período,
// `azimut` del primer haz (solo en el giro) e `intensidad` de 0 a 1 sin contar
// el resplandor. Da igual llegar por pasos o de un salto, hacia adelante o
// hacia atrás.
export function faseCaracter(c, tiempo, rumbo = 0) {
  finito(tiempo, 'Tiempo');
  const alRumbo = angulo(rumbo, 'Rumbo');
  const fase = resto(tiempo, c.periodo);
  if (c.tipo !== 'giratorio') {
    return { fase, azimut: null, intensidad: c.pulsos.some(([a, b]) => fase >= a && fase < b) ? 1 : 0 };
  }
  const azimut = fase / c.periodo * 360;
  const medio = c.ancho / 2;
  let intensidad = 0;
  for (let k = 0; k < c.haces; k++) {
    const d = diferencia(alRumbo, azimut + 360 / c.haces * k);
    // Coseno al cuadrado: máximo al centro, cero en el borde y sin saltos.
    if (d < medio) intensidad = Math.max(intensidad, Math.cos(Math.PI / 2 * d / medio) ** 2);
  }
  return { fase, azimut, intensidad };
}
