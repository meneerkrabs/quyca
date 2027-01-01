// Lo que ve quien mira un faro desde el mar. Todo es ficticio y sirve para el
// juego: no es una carta ni una tabla de luces y no sirve para navegar.
// Lógica pura: recibe el tiempo en segundos y un clima, sin cuadros, terreno ni red.
import {
  COLORES, angulo, crearCaracter, dentro, faseCaracter, finito, positivo, rango,
} from './caracter.js';

export const AVISO = 'Luces ficticias del juego. No sirven para navegar en la realidad.';

// Constantes ficticias del juego, en metros. La visibilidad es la distancia a
// la que el aire deja pasar 1/e de la luz, cerca del 37 %. La turbiedad de la
// niebla y la de la lluvia se suman a la del aire claro.
const AIRE_CLARO = 40000;
const NIEBLA_DENSA = 300;
const AGUACERO = 8000;
// Cuánto dispersa la lluvia respecto de la niebla, para notar el haz.
const DISPERSION_LLUVIA = 0.35;
// Oscuridad o niebla a partir de la cual la luz se enciende.
const ENCENDIDO = 0.5;
// Repeticiones de la búsqueda del alcance por bisección.
const BISECCIONES = 60;
// Un haz alargado llama la atención sobre su punto: se percibe diez veces
// mejor que la luz puntual a la misma distancia.
const EXTENSION = 10;

export function validarClima(def) {
  if (!def) throw new TypeError('Clima ausente');
  return {
    noche: rango(def.noche, 'Noche', 0, 1),
    niebla: rango(def.niebla, 'Niebla', 0, 1),
    lluvia: rango(def.lluvia, 'Lluvia', 0, 1),
  };
}

function visibilidadDe(c) {
  return 1 / (1 / AIRE_CLARO + c.niebla / NIEBLA_DENSA + c.lluvia / AGUACERO);
}

function encendidoDe(c) {
  return c.noche >= ENCENDIDO || c.niebla >= ENCENDIDO;
}

// Metros de aire tras los que la transmisión baja a 1/e, cerca del 37 %.
export function visibilidad(clima) {
  return visibilidadDe(validarClima(clima));
}

// De noche, o de día con niebla. De día con lluvia sin niebla, apagado.
export function encendido(clima) {
  return encendidoDe(validarClima(clima));
}

// Un faro es cualquier luz fija del juego, también una boya. `alcance` es la
// distancia en metros a la que, con aire claro, el destello completo queda en
// el umbral de la vista. `sectores` cambia el color según el rumbo desde el
// faro y puede dejar a oscuras hacia tierra con `color: null`; juntos deben
// cubrir la vuelta entera. `resplandor` es la luz tenue entre destellos, una
// decisión del juego para ver dónde está el faro aunque no destelle.
export function crearFaro(def) {
  if (!def || typeof def.id !== 'string' || !def.id) throw new TypeError('Identificador ausente');
  if (typeof def.nombre !== 'string' || !def.nombre) throw new TypeError('Nombre ausente');
  const x = finito(def.x, 'Posición x');
  const z = finito(def.z, 'Posición z');
  const alcance = positivo(def.alcance, 'Alcance');
  const color = dentro(def.color, 'Color', COLORES);
  const resplandor = rango(def.resplandor ?? 0.05, 'Resplandor', 0, 0.99);
  const caracter = crearCaracter(def.caracter);
  return Object.freeze({
    id: def.id, nombre: def.nombre, x, z, alcance, color, resplandor, caracter,
    sectores: crearSectores(def.sectores, color),
  });
}

function crearSectores(lista, color) {
  if (lista === undefined) return Object.freeze([Object.freeze({ desde: 0, hasta: 360, color })]);
  if (!Array.isArray(lista) || !lista.length) throw new RangeError('Sectores vacíos');
  // Array.from también recorre los elementos que faltan; map los saltaría.
  const propios = Array.from(lista, s => {
    if (!s) throw new TypeError('Sector ausente');
    const desde = finito(s.desde, 'Inicio de sector');
    const fin = finito(s.hasta, 'Fin de sector');
    // Cada sector incluye su inicio y excluye su fin. El que cruza el norte tiene `hasta` menor o igual que `desde`.
    if (desde < 0 || desde >= 360 || fin <= 0 || fin > 360) throw new RangeError('Sector fuera de la vuelta');
    return { desde, hasta: fin, color: s.color === null ? null : dentro(s.color, 'Color de sector', COLORES) };
  }).sort((a, b) => a.desde - b.desde);
  // Cada uno empieza donde termina el anterior y solo el último puede cruzar el norte.
  const ultimo = propios.length - 1;
  const seguidos = propios.every((s, i) => (i === ultimo
    ? s.hasta % 360 === propios[0].desde
    : s.hasta > s.desde && s.hasta === propios[i + 1].desde));
  if (!seguidos) throw new RangeError('Sectores con huecos o solapados');
  return Object.freeze(propios.map(s => Object.freeze(s)));
}

// Color que muestra el faro hacia un rumbo contado desde el faro, o null si
// hacia allí no muestra nada.
export function colorEn(faro, rumbo) {
  const r = angulo(rumbo, 'Rumbo');
  const sector = faro.sectores.find(({ desde, hasta }) => (desde < hasta
    ? r >= desde && r < hasta
    : r >= desde || r < hasta));
  return sector ? sector.color : null;
}

// Estado del faro en un instante para quien lo mira desde `rumbo` (contado
// desde el faro). `intensidad` es 1 en pleno destello y baja hasta el
// resplandor entre destellos.
export function fase(faro, tiempo, rumbo = 0) {
  if (!faro || !faro.caracter) throw new TypeError('Faro inválido');
  const { fase, azimut, intensidad } = faseCaracter(faro.caracter, tiempo, rumbo);
  return { fase, azimut, intensidad: Math.max(intensidad, faro.resplandor) };
}

// Luz percibida a una distancia: 1 es el umbral de la vista. Cada metro
// cuadrado reparte la luz y cada metro de aire quita una parte proporcional a
// la turbiedad.
function percibida(faro, distancia, c, intensidad) {
  if (intensidad <= 0) return 0;
  if (distancia <= 0) return Infinity;
  const fuente = faro.alcance ** 2 * Math.exp(faro.alcance / AIRE_CLARO);
  return intensidad * fuente / (distancia * distancia) * Math.exp(-distancia / visibilidadDe(c));
}

// Distancia en metros a la que el destello completo queda en el umbral con
// ese clima. Cero si la luz está apagada.
export function alcance(faro, clima) {
  if (!faro || !faro.caracter) throw new TypeError('Faro inválido');
  const c = validarClima(clima);
  if (!encendidoDe(c)) return 0;
  let bajo = 0, alto = faro.alcance;
  if (percibida(faro, alto, c, 1) >= 1) return alto;
  for (let i = 0; i < BISECCIONES; i++) {
    const medio = (bajo + alto) / 2;
    if (percibida(faro, medio, c, 1) >= 1) bajo = medio;
    else alto = medio;
  }
  return (bajo + alto) / 2;
}

// Lo que ve un observador en (x, z) mirando al faro en un instante.
//   rumbo: del observador al faro, 0 al norte y 90 al este.
//   color: el del sector que mira al observador, o null.
//   intensidad: 0 a 1 en la linterna, con el resplandor entre destellos.
//   luminosidad: luz percibida a esa distancia; 1 es el umbral.
//   haz: 0 a 1, cuánto se nota el haz en el aire; solo con niebla o lluvia, y
//     más lejos que la luz puntual porque es alargado.
// El rumbo sale de las coordenadas por trigonometría y lleva su redondeo. Quien
// está justo en el borde de un sector puede ver el color de cualquiera de los
// dos lados; `colorEn` sí es exacto con un rumbo decimal.
export function luz(faro, observador, tiempo, clima) {
  if (!faro || !faro.caracter) throw new TypeError('Faro inválido');
  if (!observador) throw new TypeError('Observador ausente');
  const x = finito(observador.x, 'Posición x');
  const z = finito(observador.z, 'Posición z');
  finito(tiempo, 'Tiempo');
  const c = validarClima(clima);
  const dx = faro.x - x, dz = faro.z - z;
  const distancia = Math.hypot(dx, dz);
  const rumbo = angulo(Math.atan2(dx, -dz) * 180 / Math.PI, 'Rumbo');
  const desdeFaro = (rumbo + 180) % 360;
  const color = colorEn(faro, desdeFaro);
  const prendido = encendidoDe(c);
  const intensidad = prendido && color ? fase(faro, tiempo, desdeFaro).intensidad : 0;
  const luminosidad = percibida(faro, distancia, c, intensidad);
  const haz = Math.min(1, c.niebla + DISPERSION_LLUVIA * c.lluvia) * intensidad * Math.min(1, luminosidad * EXTENSION);
  return { distancia, rumbo, color, encendido: prendido, intensidad, luminosidad, visible: luminosidad >= 1, haz };
}
