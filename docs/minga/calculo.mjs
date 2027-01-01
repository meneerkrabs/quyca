// Calculadora del diseño de la minga (#162). No forma parte del juego.
// Reproduce las tablas de DISENO.md y comprueba sus reglas: node docs/minga/calculo.mjs
import assert from 'node:assert/strict';
import { fresh, pay } from '../../src/game/state.js';

const JORNADA = 480, TRAMOS = 3, META = 66, UNIDAD = 144, OLLA = 48, ALMUERZO = 40, REVISION = 10, MAXIMO = 25;
const base = { piedra: 5, carga: 4, zanja: 5, cocina: 2, musicaPiedra: 1, musicaCarga: 1, vigia: 1, ingeniera: 1 };
const conductores = { piedra: 1, carga: 2, zanja: 1 };
const personas = o => Object.values(o).reduce((a, b) => a + b);

// Un paso es un minuto ficticio, es decir, un segundo real a velocidad normal.
export function obra({ invita = false, barra = false, tarea = '', quita = '', seVa = Infinity, hasta = 5 * JORNADA } = {}) {
  const hecho = { piedra: 0, carga: 0, zanja: 0 }, puntos = { piedra: 0, carga: 0, zanja: 0, cocina: 0 };
  const abiertos = [], terminados = [];
  let dia = 3, minuto = 0, comida = -1, revisa = 0, m = 0;
  for (; m < hasta && abiertos.length < TRAMOS; m++) {
    if (minuto === JORNADA) { dia++; minuto = 0; comida = -1; puntos.cocina = 0; }
    const segundoDia = dia > 3;
    const gente = { ...base };
    if (invita || segundoDia) for (const k in conductores) gente[k] += conductores[k];
    if (quita) gente[quita]--;
    if (tarea && m < seVa) gente[tarea]++;
    assert(personas(gente) <= MAXIMO);
    minuto++;
    if (!gente.vigia) continue;
    if (comida < 0 && puntos.cocina >= OLLA * UNIDAD) comida = minuto;
    if (comida >= 0 && minuto < comida + ALMUERZO) continue;
    if (comida < 0) puntos.cocina += 12 * gente.cocina;
    const meta = (abiertos.length + 1) * META;
    // La revisión empieza el minuto siguiente al último de trabajo. Sin ingeniera no avanza.
    if (Object.values(hecho).every(v => v >= meta)) {
      if (gente.ingeniera && ++revisa === REVISION) { abiertos.push({ dia, minuto }); revisa = 0; }
      continue;
    }
    const cansancio = comida < 0 && minuto > 240 ? 3 : 0;
    const ritmo = {
      piedra: (gente.musicaPiedra ? 12 : 10) + (barra || segundoDia ? 2 : 0) - cansancio,
      carga: (gente.musicaCarga ? 12 : 10) - cansancio,
      zanja: 12 - cansancio,
    };
    const manos = { piedra: gente.piedra, zanja: gente.zanja, carga: gente.carga };
    // Quien acaba su parte del tramo pasa a la tarea más atrasada.
    const atrasada = Object.keys(manos).filter(k => hecho[k] < meta).reduce((a, b) => puntos[b] < puntos[a] ? b : a);
    for (const k in manos) if (hecho[k] >= meta) { manos[atrasada] += manos[k]; manos[k] = 0; }
    for (const k in manos) {
      // Solo se carga una piedra que ya salió de la calzada.
      const tope = k === 'carga' ? hecho.piedra : meta;
      puntos[k] = Math.min(puntos[k] + manos[k] * ritmo[k], tope * UNIDAD);
      hecho[k] = Math.floor(puntos[k] / UNIDAD);
    }
    assert(hecho.carga <= hecho.piedra);
    if (Object.values(hecho).every(v => v >= meta)) terminados.push({ dia, minuto });
  }
  return { abiertos, terminados, hecho, puntos, minutos: m };
}
export const hora = ({ dia, minuto }) => `día ${dia}, ${String(7 + Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;

const productos = {
  papa: { base: 2000, hay: 14, venta: 4, lote: 12, pide: 3 },
  queso: { base: 12000, hay: 12, venta: 3, lote: 10, pide: 1 },
  platano: { base: 1200, hay: 16, venta: 5, lote: 14, pide: 3 },
};
const factor = n => n >= 12 ? 100 : n >= 7 ? 115 : n >= 3 ? 130 : 140;
export function tienda(abre, dias = 7) {
  const hay = Object.fromEntries(Object.entries(productos).map(([k, p]) => [k, p.hay]));
  return Array.from({ length: dias }, (_, i) => {
    const dia = i + 1, unidades = { ...hay }, precios = {};
    let encargo = 0, alcanza = true;
    for (const [k, p] of Object.entries(productos)) {
      precios[k] = Math.round(p.base * factor(hay[k]) / 10000) * 100;
      encargo += precios[k] * p.pide;
      alcanza &&= hay[k] >= p.pide;
      // La compra del jugador ya forma parte de la venta del día.
      assert(p.pide <= p.venta);
      hay[k] -= Math.min(p.venta, Math.max(0, hay[k] - 2));
      // El lote detenido llega la noche de la apertura. Después vuelve el envío diario.
      if (dia === abre) hay[k] += p.lote;
      if (dia > abre) hay[k] += p.venta;
      assert(hay[k] >= 2);
    }
    return { dia, unidades, precios, encargo, alcanza };
  });
}

// Horas exactas. Si cambia un número de la obra, hay que revisar también los textos.
const rutas = {
  'A. Invita, pide la barra y cava': [{ invita: true, barra: true, tarea: 'zanja' }, ['día 3, 09:10', 'día 3, 11:23', 'día 3, 14:19'], 439],
  'B. Invita y pide la barra': [{ invita: true, barra: true }, ['día 3, 09:17', 'día 3, 11:41', 'día 3, 14:40'], 460],
  'C. No invita, trabaja en la zanja': [{ tarea: 'zanja' }, ['día 3, 09:50', 'día 3, 13:32', 'día 4, 08:04'], 544],
  'D. No participa': [{}, ['día 3, 10:01', 'día 3, 13:54', 'día 4, 08:28'], 568],
  'E. Solo invita': [{ invita: true }, ['día 3, 09:23', 'día 3, 12:38', 'día 4, 07:01'], 481],
  'F. Solo pide la barra': [{ barra: true }, ['día 3, 09:53', 'día 3, 13:38', 'día 4, 08:13'], 553],
  'G. Invita y trabaja en piedra, sin barra': [{ invita: true, tarea: 'piedra' }, ['día 3, 09:16', 'día 3, 11:40', 'día 3, 14:39'], 459],
};
console.table(Object.fromEntries(Object.entries(rutas).map(([nombre, [r, horas, minutos]]) => {
  const o = obra(r);
  assert.deepEqual(o.abiertos.map(hora), horas, nombre);
  assert.equal(o.minutos, minutos, nombre);
  assert.deepEqual(o.hecho, { piedra: 198, carga: 198, zanja: 198 });
  // El último minuto de trabajo no cuenta como primero de revisión.
  assert.equal(o.abiertos[0].minuto - o.terminados[0].minuto, REVISION, nombre);
  return [nombre, { ...Object.fromEntries(horas.map((h, i) => ['tramo ' + (i + 1), h])), minutos }];
})));

// Ninguna tarea del jugador puede retrasar la obra, sin importar en qué minuto se vaya.
const aporte = {}, cierre = {};
for (const tarea of ['piedra', 'zanja', 'cocina', 'carga']) {
  aporte[tarea] = {};
  for (const [nombre, r] of [['con conductores y barra', { invita: true, barra: true }], ['con conductores', { invita: true }], ['con barra', { barra: true }], ['sin convocar', {}]]) {
    const sin = obra(r).minutos, con = obra({ ...r, tarea });
    for (let seVa = 0; seVa <= sin; seVa++) assert(obra({ ...r, tarea, seVa }).minutos <= sin, `${tarea} ${nombre} ${seVa}`);
    aporte[tarea][nombre] = sin - con.minutos;
    if (nombre === 'con conductores') cierre[tarea] = hora(con.abiertos[2]);
  }
}
console.log('\nMinutos ficticios que ahorra el jugador según su tarea');
console.table(aporte);
console.log('Apertura si invita, no pide la barra y trabaja:', cierre);
const fila = (...n) => Object.fromEntries(['con conductores y barra', 'con conductores', 'con barra', 'sin convocar'].map((k, i) => [k, n[i]]));
assert.deepEqual(aporte, { piedra: fila(21, 22, 26, 25), zanja: fila(21, 5, 25, 24), cocina: fila(9, 12, 9, 9), carga: fila(19, 0, 25, 24) });
assert.deepEqual(cierre, { piedra: 'día 3, 14:39', zanja: 'día 3, 14:56', cocina: 'día 3, 14:49', carga: 'día 4, 07:01' });

// Quitar a cualquiera deja menos obra, menos comida o ninguna obra.
assert.equal(personas(base), 20);
assert.equal(personas(base) + personas(conductores) + 1, MAXIMO);
for (const invita of [false, true]) {
  const completa = obra({ invita, hasta: 200 });
  for (const k in invita ? conductores : base) {
    const falta = obra({ invita, quita: k, hasta: 200 });
    const menos = Object.keys(completa.puntos).filter(p => falta.puntos[p] < completa.puntos[p]);
    assert(menos.length, k);
    console.log(invita ? 'Con conductores, sin una persona en' : 'Sin una persona en', k + ':', 'a los 200 minutos baja', menos.join(', '));
  }
}
// Sin ingeniera se termina el trabajo del primer tramo, pero no se abre ninguno, ni con toda la ayuda.
for (const r of [{}, { invita: true, barra: true, tarea: 'zanja' }]) {
  const o = obra({ ...r, quita: 'ingeniera' });
  assert.deepEqual([o.abiertos.length, o.terminados.length, o.hecho], [0, 1, { piedra: 66, carga: 66, zanja: 66 }]);
}
// Sin vigía no empieza nada.
assert.deepEqual(obra({ quita: 'vigia' }).puntos, { piedra: 0, carga: 0, zanja: 0, cocina: 0 });

// Por día: unidades y precios de papa, queso y plátano, encargo y si hay unidades para completarlo.
const comunes = [
  [1, [14, 12, 16], [2000, 12000, 1200], 21600, true],
  [2, [10, 9, 11], [2300, 13800, 1400], 24900, true],
  [3, [6, 6, 6], [2600, 15600, 1600], 28200, true],
];
const normal = (dia, queso) => [dia, [14, queso, 16], [2000, 12000, 1200], 21600, true];
const esperadas = {
  3: [...comunes, normal(4, 13), normal(5, 13), normal(6, 13), normal(7, 13)],
  4: [...comunes, [4, [2, 3, 2], [2800, 15600, 1700], 29100, false], normal(5, 12), normal(6, 12), normal(7, 12)],
};
for (const abre of [3, 4]) {
  const filas = tienda(abre);
  console.log('\nTienda si el camino abre el día', abre);
  console.table(filas.map(f => ({ dia: f.dia, ...Object.fromEntries(Object.keys(productos).map(k => [k, `${f.unidades[k]} u. / $${f.precios[k]}`])), encargo: f.encargo, 'se puede completar': f.alcanza })));
  assert.deepEqual(filas.map(f => [f.dia, Object.values(f.unidades), Object.values(f.precios), f.encargo, f.alcanza]), esperadas[abre]);
}

// Transacciones. Usa `pay` del juego; `cambiar` imita la copia y la escritura de ctx.inventory.change.
const FONDO = 22000, falta = tienda(4)[1].encargo - FONDO, sobra = FONDO - tienda(4)[4].encargo;
assert.deepEqual([falta, sobra], [2900, 400]);
export const cambiar = (s, aplicar, guarda = true) => {
  const copia = { ...s, ledger: s.ledger.slice() };
  return aplicar(copia) && guarda ? copia : s;
};
// Los recibos son la única fuente para saber qué se pagó.
export const compra = ({ ledger }) => ledger.includes('minga:reintegro') || ledger.includes('minga:vuelto') ? 'cerrada'
  : ledger.includes('minga:compra') ? 'adelantada' : 'pendiente';
// Solo se adelanta el día 2 y solo se cierra desde el día siguiente a la apertura.
export const adelantar = dia => s => dia === 2 && compra(s) === 'pendiente' && pay(s, 'minga:compra', -falta);
export const cerrar = (dia, abre) => s => dia > abre && (compra(s) === 'pendiente' ? pay(s, 'minga:vuelto', sobra)
  : compra(s) === 'adelantada' && pay(s, 'minga:reintegro', falta));
{
  const inicio = fresh(), saldo = inicio.cash, paga = adelantar(2), cierra = cerrar(5, 4);
  assert.equal(cambiar(inicio, paga, false), inicio);
  assert.deepEqual([inicio.cash, inicio.ledger], [saldo, []]);
  for (const dia of [1, 3, 4, 5]) assert.equal(cambiar(inicio, adelantar(dia)), inicio);
  const pagada = cambiar(inicio, paga);
  assert.deepEqual([pagada.cash, pagada.ledger], [saldo - 2900, ['minga:compra']]);
  assert.equal(cambiar(pagada, paga), pagada);
  assert.equal(cambiar(pagada, cierra, false), pagada);
  for (const s of [inicio, pagada]) assert.equal(cambiar(s, cerrar(4, 4)), s);
  const devuelta = cambiar(JSON.parse(JSON.stringify(pagada)), cierra);
  assert.deepEqual([devuelta.cash, devuelta.ledger], [saldo, ['minga:compra', 'minga:reintegro']]);
  const esperada = cambiar(inicio, cierra);
  assert.deepEqual([esperada.cash, esperada.ledger], [saldo + 400, ['minga:vuelto']]);
  for (const s of [devuelta, esperada]) for (const f of [paga, cierra]) assert.equal(cambiar(s, f), s);
  const pobre = { ...inicio, cash: 2899 };
  assert.equal(cambiar(pobre, paga), pobre);
}

// Promesa: '' > hecha > cumplida, o hecha > falto > reclamada > reparada. Cada paso se guarda antes de mostrar el texto.
const REPARAR = 60;
assert.equal(hora(obra({ invita: true, tarea: 'cocina', seVa: 192 }).abiertos[2]), 'día 3, 14:49');
export const nuevaMemoria = () => ({ promesa: '', fue: false, tarea: '', invita: false, reparo: 0 });
export const llegar = (e, dia) => ({ ...e, fue: true, promesa: e.promesa === 'hecha' && dia === 3 ? 'cumplida' : e.promesa });
export const cerrarDia3 = e => e.promesa === 'hecha' ? { ...e, promesa: 'falto' } : e;
export function saludo(e, guarda = true) {
  if (e.promesa === 'falto') return guarda ? [{ ...e, promesa: 'reclamada' }, 'R6'] : [e, ''];
  const texto = { zanja: 'R1', piedra: 'R2', carga: 'R2', cocina: 'R3' }[e.tarea] ?? (e.invita ? 'R4' : e.promesa === 'reclamada' ? '' : e.fue ? 'R9' : 'R5');
  return [e, texto];
}
export function reparar(e, minutos, tarea = 'zanja', guarda = true) {
  if (e.promesa !== 'reclamada' || !guarda) return [e, ''];
  assert(Number.isSafeInteger(minutos) && minutos > 0);
  assert(['piedra', 'carga', 'zanja', 'cocina'].includes(tarea));
  const reparo = Math.min(REPARAR, e.reparo + minutos), lista = reparo === REPARAR;
  const tiempos = { ...e.tiempos };
  tiempos[tarea] = (tiempos[tarea] ?? 0) + (reparo - e.reparo);
  const principal = Object.keys(tiempos).reduce((a, b) => tiempos[b] > tiempos[a] ? b : a);
  return [{ ...e, reparo, tiempos, ...lista && { tarea: principal, promesa: 'reparada' } }, lista ? 'R7' : ''];
}
{
  const prometio = { ...nuevaMemoria(), promesa: 'hecha' };
  assert.equal(cerrarDia3(llegar(prometio, 3)).promesa, 'cumplida');
  const falto = cerrarDia3(prometio);
  assert.deepEqual(saludo(falto, false), [falto, '']);
  const [avisado, r6] = saludo(falto);
  assert.equal(r6, 'R6');
  assert.equal(saludo(avisado)[1], '');
  assert.deepEqual(reparar(falto, 60), [falto, '']);
  const [mitad, nada] = reparar(avisado, 59);
  assert.deepEqual([mitad.promesa, mitad.reparo, nada], ['reclamada', 59, '']);
  assert.deepEqual(reparar(mitad, 1, 'zanja', false), [mitad, '']);
  const [reparada, r7] = reparar(JSON.parse(JSON.stringify(mitad)), 1);
  assert.deepEqual([reparada.promesa, r7], ['reparada', 'R7']);
  assert.deepEqual(reparar(reparada, 60), [reparada, '']);
  assert.equal(saludo(reparada)[1], 'R1');
  const [mixta] = reparar(JSON.parse(JSON.stringify(mitad)), 1, 'cocina');
  assert.equal(saludo(mixta)[1], 'R1');
  const [cocino] = reparar(avisado, 30, 'cocina');
  assert.equal(saludo(reparar(cocino, 30, 'zanja')[0])[1], 'R3');
  // R6 va antes que el recuerdo de haber invitado. Sin promesa no hay reproche.
  const invito = cerrarDia3({ ...prometio, invita: true });
  assert.equal(saludo(invito)[1], 'R6');
  assert.equal(saludo(saludo(invito)[0])[1], 'R4');
  assert.equal(saludo(cerrarDia3(nuevaMemoria()))[1], 'R5');
  assert.equal(saludo(llegar(nuevaMemoria(), 3))[1], 'R9');
}
console.log('\nTodo conforme: horas, precios, límite de personas, transacciones y promesa.');
