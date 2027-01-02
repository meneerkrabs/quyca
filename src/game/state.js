import { valida } from '../salud/reglas.js';
import { llenos } from '../combustible/tanque.js';
import { validDelivery } from './domicilio.js';
import { validMeal } from '../interiors/mesa.js';
export const price = 3143300,
  deposit = 6000000,
  helmetPrice = 120000;
// Claves añadidas después de la versión 2: una partida anterior usa el valor por defecto.
export const added = ['tanques', 'helmet', 'wear', 'warnings', 'fines', 'rental', 'stay', 'returnTo', 'dorm', 'vuelo', 'mesa', 'delivery', 'pendingDeliveries'];
export const rentals = { suv:18000, pickup:15000, 'golfkar-lang':9000, auto:12000 };
export function fresh() {
  return {
    version: 2,
    cash: 85000,
    tanques: llenos(),
    ledger: [],
    energy: 90,
    ride: 'golfkar',
    rental: '',
    home: false,
    stay: null,
    dorm: null,
    mesa: null,
    delivery: null,
    pendingDeliveries: [],
    returnTo: '',
    debt: 0,
    seconds: 0,
    stash: 0,
    photos: {},
    found: [],
    story: 0,
    vuelo: '',
    crabs: false,
    count: 0,
    job: null,
    day: 1,
    hours: 9,
    helmet: false,
    wear: true,
    warnings: 0,
    fines: 0,
  };
}
export function restore(raw) {
  if (raw.version === 1) raw = { ...fresh(), cash: raw.money };
  const s = fresh();
  function check(ok) {
    if (!ok) throw Error('JSON');
  }
  for (const k of Object.keys(s)) {
    const v = raw[k];
    if (v === undefined && added.includes(k)) continue;
    check(typeof v === typeof s[k]);
    if (typeof v === 'number')
      check(
        Number.isFinite(v) &&
          v >= 0 &&
          v <= Number.MAX_SAFE_INTEGER &&
          (['hours', 'seconds', 'energy'].includes(k) || Number.isInteger(v)),
      );
    s[k] = v;
  }
  check(
    s.version === 2 &&
      (!s.rental || Object.hasOwn(rentals,s.rental)) &&
      s.story <= 4 &&
      (!s.vuelo || (s.story === 4 && ['asiento','bogota'].includes(s.vuelo))) &&
      s.hours < 24 &&
      s.day >= 1 &&
      s.debt <= 114000000 &&
      s.debt % 47500 === 0 &&
      (s.home || !s.debt) &&
      s.seconds < 600 &&
      s.energy <= 100 &&
      ['golfkar', 'scooter', 'motor'].includes(s.ride),
  );
  const limites = llenos();
  check(s.tanques && Object.keys(s.tanques).length === Object.keys(limites).length);
  for (const [v,max] of Object.entries(limites)) {
    const n = s.tanques[v];
    check(Number.isFinite(n) && n >= 0 && n <= max);
  }
  check(Array.isArray(s.ledger) && s.ledger.every((id) => typeof id === 'string'));
  check(
    s.photos &&
      !Array.isArray(s.photos) &&
      Object.entries(s.photos).every(
        ([k, v]) => /^(spot[0-5]|animal)$/.test(k) && typeof v === 'string' && v.startsWith('data:image/jpeg;base64,'),
      ),
  );
  check(
    Array.isArray(s.found) &&
      s.found.every((f) => f && ['id', 'kind', 'name'].every((k) => typeof f[k] === 'string' && f[k].length <= 120)),
  );
  if (s.mesa !== null) check(validMeal(s.mesa,s.ledger));
  if (s.delivery !== null) check(validDelivery(s.delivery,s.ledger));
  check(Array.isArray(s.pendingDeliveries));
  // Antes, la solicitud de cierre ocupaba el único turno hasta recibir respuesta.
  if (s.delivery?.phase==='return') {
    s.pendingDeliveries=[...s.pendingDeliveries,s.delivery];
    s.delivery=null;
  }
  const orders=new Set([s.delivery?.id]);
  for (const d of s.pendingDeliveries) {
    check(d?.phase==='return' && validDelivery(d,s.ledger) && !orders.has(d.id));
    orders.add(d.id);
  }
  if (s.stay !== null) {
    const {id,hotel,unit,until} = s.stay;
    check([id,hotel,unit].every(v => typeof v === 'string' && v.length <= 64) &&
      Number.isSafeInteger(until) && until > 0 && s.ledger.includes('reserva:'+id));
  }
  if (s.dorm !== null) {
    const {key,seed,choice,next,noisy,night,clue} = s.dorm;
    check(typeof key === 'string' && key.length <= 64 && s.ledger.includes('reserva:'+key) &&
      Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff && typeof noisy === 'boolean' &&
      ['','talk','joke','quiet','gossip','sorry'].includes(choice) &&
      ['','strips','alarm','move'].includes(next) &&
      (night===undefined && clue===undefined ? Object.keys(s.dorm).length===5 :
        Number.isSafeInteger(night) && night>=0 && typeof clue==='boolean' && Object.keys(s.dorm).length===7));
  }
  if (s.job !== null) {
    const j = s.job;
    check(
      ['taxi', 'meal'].includes(j.kind) &&
        typeof j.loaded === 'boolean' &&
        typeof j.sunday === 'boolean' &&
        [j.hits, j.time].every((n) => Number.isFinite(n) && n >= 0) &&
        !s.ledger.includes('job' + s.count),
    );
  }
  // El día de la isla cuenta jornadas; el del continente es el día de la semana.
  if (raw.amanecer) {
    const { minuto, dia } = raw.amanecer;
    check(Number.isSafeInteger(minuto) && minuto >= 0 && Number.isInteger(dia) && dia >= 0 && dia < 7);
    s.amanecer = { minuto, dia };
  }
  if (raw.salud !== undefined) {
    check(valida(raw.salud));
    s.salud = { ...raw.salud };
  }
  return s;
}
export function pay(s, id, amount) {
  if (s.ledger.includes(id) || s.cash + amount < 0 || !Number.isSafeInteger(s.cash + amount)) return false;
  s.cash += amount;
  s.ledger.push(id);
  return true;
}
export function instalment(s) {
  const due = Math.min(s.debt, 47500);
  if (due && pay(s, 'term' + s.debt, -due)) s.debt -= due;
}
