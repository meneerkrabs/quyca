// Lógica pura de la cadena del pescado en San Andrés: Don Joel sale a pescar a La Piscinita,
// vuelve con la captura, el repartidor la lleva a La Olla Azul y el pescado con yuca entra en
// la carta hasta agotarse. Sin DOM ni Three.js, así que se prueba con node.
// Las reglas de pesca son las de src/water/model.js (especies, vedas, bahía, caña o línea de
// mano, precio por pieza, tensión de la línea). Aquí solo se encadenan; no se inventa ninguna.
import { pay } from '../game/state.js';
import { menu } from '../interiors/mesa.js';
import { restaurant } from '../interiors/rules.js';
import { bay, cast, closed, line, settle } from '../water/model.js';

export const ROLES = ['pescador', 'repartidor'];
export const NPC = { pescador: 'npc:pescador', repartidor: 'npc:repartidor' };
export const PLATO = menu.findIndex(([nombre]) => nombre === 'Pescado con yuca');
// Flete del repartidor por lote: la misma tarifa fija del reparto de Domi Azul.
export const FLETE = 4000;
// Propuestas de equilibrio del juego, no medidas reales.
export const PIEZAS = 3; // piezas vendibles por salida
export const LANZAMIENTOS = 6; // lanzamientos como máximo por salida
export const T_MAR = 120; // segundos de faena como máximo
export const DESCANSO = 30; // segundos en tierra antes de volver a salir
export const VIENTO = 10; // m/s: desde aquí no sale
export const LLUVIA = 0.6; // de 0 a 1: desde aquí no sale
export const VEL_REPARTIDOR = 12; // m/s por la vía
export const CERCA = 9; // metros para recoger o entregar, como en Domicilios
// La Piscinita es el sitio de pesca desde la orilla que ya ofrece el módulo del mar
// (© OpenStreetMap contributors, ODbL 1.0, data/san-andres/osm.json). La profundidad es la de
// diepte.bin en ese punto. La puerta es la del corrientazo ficticio de North End.
export const PUNTO = { x: -1590.5, z: 3472.7, depth: 2, nombre: 'La Piscinita' };
export const PUERTA = restaurant ? { x: restaurant.puerta[0], z: restaurant.puerta[1] } : null;
export const viaje = (spot, puerta = PUERTA) =>
  puerta ? Math.hypot(puerta.x - spot.x, puerta.z - spot.z) / VEL_REPARTIDOR : 0;
export const T_CAMINO = viaje(PUNTO);

const FASES = ['tierra', 'mar', 'muelle', 'camino', 'puerta'];
const ESPECIES = ['snapper', 'grunt', 'jack', 'parrot', 'turtle', 'shark'];
const NOMBRES = {
  snapper: 'Pargo',
  grunt: 'Ronco',
  jack: 'Jurel',
  parrot: 'Pez loro',
  turtle: 'Tortuga',
  shark: 'Tiburón nodriza',
};
const REGISTRO = 40;
// El precio de cada pieza es el de src/water/model.js: caña 8.500, línea de mano 5.500.
const tarifa = (cana) => cast('', cana, 0, 12, 0, 1, () => 0).amount;
export const recibo = (lote, rol) => `pescado:${lote}:${rol}`;
export const playerId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128 && !v.startsWith('npc:');
export const cerca = (p, v) => !!p && !!v && Math.hypot(p.x - v.x, p.z - v.z) < CERCA;
// Mal tiempo para salir: tormenta, viento fuerte o lluvia fuerte, como los presets del clima.
export const rough = (w) =>
  !!w?.storm || (Number.isFinite(w?.wind) ? w.wind : 0) >= VIENTO || (Number.isFinite(w?.rain) ? w.rain : 0) >= LLUVIA;

function inicial() {
  return {
    v: 1,
    t: 0,
    // Revisión: sube con cada mutación. La hora sola no basta porque vender, tomar o dejar un
    // puesto no avanzan el reloj, y una muestra de antes de una venta no debe retrocederla.
    rev: 0,
    fase: 'tierra',
    espera: DESCANSO,
    roles: { pescador: null, repartidor: null },
    lote: null,
    pez: null,
    lanzamientos: 0,
    faena: 0,
    resto: 0,
    clima: 'bueno',
    stock: 0,
    llegaron: 0,
    vendidos: 0,
    salidas: 0,
    recibidos: [],
    pagos: [],
    registro: [],
  };
}

// Validación completa antes de aceptar una instantánea. El relevo de anfitrión parte de ella,
// así que no puede traer stock negativo, ventas sin llegada ni piezas con otro precio.
export function valid(s, { month = 5, camino = T_CAMINO } = {}) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  if (s.v !== 1 || !FASES.includes(s.fase) || !['bueno', 'malo'].includes(s.clima)) return false;
  const numero = (n, max = Infinity) => Number.isFinite(n) && n >= 0 && n <= max;
  const entero = (n) => Number.isSafeInteger(n) && n >= 0;
  const loteId = (v) => typeof v === 'string' && /^lote:[1-9]\d*$/.test(v);
  if (![s.t, s.espera, s.faena, s.resto].every((n) => numero(n))) return false;
  if (!numero(s.espera, DESCANSO) || !numero(s.faena, T_MAR) || !numero(s.resto, camino)) return false;
  if (![s.rev, s.stock, s.llegaron, s.vendidos, s.salidas, s.lanzamientos].every(entero)) return false;
  if (s.lanzamientos > LANZAMIENTOS || s.stock + s.vendidos !== s.llegaron) return false;
  if (!s.roles || Object.keys(s.roles).length !== 2 || !ROLES.every((r) => s.roles[r] === null || playerId(s.roles[r])))
    return false;
  if (!Array.isArray(s.recibidos) || !s.recibidos.every(loteId) || new Set(s.recibidos).size !== s.recibidos.length)
    return false;
  if (s.recibidos.length > s.salidas || s.recibidos.length > s.llegaron) return false;
  // Cada lote recibido trajo entre una y PIEZAS piezas: sin lote recibido no hay existencias.
  if (s.llegaron > PIEZAS * s.recibidos.length) return false;
  if (s.recibidos.some((id) => +id.slice(5) > s.salidas)) return false;
  const pagos = (id) => [recibo(id, 'pescador'), recibo(id, 'repartidor')];
  if (!Array.isArray(s.pagos) || new Set(s.pagos).size !== s.pagos.length) return false;
  if (!s.pagos.every((k) => typeof k === 'string' && /^pescado:lote:[1-9]\d*:(pescador|repartidor)$/.test(k)))
    return false;
  if (!s.recibidos.every((id) => pagos(id).every((k) => s.pagos.includes(k)))) return false;
  // Un cobro del lote en manos solo es posible si el repartidor ya lo recogió y la entrega falló a medias.
  const cobrado = (k) => {
    const id = k.slice(8, k.lastIndexOf(':'));
    return id === s.lote?.id ? s.lote.recogido : s.recibidos.includes(id);
  };
  if (!s.pagos.every(cobrado)) return false;
  if (!Array.isArray(s.registro) || s.registro.length > REGISTRO) return false;
  if (!s.registro.every((l) => typeof l === 'string' && l.length <= 200)) return false;
  const persona = (v, npc) => v === npc || playerId(v);
  // Fuera del camino el viaje siempre está en cero: una entrega anticipada lo limpia.
  if (s.fase !== 'camino' && s.resto !== 0) return false;
  if (s.fase === 'tierra') return s.lote === null && s.pez === null;
  const l = s.lote;
  if (!l || l.id !== `lote:${s.salidas}` || s.recibidos.includes(l.id) || typeof l.cana !== 'boolean') return false;
  if (!persona(l.pescador, NPC.pescador) || typeof l.recogido !== 'boolean') return false;
  if (l.recogido !== ['camino', 'puerta'].includes(s.fase)) return false;
  if (l.recogido ? !persona(l.portador, NPC.repartidor) : l.portador !== null) return false;
  if (!Array.isArray(l.piezas) || l.piezas.length > PIEZAS) return false;
  // Cada pieza lleva el número de su lanzamiento, en orden creciente y menor que el total.
  const lance = (p) => (typeof p?.id === 'string' && p.id.startsWith(l.id + ':') ? +p.id.slice(l.id.length + 1) : NaN);
  if (
    !l.piezas.every(
      (p, k) =>
        Number.isInteger(lance(p)) &&
        lance(p) < s.lanzamientos &&
        (k === 0 || lance(p) > lance(l.piezas[k - 1])) &&
        ESPECIES.includes(p.kind) &&
        !closed(p.kind, month) &&
        p.amount === tarifa(l.cana),
    )
  )
    return false;
  if (s.lanzamientos < l.piezas.length + (s.pez ? 1 : 0)) return false;
  const f = s.pez;
  if (f === null) return true;
  if (s.fase !== 'mar' || !f || f.id !== `${l.id}:${s.lanzamientos - 1}` || f.rod !== l.cana) return false;
  if (!ESPECIES.includes(f.kind) || f.protected !== closed(f.kind, month) || f.amount !== tarifa(l.cana)) return false;
  return (
    ['wait', 'bite', 'fight'].includes(f.phase) &&
    Number.isFinite(f.time) &&
    f.time <= 6 &&
    numero(f.tension, 1) &&
    numero(f.progress, 1) &&
    typeof f.held === 'boolean'
  );
}

// Quien simula la cadena (el anfitrión) guarda el stock y los recibos. El dinero vive en la
// bolsa de cada persona: `change(quien, aplicar, motivo)` es el inventory.change del juego y
// devuelve false si no se guardó. Sin `change` se llevan bolsas de memoria para la prueba.
export function cadena(opts = {}) {
  const clock = opts.clock ?? { hours: 9 };
  const month = opts.month ?? 5;
  const rng = opts.rng ?? Math.random;
  const pull = opts.pull;
  const cana = opts.cana ?? true;
  const spot = opts.spot ?? PUNTO;
  const puerta = Object.hasOwn(opts, 'puerta') ? opts.puerta : PUERTA;
  // Sin local no hay cadena: el corrientazo ficticio puede estar cerrado por una corrección.
  if (!puerta) throw Error('La Olla Azul está cerrada');
  const camino = viaje(spot, puerta);
  const bolsas = new Map();
  const change =
    opts.change ??
    ((quien, aplicar) => {
      const s = bolsas.get(quien) ?? { cash: 0, ledger: [] };
      const next = { cash: s.cash, ledger: s.ledger.slice() };
      if (!aplicar(next)) return false;
      bolsas.set(quien, next);
      return true;
    });
  let state = inicial();
  const quien = (rol) => state.roles[rol] ?? NPC[rol];
  const nombre = (rol) => state.roles[rol] ?? (rol === 'pescador' ? 'Don Joel' : 'el repartidor');
  function log(texto) {
    state.registro.push(`${Math.floor(state.t)} s · ${texto}`);
    if (state.registro.length > REGISTRO) state.registro.shift();
  }
  // La entrada del jugador (Espacio) llega con `pull` y solo manda mientras un jugador ocupa el
  // puesto de pescador. Sin titular, el pescador ficticio tira en la picada y suelta por encima
  // del 62 % de tensión, como la prueba del módulo del mar, aunque quien dejó el puesto siga pulsando.
  const tirar = (f) =>
    (state.roles.pescador && pull ? pull(f) : f.phase === 'bite' || (f.phase === 'fight' && f.tension < 0.62));
  function lanzar() {
    state.lanzamientos++;
    // La caña es la del lote: tras un relevo, el anfitrión que continúa puede tener otra opción local.
    state.pez = cast(`${state.lote.id}:${state.lanzamientos - 1}`, state.lote.cana, spot.depth, clock.hours, spot.x, month, rng);
  }
  function resolver() {
    const f = state.pez;
    if (f.phase === 'caught') {
      if (f.protected) {
        settle(f, false);
        log(`Liberado: ${NOMBRES[f.kind]}`);
      } else {
        settle(f, true, (e) => state.lote.piezas.push({ id: e.id, kind: f.kind, amount: e.amount }));
        log(`Captura: ${NOMBRES[f.kind]} · $${f.amount}`);
      }
    } else log(`Se escapó: ${NOMBRES[f.kind]}`);
    state.pez = null;
  }
  function pescar(dt) {
    let resto = dt;
    while (resto > 1e-9) {
      if (!state.pez && state.lanzamientos < LANZAMIENTOS && state.lote.piezas.length < PIEZAS) lanzar();
      if (!state.pez) break;
      const h = Math.min(resto, 1 / 60);
      line(state.pez, h, tirar(state.pez));
      resto -= h;
      if (state.pez.phase === 'caught' || state.pez.phase === 'lost') resolver();
    }
    state.faena = Math.min(T_MAR, state.faena + dt);
    const lleno = state.lote.piezas.length >= PIEZAS || state.lanzamientos >= LANZAMIENTOS;
    if ((!state.pez && lleno) || state.faena >= T_MAR) volver();
  }
  function volver() {
    const n = state.lote.piezas.length;
    state.pez = null;
    if (!n) {
      log(`${nombre('pescador')} vuelve sin pescado`);
      state.lote = null;
      state.fase = 'tierra';
      state.espera = DESCANSO;
    } else {
      log(`${nombre('pescador')} vuelve con ${n} ${n === 1 ? 'pieza' : 'piezas'}`);
      state.fase = 'muelle';
    }
  }
  // Cada paso lo decide su titular: el jugador que ocupa el puesto llama a salir, recoger o
  // entregar; el pescador y el repartidor ficticios lo hacen solos en step.
  function salir() {
    if (state.fase !== 'tierra' || state.lote || state.pez) return false;
    if (state.clima === 'malo') {
      log(`Mal tiempo: ${nombre('pescador')} no sale`);
      return false;
    }
    if (bay(spot.x, spot.z)) {
      log('Prohibido pescar en la bahía');
      return false;
    }
    state.salidas++;
    state.lote = { id: `lote:${state.salidas}`, cana, pescador: quien('pescador'), piezas: [], recogido: false, portador: null };
    state.lanzamientos = 0;
    state.faena = 0;
    state.pez = null;
    state.fase = 'mar';
    log(`${nombre('pescador')} sale a pescar a ${spot.nombre}`);
    state.rev++;
    return true;
  }
  // Entrega del muelle al repartidor: un lote se recoge una sola vez.
  function recoger(de) {
    if (state.fase !== 'muelle' || !state.lote || state.lote.recogido) return false;
    if (state.roles.repartidor && !cerca(de, spot)) return false;
    state.lote.recogido = true;
    state.lote.portador = quien('repartidor');
    state.fase = 'camino';
    state.resto = camino;
    log(`${nombre('repartidor')} recoge ${state.lote.piezas.length} piezas`);
    state.rev++;
    return true;
  }
  // Recepción en La Olla Azul: cada bolsa cobra una sola vez por lote y el stock solo sube si
  // todos los cobros se guardaron. Si falla, el lote espera en la puerta y se vuelve a intentar.
  // Un cobro a medias también sube la revisión, para que una muestra anterior no lo deshaga.
  function entregar(de) {
    const l = state.lote;
    if (!l?.recogido || !['camino', 'puerta'].includes(state.fase) || state.recibidos.includes(l.id)) return false;
    if (state.roles.repartidor && !cerca(de, puerta)) return false;
    const suma = l.piezas.reduce((v, p) => v + p.amount, 0);
    for (const [persona, rol, amount] of [
      [l.pescador, 'pescador', suma],
      [l.portador, 'repartidor', FLETE],
    ]) {
      const key = recibo(l.id, rol);
      if (state.pagos.includes(key)) continue;
      if (!change(persona, (s) => pay(s, key, amount), 'La Olla Azul')) return false;
      state.pagos.push(key);
      state.rev++;
    }
    const n = l.piezas.length;
    state.recibidos.push(l.id);
    state.llegaron += n;
    state.stock += n;
    state.lote = null;
    state.fase = 'tierra';
    // Una entrega antes de tiempo deja el viaje en cero; fuera del camino el resto no tiene sentido.
    state.resto = 0;
    state.espera = DESCANSO;
    log(`La Olla Azul recibe ${n} ${n === 1 ? 'pieza' : 'piezas'} · ${menu[PLATO][0]} en la carta`);
    state.rev++;
    return true;
  }
  function step(dt, weather) {
    if (!(dt > 0) || !Number.isFinite(dt)) return false;
    state.t += dt;
    state.rev++;
    if (weather) {
      const clima = rough(weather) ? 'malo' : 'bueno';
      if (clima !== state.clima) {
        state.clima = clima;
        log(clima === 'malo' ? 'El tiempo empeora' : 'El tiempo mejora');
      }
    }
    switch (state.fase) {
      case 'tierra':
        if (!state.roles.pescador) {
          state.espera = Math.max(0, state.espera - dt);
          if (!state.espera && !salir()) state.espera = DESCANSO;
        }
        break;
      case 'mar':
        pescar(dt);
        break;
      case 'muelle':
        if (!state.roles.repartidor) recoger();
        break;
      case 'camino':
      case 'puerta':
        // El repartidor ficticio entrega al llegar; el jugador puede llegar antes por la vía.
        if (state.fase === 'camino') {
          state.resto = Math.max(0, state.resto - dt);
          if (state.resto) break;
          state.fase = 'puerta';
        }
        if (!state.roles.repartidor) entregar();
        break;
    }
    return true;
  }
  function take(rol, id) {
    if (!ROLES.includes(rol) || !playerId(id) || state.roles[rol] === id) return false;
    state.roles[rol] = id;
    // Quien lleva el lote a la puerta cobra el flete, también si toma el puesto en el camino.
    if (rol === 'repartidor' && state.lote?.recogido) state.lote.portador = id;
    log(`${id} toma el puesto de ${rol}`);
    state.rev++;
    return true;
  }
  function leave(rol, id) {
    if (!ROLES.includes(rol) || !state.roles[rol] || (id !== undefined && state.roles[rol] !== id)) return false;
    log(`${state.roles[rol]} deja el puesto de ${rol}`);
    if (rol === 'repartidor' && state.lote?.recogido && state.lote.portador === state.roles[rol])
      state.lote.portador = NPC.repartidor;
    state.roles[rol] = null;
    state.rev++;
    return true;
  }
  // Venta en La Olla Azul: nunca más platos de pescado de los que llegaron.
  function vender(n = 1) {
    if (!Number.isSafeInteger(n) || n < 0) return 0;
    const k = Math.min(n, state.stock);
    if (!k) return 0;
    state.stock -= k;
    state.vendidos += k;
    if (!state.stock) log(`Agotado: ${menu[PLATO][0]}`);
    state.rev++;
    return k;
  }
  function carta() {
    return menu.map(([nombre, precio], i) => ({
      nombre,
      precio,
      disponible: i !== PLATO || state.stock > 0,
      existencias: i === PLATO ? state.stock : null,
    }));
  }
  return {
    step,
    salir,
    recoger,
    entregar,
    vender,
    carta,
    take,
    leave,
    pack: () => structuredClone(state),
    // Instantánea para el relevo de anfitrión. Una atrasada no retrocede la cadena: ni por hora
    // ni por revisión, que también sube con las ventas, los cobros y los cambios de puesto.
    apply(snap) {
      if (!valid(snap, { month, camino }) || snap.t < state.t || snap.rev < state.rev) return false;
      state = structuredClone(snap);
      return true;
    },
    get fase() {
      return state.fase;
    },
    get stock() {
      return state.stock;
    },
    get clima() {
      return state.clima;
    },
    bolsa: (persona) => bolsas.get(persona),
  };
}
