// Lógica pura de la confianza: cada cuadra recuerda hechos concretos (a quién ayudaste, qué prometiste
// y si cumpliste) y de ahí sale quién acude a un llamado y por qué. Sin DOM ni Three.js; se prueba con
// node en test/confianza.test.mjs. La confianza no se compra y no mira el origen, el barrio ni la plata
// de nadie: el jugador solo aporta hechos. El tiempo es en horas de juego desde el inicio (día 1 = 0 a 24);
// la hora del día es el resto al dividir entre 24.
import { COMUNIDADES, COSAS } from './vecinos.js';
import * as D from './palabras.js';

export const BASE = 50; // confianza de partida: alcanza para que vengan tres vecinos
export const UMBRAL = 30; // con menos ganas que esto la persona no va
export const TOPE = 100;
export const VECINOS = 3; // los primeros de cada cuadra son quienes acuden primero
export const ALCANCE = { cuadra: 60, region: 85 }; // desde aquí se enteran la cuadra y después la región
export const PESO = { primera: 10, repite: 5, cumplida: 15, rota: -20 };
// Cumplir tarde no borra la promesa rota: deja el saldo de la rota más esta recuperación.
export const REPARACION = 15;
const GANAS = { ayuda: 10, cumplida: 10 }; // lo que suma haber ayudado o cumplido a esa persona
export const ESTADOS = ['pendiente', 'cumplida', 'rota', 'reparada'];

// El estado guarda solo hechos; la confianza se calcula a partir de ellos, así no hay número oculto
// que se pueda tocar. `comunidades` es el reparto de personajes y no se guarda con la partida.
export function create(comunidades = COMUNIDADES) {
  return { version: 1, comunidades, hechos: [], promesas: [] };
}

function check(ok, mensaje) {
  if (!ok) throw Error(mensaje);
}
const tope = (v) => Math.max(0, Math.min(TOPE, v));
export const hora = (t) => ((t % 24) + 24) % 24;
export const dia = (t) => Math.floor(t / 24) + 1;
const dentro = (h, [a, b]) => (a <= b ? h >= a && h < b : h >= a || h < b);
function tiempo(t) {
  check(Number.isFinite(t) && t >= 0, 'tiempo');
  return t;
}
function cuadra(state, id) {
  const c = state.comunidades.find((c) => c.id === id);
  check(c, 'comunidad');
  return c;
}
function persona(state, id) {
  for (const c of state.comunidades) {
    const p = c.personas.find((p) => p.id === id);
    if (p) return { p, c };
  }
  throw Error('persona');
}
function cosa(id) {
  check(Object.hasOwn(COSAS, id), 'cosa');
  return COSAS[id];
}
function promesa(state, id) {
  const o = state.promesas.find((o) => o.id === id);
  check(o, 'promesa');
  return o;
}
function cuadraDe(state) {
  const de = new Map();
  for (const c of state.comunidades) for (const p of c.personas) de.set(p.id, c.id);
  return de;
}
// El identificador de una promesa nueva sigue al mayor que haya, no al número de filas: un guardado
// válido puede traer ids no contiguos (p1 y p3) y p3 no puede nacer dos veces.
function siguienteId(state) {
  const mayor = state.promesas.reduce((m, o) => Math.max(m, Number(o.id.slice(1))), 0);
  return `p${mayor + 1}`;
}

// Confianza de una cuadra: la de partida más sus hechos. Ayudar a alguien de la cuadra suma, y vale
// menos cuando se repite lo mismo con la misma persona. Cada promesa cuenta según cómo terminó:
// cumplida suma, rota resta y reparada (cumplida tarde) recupera solo una parte de lo que restó.
export function confianza(state, comunidad) {
  cuadra(state, comunidad);
  const de = cuadraDe(state);
  let t = BASE;
  const vistas = new Set();
  for (const h of state.hechos) {
    if (de.get(h.quien) !== comunidad) continue;
    const clave = `${h.quien}:${h.cosa}`;
    t += vistas.has(clave) ? PESO.repite : PESO.primera;
    vistas.add(clave);
  }
  const saldo = { cumplida: PESO.cumplida, rota: PESO.rota, reparada: PESO.rota + REPARACION };
  for (const o of state.promesas) {
    if (de.get(o.quien) !== comunidad) continue;
    t += saldo[o.estado] ?? 0;
  }
  return tope(t);
}

// Quién se entera del llamado: tres vecinos, después la cuadra entera y más adelante la región.
export function alcance(state, comunidad) {
  const t = confianza(state, comunidad);
  return t >= ALCANCE.region ? 'region' : t >= ALCANCE.cuadra ? 'cuadra' : 'vecinos';
}

function alcanzables(state, id) {
  const c = cuadra(state, id);
  if (alcance(state, id) === 'vecinos') return c.personas.slice(0, VECINOS).map((p) => [p, c]);
  if (alcance(state, id) === 'cuadra') return c.personas.map((p) => [p, c]);
  return state.comunidades
    .filter((o) => o.region === c.region)
    .flatMap((o) => o.personas.map((p) => [p, o]));
}

// Las ganas de una persona: la confianza de su cuadra más lo que el jugador hizo por ella directamente.
function ganas(state, p, comunidad) {
  let g = confianza(state, comunidad);
  if (state.hechos.some((h) => h.quien === p.id)) g += GANAS.ayuda;
  if (state.promesas.some((o) => o.quien === p.id && o.estado === 'cumplida')) g += GANAS.cumplida;
  return tope(g);
}

// La decisión de una persona, con sus palabras. Primero mandan los motivos concretos: una promesa
// rota con ella, el trabajo, el descanso y el desacuerdo; al final la confianza. Nunca se lee el
// origen, el barrio ni nada del jugador.
function decide(state, p, c, cosaId, ahora, de) {
  const no = (razon, palabras) => ({ id: p.id, nombre: p.nombre, razon, palabras });
  const rota = state.promesas.find((o) => o.quien === p.id && o.estado === 'rota');
  if (rota) return no('promesa', D.promesa(dia(rota.at), COSAS[rota.cosa]));
  const h = hora(ahora);
  if (p.trabajo && dentro(h, p.trabajo)) return no('trabajo', D.trabajo(p.trabajo[1]));
  if (p.descansa && dentro(h, p.descansa)) return no('cansancio', D.cansancio());
  if (p.no?.includes(cosaId)) return no('desacuerdo', D.desacuerdo());
  if (ganas(state, p, c.id) < UMBRAL) {
    // La confianza de una cuadra solo baja por promesas rotas o cumplidas tarde: la persona dice esas
    // cuentas de su cuadra, nunca que apenas se conocen a quien ya le falló o llegó tarde.
    const enCuadra = (estado) => state.promesas.filter((o) => o.estado === estado && de.get(o.quien) === c.id).length;
    return no('confianza', D.pocaConfianza(enCuadra('rota'), enCuadra('reparada')));
  }
  const resueltas = state.promesas.filter((o) => o.quien === p.id && o.estado !== 'pendiente');
  const hecha = state.hechos.find((x) => x.quien === p.id);
  const palabras =
    resueltas.at(-1)?.estado === 'reparada'
      ? D.repara()
      : resueltas.at(-1)?.estado === 'cumplida'
        ? D.cumple()
        : hecha
          ? D.ayuda(COSAS[hecha.cosa])
          : D.llega();
  return { id: p.id, nombre: p.nombre, palabras };
}

// Llamar a una cuadra para algo concreto. Devuelve el alcance, la confianza y, por cada persona a la
// que llegó el llamado, si viene y con qué palabras, o por qué no viene. `jugador` es el perfil del
// jugador (origen, barrio, plata): se acepta para que el juego lo pase, pero aquí no se lee.
export function llamar(state, { comunidad, cosa: cosaId, ahora, jugador }) {
  void jugador;
  cosa(cosaId);
  tiempo(ahora);
  cuadra(state, comunidad);
  const de = cuadraDe(state);
  const vienen = [];
  const noVienen = [];
  for (const [p, c] of alcanzables(state, comunidad)) {
    const d = decide(state, p, c, cosaId, ahora, de);
    (d.razon ? noVienen : vienen).push(d);
  }
  return { alcance: alcance(state, comunidad), confianza: confianza(state, comunidad), vienen, noVienen };
}

// Un hecho concreto: ayudaste a alguien con algo. La primera vez vale entero; repetir lo mismo vale menos.
export function ayuda(state, { quien, cosa: cosaId, ahora }) {
  persona(state, quien);
  cosa(cosaId);
  tiempo(ahora);
  const repite = state.hechos.some((h) => h.quien === quien && h.cosa === cosaId);
  state.hechos.push({ at: ahora, quien, cosa: cosaId });
  return { ok: true, repite, palabras: repite ? D.graciasOtra() : D.gracias(COSAS[cosaId]) };
}

// Prometer algo concreto a alguien para dentro de un plazo (en horas).
export function prometer(state, { quien, cosa: cosaId, plazo, ahora }) {
  persona(state, quien);
  const label = cosa(cosaId);
  tiempo(ahora);
  check(Number.isFinite(plazo) && plazo > 0, 'plazo');
  if (state.promesas.some((o) => o.quien === quien && o.cosa === cosaId && o.estado === 'pendiente'))
    return { ok: false, razon: 'pendiente', palabras: D.yaPrometio() };
  const o = {
    id: siguienteId(state),
    quien,
    cosa: cosaId,
    at: ahora,
    due: ahora + plazo,
    estado: 'pendiente',
  };
  state.promesas.push(o);
  return { ok: true, id: o.id, palabras: D.prometio(persona(state, quien).p.nombre, label, dia(o.due)) };
}

// Cumplir una promesa. A tiempo queda cumplida; después del plazo, o si ya se rompió, queda reparada:
// la persona vuelve a acudir, pero la cuadra recuerda que llegó tarde. Una promesa ya resuelta no se
// cumple dos veces, y una rota solo se repara en el momento en que se rompió o después: `resuelto`
// nunca retrocede.
export function cumplir(state, { id, ahora }) {
  const o = promesa(state, id);
  tiempo(ahora);
  check(ahora >= o.at, 'tiempo'); // una promesa no se resuelve antes de hacerse
  if (o.estado !== 'pendiente' && o.estado !== 'rota') return { ok: false, razon: 'resuelta' };
  if (o.estado === 'rota') check(ahora >= o.resuelto, 'tiempo'); // una rota no se repara antes de romperse
  const aTiempo = o.estado === 'pendiente' && ahora <= o.due;
  o.estado = aTiempo ? 'cumplida' : 'reparada';
  o.resuelto = ahora;
  return {
    ok: true,
    estado: o.estado,
    palabras: aTiempo ? D.cumplio(COSAS[o.cosa]) : D.tarde(COSAS[o.cosa]),
  };
}

// Dejar esperando a alguien: la promesa se rompe en ese momento.
export function cancelar(state, { id, ahora }) {
  const o = promesa(state, id);
  tiempo(ahora);
  check(ahora >= o.at, 'tiempo'); // una promesa no se rompe antes de hacerse
  if (o.estado !== 'pendiente') return { ok: false, razon: 'resuelta' };
  o.estado = 'rota';
  o.resuelto = ahora;
  return { ok: true, palabras: D.cancelo(persona(state, o.quien).p.nombre, COSAS[o.cosa]) };
}

// El paso del tiempo. El juego llama a vencer en cada paso, antes de llamar a la cuadra o de pedir
// caminos, con la hora de juego actual. Toda promesa pendiente cuyo plazo ya pasó se rompe ahí.
// - El plazo vence estrictamente: con `ahora === due` la promesa sigue pendiente y cumplirla entonces
//   cuenta como cumplida. Un instante después es tarde.
// - La promesa se rompe en su plazo, no en el momento del paso: `resuelto` queda en `due`. Por eso
//   repararla con cumplir exige `ahora >= due`, y por eso una rota por cancelar (que pone `resuelto`
//   en la hora de la cancelación) se repara desde esa hora.
// - Devuelve una ficha por promesa rota en este paso (`id`, `quien`, `nombre`, `cosa`, `palabras`), en
//   el orden en que están guardadas, para avisar una sola vez. Una promesa ya rota no vuelve a
//   aparecer; las cumplidas y reparadas no cambian.
// - Si el juego no llama a vencer, una promesa vencida sigue pendiente: no resta confianza, no bloquea
//   a la persona y no aparece en caminos. Cumplirla después del plazo da igual una reparación.
// - Mientras sigue rota, la persona no acude (`razon: 'promesa'`) y la cuadra pierde PESO.rota hasta
//   que se repara.
export function vencer(state, ahora) {
  tiempo(ahora);
  const rota = state.promesas.filter((o) => o.estado === 'pendiente' && ahora > o.due);
  for (const o of rota) {
    o.estado = 'rota';
    o.resuelto = o.due;
  }
  return rota.map((o) => ({
    id: o.id,
    quien: o.quien,
    nombre: persona(state, o.quien).p.nombre,
    cosa: o.cosa,
    palabras: D.vencio(persona(state, o.quien).p.nombre, COSAS[o.cosa]),
  }));
}

// Ofrecer plata a cambio de confianza: la persona lo rechaza con palabras y no queda ningún hecho.
export function ofrecer(state, { quien, plata }) {
  persona(state, quien);
  void plata;
  return { ok: false, razon: 'plata', palabras: D.plata() };
}

// Los caminos concretos para recuperar la confianza de una cuadra: cumplir tarde cada promesa rota de
// esa cuadra (las de otras cuadras se arreglan pidiendo sus propios caminos) y ayudar con algo a cada
// persona de la cuadra que no rechace todo. Nunca está vacío mientras la cuadra tenga gente.
export function caminos(state, comunidad) {
  const c = cuadra(state, comunidad);
  const de = cuadraDe(state);
  const nombre = (quien) => persona(state, quien).p.nombre;
  return [
    ...state.promesas
      .filter((o) => o.estado === 'rota' && de.get(o.quien) === comunidad)
      .map((o) => ({
        accion: 'cumplir',
        id: o.id,
        quien: o.quien,
        nombre: nombre(o.quien),
        cosa: o.cosa,
        palabras: D.caminoCumplir(nombre(o.quien), COSAS[o.cosa]),
      })),
    ...c.personas.flatMap((p) => {
      const primera = Object.keys(COSAS).find((k) => !p.no?.includes(k));
      return primera
        ? [{ accion: 'ayuda', quien: p.id, nombre: p.nombre, cosa: primera, palabras: D.caminoAyudar(p.nombre, COSAS[primera]) }]
        : [];
    }),
  ];
}

// La partida guarda solo los hechos y las promesas, como datos planos.
export function save(state) {
  return {
    version: 1,
    hechos: state.hechos.map(({ at, quien, cosa }) => ({ at, quien, cosa })),
    promesas: state.promesas.map(({ id, quien, cosa, at, due, estado, resuelto }) =>
      resuelto === undefined ? { id, quien, cosa, at, due, estado } : { id, quien, cosa, at, due, estado, resuelto },
    ),
  };
}

// Recuperar lo guardado. Sin confianza guardada (partida anterior) empieza de cero; un guardado
// mal formado se rechaza con Error('JSON'), como el resto de la partida, en vez de inventar hechos.
// Se aceptan ids no contiguos, nunca repetidos. Los tiempos deben poder haber salido del modelo:
// `at <= due`; una resuelta tiene `resuelto >= at`; una cumplida (a tiempo) además `resuelto <= due`;
// rota y reparada pueden quedar antes o después del plazo (cancelar antes del plazo y cumplir antes
// también da una reparada). Lo que el modelo guarda siempre pasa por aquí.
export function load(raw, comunidades = COMUNIDADES) {
  if (raw === undefined || raw === null) return create(comunidades);
  const state = create(comunidades);
  const json = (ok) => check(ok, 'JSON');
  const num = (v) => Number.isFinite(v) && v >= 0;
  json(raw && typeof raw === 'object' && !Array.isArray(raw) && raw.version === 1);
  json(Array.isArray(raw.hechos) && Array.isArray(raw.promesas));
  const de = cuadraDe(state);
  for (const h of raw.hechos) {
    json(h && num(h.at) && de.has(h.quien) && Object.hasOwn(COSAS, h.cosa));
    state.hechos.push({ at: h.at, quien: h.quien, cosa: h.cosa });
  }
  const ids = new Set();
  for (const o of raw.promesas) {
    json(o && typeof o.id === 'string' && /^p[1-9]\d*$/.test(o.id) && !ids.has(o.id));
    ids.add(o.id);
    json(de.has(o.quien) && Object.hasOwn(COSAS, o.cosa) && num(o.at) && num(o.due) && o.due >= o.at);
    json(ESTADOS.includes(o.estado));
    if (o.estado === 'pendiente') json(o.resuelto === undefined);
    else {
      json(num(o.resuelto) && o.resuelto >= o.at);
      // Cumplida a tiempo no puede resolverse después del plazo: eso el modelo lo guarda como reparada.
      if (o.estado === 'cumplida') json(o.resuelto <= o.due);
    }
    state.promesas.push({
      id: o.id,
      quien: o.quien,
      cosa: o.cosa,
      at: o.at,
      due: o.due,
      estado: o.estado,
      ...(o.estado === 'pendiente' ? {} : { resuelto: o.resuelto }),
    });
  }
  return state;
}
