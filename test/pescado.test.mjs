import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cadena,
  valid,
  rough,
  cerca,
  recibo,
  NPC,
  ROLES,
  PLATO,
  FLETE,
  PIEZAS,
  LANZAMIENTOS,
  DESCANSO,
  T_CAMINO,
  VEL_REPARTIDOR,
  CERCA,
  PUNTO,
  PUERTA,
  viaje,
} from '../src/pescado/model.js';
import { menu } from '../src/interiors/mesa.js';
import { restaurant } from '../src/interiors/rules.js';
import { fresh } from '../src/game/state.js';
import { bay, cast, chart, closed } from '../src/water/model.js';

const bueno = { storm: false, wind: 4, rain: 0 };
const tormenta = { storm: true, wind: 13, rain: 1 };
const llovizna = { storm: false, wind: 6, rain: 0.7 };
const brisa = { storm: false, wind: 10.5, rain: 0.1 };
// Avanza segundos enteros con el mismo clima.
const correr = (c, segundos, weather = bueno, dt = 1) => {
  for (let t = 0; t < segundos - 1e-9; t += dt) c.step(Math.min(dt, segundos - t), weather);
};
// Avanza segundo a segundo hasta que se cumpla la condición.
const hasta = (c, lista, weather = bueno, max = 3000) => {
  for (let i = 0; i < max && !lista(c); i++) c.step(1, weather);
  assert.ok(lista(c), `no llegó en ${max} s: ${c.fase}`);
};
// Bolsas reales del juego (fresh) para cada persona; el change aplica sobre ellas.
const conBolsas = (opts, ...personas) => {
  const bolsas = Object.fromEntries([NPC.pescador, NPC.repartidor, ...personas].map((p) => [p, fresh()]));
  return { bolsas, c: cadena({ ...opts, change: (quien, aplicar) => aplicar(bolsas[quien]) }) };
};
const texto = (c) => c.pack().registro.join('\n');
const ultima = (c) => c.pack().registro.at(-1).split(' · ')[1];

test('La cadena completa se ve sin intervenir: sale, captura, vuelve, recoge y entra en la carta', () => {
  const c = cadena({ rng: () => 0 });
  hasta(c, (x) => x.stock > 0);
  const s = c.pack();
  assert.equal(s.salidas, 1);
  assert.equal(s.llegaron, PIEZAS);
  assert.equal(s.stock, PIEZAS);
  assert.equal(s.vendidos, 0);
  assert.deepEqual(s.recibidos, ['lote:1']);
  assert.deepEqual(s.pagos, [recibo('lote:1', 'pescador'), recibo('lote:1', 'repartidor')]);
  assert.deepEqual(c.carta().map((d) => d.disponible), [true, true]);
  assert.equal(c.carta()[PLATO].existencias, PIEZAS);
  assert.equal(c.carta()[0].existencias, null);
  const log = texto(c);
  for (const frase of [
    'Don Joel sale a pescar a La Piscinita',
    'Captura: Ronco · $8500',
    'Don Joel vuelve con 3 piezas',
    'el repartidor recoge 3 piezas',
    'La Olla Azul recibe 3 piezas · Pescado con yuca en la carta',
  ])
    assert.ok(log.includes(frase), frase);
  assert.equal(s.lote, null);
  assert.equal(s.fase, 'tierra');
  assert.equal(c.bolsa(NPC.pescador).cash, PIEZAS * 8500);
  assert.equal(c.bolsa(NPC.repartidor).cash, FLETE);
  assert.equal(c.bolsa(NPC.pescador).ledger.length, 1);
  assert.ok(s.t < DESCANSO + 60 + T_CAMINO + 5);
  // El ciclo vuelve a empezar solo y cada lote cobra una sola vez.
  hasta(c, (x) => x.pack().salidas === 2 && x.stock > PIEZAS);
  assert.equal(c.pack().stock, 2 * PIEZAS);
  assert.equal(c.bolsa(NPC.pescador).cash, 2 * PIEZAS * 8500);
  assert.equal(c.bolsa(NPC.repartidor).cash, 2 * FLETE);
  assert.deepEqual(c.pack().recibidos, ['lote:1', 'lote:2']);
  assert.ok(valid(c.pack()));
});

test('Con mal tiempo no sale, el plato se agota y después se recupera', () => {
  for (const malo of [tormenta, llovizna, brisa]) {
    const c = cadena({ rng: () => 0 });
    hasta(c, (x) => x.stock > 0, bueno);
    const salidas = c.pack().salidas;
    assert.equal(c.vender(PIEZAS + 2), PIEZAS);
    assert.equal(c.vender(1), 0);
    assert.equal(c.vender(-1), 0);
    assert.equal(c.vender(1.5), 0);
    assert.deepEqual(c.carta().map((d) => d.disponible), [true, false]);
    assert.equal(ultima(c), 'Agotado: Pescado con yuca');
    // Sin mejorar el tiempo no hay salida, por muchas esperas que pasen.
    correr(c, DESCANSO * 8, malo);
    assert.equal(c.pack().salidas, salidas);
    assert.equal(c.fase, 'tierra');
    assert.equal(c.clima, 'malo');
    assert.equal(c.stock, 0);
    assert.ok(texto(c).includes('Mal tiempo: Don Joel no sale'));
    assert.ok(texto(c).includes('El tiempo empeora'));
    assert.ok(!texto(c).includes('El tiempo mejora'));
    // Al mejorar, la siguiente salida repone la carta; mientras tanto no se vende de más.
    assert.equal(c.vender(1), 0);
    hasta(c, (x) => x.stock > 0, bueno);
    assert.equal(c.clima, 'bueno');
    assert.ok(texto(c).includes('El tiempo mejora'));
    assert.deepEqual(c.carta().map((d) => d.disponible), [true, true]);
    assert.equal(c.pack().stock, PIEZAS);
    assert.equal(c.pack().vendidos, PIEZAS);
    assert.equal(c.pack().llegaron, 2 * PIEZAS);
    assert.equal(c.pack().salidas, salidas + 1);
    assert.equal(c.bolsa(NPC.pescador).cash, 2 * PIEZAS * 8500);
    assert.equal(c.bolsa(NPC.repartidor).cash, 2 * FLETE);
  }
});

test('Nunca se vende más de lo que llegó, con clima y capturas al azar', () => {
  let semilla = 7;
  const rng = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const c = cadena({ rng, clock: { hours: 9 } });
  let ventas = 0;
  for (let i = 0; i < 9000; i++) {
    c.step(1, { storm: rng() < 0.35, wind: 4 + rng() * 10, rain: rng() });
    if (rng() < 0.05) {
      const n = Math.floor(rng() * (PIEZAS + 2));
      const k = c.vender(n);
      assert.ok(k <= n && k >= 0);
      ventas += k;
    }
    const s = c.pack();
    assert.ok(Number.isSafeInteger(s.stock) && s.stock >= 0);
    assert.equal(s.stock + s.vendidos, s.llegaron);
    assert.ok(s.llegaron <= PIEZAS * s.recibidos.length);
    assert.ok(s.recibidos.length <= s.salidas);
    assert.equal(c.carta()[PLATO].disponible, s.stock > 0);
    assert.ok(valid(s));
    assert.ok(Object.values(s).every((v) => typeof v !== 'number' || Number.isFinite(v)));
  }
  const s = c.pack();
  assert.ok(s.salidas >= 2 && s.recibidos.length >= 1 && ventas > 0, JSON.stringify({ salidas: s.salidas, ventas, recibidos: s.recibidos.length }));
  assert.equal(s.vendidos, ventas);
  assert.equal(new Set(s.pagos).size, s.pagos.length);
  assert.ok(s.recibidos.length <= s.llegaron && s.llegaron <= s.recibidos.length * PIEZAS);
  assert.ok(cadena({ rng }).apply(s));
});

test('El jugador reemplaza al pescador y al repartidor, hace cada paso y cobra cada uno', () => {
  const { bolsas, c } = conBolsas({ rng: () => 0 }, 'ana', 'ben');
  assert.ok(c.take('pescador', 'ana'));
  assert.ok(c.take('repartidor', 'ben'));
  assert.ok(!c.take('pescador', 'ana'));
  assert.ok(!c.take('cocinero', 'ana'));
  assert.ok(!c.take('pescador', 'npc:don-joel'));
  assert.ok(!c.take('pescador', ''));
  // Con jugadores en los puestos la cadena espera: nadie sale ni recoge solo.
  correr(c, DESCANSO * 3);
  assert.equal(c.pack().salidas, 0);
  assert.equal(c.fase, 'tierra');
  // Paso 1: el jugador sale y pesca con las reglas del módulo del mar.
  assert.ok(c.salir());
  assert.ok(!c.salir());
  hasta(c, (x) => x.fase === 'muelle');
  assert.equal(c.pack().lote.piezas.length, PIEZAS);
  assert.equal(c.pack().lote.pescador, 'ana');
  correr(c, 10);
  assert.equal(c.fase, 'muelle');
  assert.equal(bolsas.ana.cash, 85000);
  // Paso 2: el repartidor recoge en La Piscinita, solo cerca y una sola vez.
  assert.ok(!c.recoger({ x: PUNTO.x + 20, z: PUNTO.z }));
  assert.equal(c.fase, 'muelle');
  assert.ok(c.recoger(PUNTO));
  assert.ok(!c.recoger(PUNTO));
  assert.equal(c.fase, 'camino');
  assert.equal(c.pack().lote.portador, 'ben');
  // Paso 3: entrega en la puerta de La Olla Azul, no desde La Piscinita.
  assert.ok(!c.entregar(PUNTO));
  assert.equal(c.stock, 0);
  correr(c, T_CAMINO / 3);
  assert.ok(c.entregar(PUERTA));
  assert.ok(!c.entregar(PUERTA));
  assert.equal(c.stock, PIEZAS);
  assert.equal(c.fase, 'tierra');
  assert.equal(bolsas.ana.cash, 85000 + PIEZAS * 8500);
  assert.deepEqual(bolsas.ana.ledger, [recibo('lote:1', 'pescador')]);
  assert.equal(bolsas.ben.cash, 85000 + FLETE);
  assert.deepEqual(bolsas.ben.ledger, [recibo('lote:1', 'repartidor')]);
  assert.equal(bolsas[NPC.pescador].cash, 85000);
  assert.equal(bolsas[NPC.repartidor].cash, 85000);
  assert.deepEqual(c.carta().map((d) => d.disponible), [true, true]);
  assert.equal(c.vender(2), 2);
  // Al dejar los puestos, los ficticios siguen solos y cobran ellos.
  assert.ok(!c.leave('pescador', 'ben'));
  assert.ok(c.leave('pescador', 'ana'));
  assert.ok(c.leave('repartidor', 'ben'));
  assert.ok(!c.leave('repartidor'));
  hasta(c, (x) => x.pack().salidas === 2 && x.stock > PIEZAS - 2);
  assert.equal(bolsas.ana.cash, 85000 + PIEZAS * 8500);
  assert.equal(bolsas.ben.cash, 85000 + FLETE);
  assert.equal(bolsas[NPC.pescador].cash, 85000 + PIEZAS * 8500);
  assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
  assert.ok(texto(c).includes('ana toma el puesto de pescador'));
  assert.ok(texto(c).includes('ben deja el puesto de repartidor'));
});

test('Quien toma el puesto en el camino cobra el flete; quien lo deja lo pasa al repartidor ficticio', () => {
  const { bolsas, c } = conBolsas({ rng: () => 0 }, 'ana', 'ben');
  hasta(c, (x) => x.fase === 'camino');
  assert.equal(c.pack().lote.portador, NPC.repartidor);
  assert.ok(c.take('repartidor', 'ben'));
  assert.equal(c.pack().lote.portador, 'ben');
  correr(c, T_CAMINO + 5);
  assert.equal(c.fase, 'puerta', 'con jugador en el puesto nadie entrega solo, aunque el tiempo de viaje se cumpla');
  assert.equal(c.stock, 0);
  assert.ok(!c.entregar(PUNTO));
  assert.ok(c.leave('repartidor', 'ben'));
  assert.equal(c.pack().lote.portador, NPC.repartidor);
  assert.ok(c.step(1, bueno));
  hasta(c, (x) => x.stock > 0);
  assert.equal(bolsas.ben.cash, 85000);
  assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
});

test('Solo protegidos o línea sin picada: vuelve sin pescado y nadie cobra', () => {
  for (const [mes, azar, nombre] of [[1, 0.5, 'Pez loro'], [7, 0.67, 'Tortuga'], [12, 0.84, 'Tiburón nodriza']]) {
    const c = cadena({ rng: () => azar, month: mes });
    hasta(c, (x) => x.pack().salidas === 1 && x.fase === 'tierra');
    assert.equal(c.pack().lote, null);
    assert.equal(c.pack().lanzamientos, LANZAMIENTOS);
    assert.equal(c.stock, 0);
    assert.equal(c.pack().recibidos.length, 0);
    assert.equal(c.bolsa(NPC.pescador)?.cash ?? 0, 0);
    assert.equal(c.bolsa(NPC.repartidor)?.cash ?? 0, 0);
    const log = texto(c);
    assert.ok(log.includes(`Liberado: ${nombre}`), nombre);
    assert.ok(log.includes('Don Joel vuelve sin pescado'));
    assert.ok(!log.includes('Captura'));
    assert.ok(!log.includes('recoge'));
    assert.ok(closed('parrot', mes) && closed('turtle', mes) && closed('shark', mes));
    assert.ok(c.step(1, bueno));
  }
  // Línea sin picada: el jugador ocupa el puesto y nunca tira, así que todo se escapa.
  const { bolsas, c } = conBolsas({ rng: () => 0, pull: () => false }, 'ana');
  assert.ok(c.take('pescador', 'ana'));
  assert.ok(c.salir());
  hasta(c, (x) => x.pack().salidas === 1 && x.fase === 'tierra');
  assert.equal(c.pack().lanzamientos, LANZAMIENTOS);
  assert.equal(texto(c).split('Se escapó: Ronco').length, LANZAMIENTOS + 1);
  assert.equal(c.stock, 0);
  assert.equal(bolsas.ana.cash, 85000);
  assert.equal(bolsas[NPC.pescador].cash, 85000);
});

test('La entrada del jugador solo manda mientras ocupa el puesto de pescador', () => {
  let consultas = 0;
  const pull = () => (consultas++, false);
  // Sin jugador en el puesto no se consulta: el ficticio pesca con su propia regla.
  const solo = cadena({ rng: () => 0, pull });
  hasta(solo, (x) => x.fase === 'muelle');
  assert.equal(consultas, 0);
  assert.ok(solo.pack().lote.piezas.length > 0);
  // Con el jugador en el puesto, su entrada decide: sin tirar, todo se escapa.
  const c = cadena({ rng: () => 0, pull });
  assert.ok(c.take('pescador', 'ana'));
  assert.ok(c.salir());
  hasta(c, (x) => texto(x).includes('Se escapó'));
  const hechas = consultas;
  assert.ok(hechas > 0, 'mientras ocupa el puesto se consulta su entrada');
  assert.equal(c.pack().lote.piezas.length, 0);
  assert.ok(!texto(c).includes('Captura'));
  // Al dejar el puesto, el ficticio sigue el mismo lote con su regla y ya no consulta la entrada.
  assert.ok(c.leave('pescador', 'ana'));
  hasta(c, (x) => x.fase === 'muelle');
  assert.equal(consultas, hechas, 'tras dejar el puesto ya no se consulta la entrada del jugador');
  assert.ok(c.pack().lote.piezas.length > 0, 'el ficticio pesca con su propia regla');
  assert.ok(texto(c).includes('Captura'));
  assert.ok(valid(c.pack()));
  hasta(c, (x) => x.stock > 0);
  const s = c.pack();
  assert.equal(s.stock, s.llegaron);
  // El lote es de quien salió: cobra el jugador aunque ya dejara el puesto.
  assert.equal(c.bolsa('ana').cash, s.llegaron * 8500);
  assert.equal(c.bolsa(NPC.pescador), undefined);
});

test('Entrega idempotente y relevo de anfitrión por instantánea, también con un pez en la línea', () => {
  for (const punto of ['mar', 'muelle']) {
    const bolsas = Object.fromEntries([NPC.pescador, NPC.repartidor].map((p) => [p, fresh()]));
    const change = (quien, aplicar) => aplicar(bolsas[quien]);
    const anfitrion = cadena({ rng: () => 0, change });
    hasta(anfitrion, (x) => (punto === 'mar' ? !!x.pack().pez : x.fase === 'muelle'));
    const snap = anfitrion.pack();
    assert.ok(valid(snap));
    if (punto === 'mar') {
      assert.ok(snap.pez && snap.pez.phase === 'wait');
      assert.equal(snap.lanzamientos, 1);
    } else assert.equal(snap.lote.piezas.length, PIEZAS);
    // El sucesor parte de la última muestra y termina la cadena.
    const sucesor = cadena({ rng: () => 0, change });
    assert.ok(sucesor.apply(snap));
    assert.equal(sucesor.pack().t, snap.t);
    hasta(sucesor, (x) => x.stock > 0);
    assert.equal(sucesor.stock, PIEZAS);
    assert.equal(bolsas[NPC.pescador].cash, 85000 + PIEZAS * 8500);
    assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
    assert.deepEqual(bolsas[NPC.pescador].ledger, [recibo('lote:1', 'pescador')]);
    assert.deepEqual(bolsas[NPC.repartidor].ledger, [recibo('lote:1', 'repartidor')]);
    // Una instantánea atrasada no retrocede al sucesor; repetir la actual no cambia nada.
    assert.ok(!sucesor.apply(snap));
    assert.equal(sucesor.stock, PIEZAS);
    const otro = cadena({ change });
    assert.ok(otro.apply(sucesor.pack()));
    const una = otro.pack();
    assert.ok(otro.apply(sucesor.pack()));
    assert.deepEqual(otro.pack(), una);
    assert.ok(!otro.apply(snap));
    // Un anfitrión nuevo acepta la muestra atrasada, pero los libros impiden el doble cobro
    // y el doble stock: el lote espera en la puerta una muestra más reciente.
    const tardio = cadena({ change });
    assert.ok(tardio.apply(snap));
    correr(tardio, 2000);
    assert.equal(tardio.stock, 0);
    assert.equal(tardio.fase, 'puerta');
    assert.equal(tardio.pack().lote.id, 'lote:1');
    assert.deepEqual(tardio.pack().pagos, []);
    assert.equal(bolsas[NPC.pescador].cash, 85000 + PIEZAS * 8500);
    assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
    assert.equal(bolsas[NPC.pescador].ledger.length, 1);
    // Una muestra más reciente de la misma línea (más hora y más revisión) saca el lote de la puerta.
    const masNueva = { ...sucesor.pack(), t: tardio.pack().t + 1, rev: tardio.pack().rev + 1 };
    assert.ok(valid(masNueva));
    assert.ok(tardio.apply(masNueva));
    assert.equal(tardio.stock, PIEZAS);
    assert.equal(tardio.fase, 'tierra');
    // La entrega repetida después de recibir no hace nada.
    assert.ok(!tardio.entregar(PUERTA));
    assert.ok(!tardio.recoger(PUNTO));
    assert.equal(tardio.vender(PIEZAS), PIEZAS);
    assert.equal(tardio.vender(1), 0);
  }
});

test('Si falla un cobro, el lote espera en la puerta y el reintento cobra solo lo que faltaba', () => {
  const bolsas = { [NPC.pescador]: fresh(), [NPC.repartidor]: fresh() };
  let falla = true;
  const c = cadena({ rng: () => 0, change: (quien, aplicar) => (quien === NPC.repartidor && falla ? false : aplicar(bolsas[quien])) });
  hasta(c, (x) => x.fase === 'puerta');
  correr(c, 5);
  assert.equal(c.stock, 0);
  assert.equal(c.fase, 'puerta');
  assert.deepEqual(c.pack().pagos, [recibo('lote:1', 'pescador')]);
  assert.equal(bolsas[NPC.pescador].cash, 85000 + PIEZAS * 8500);
  assert.equal(bolsas[NPC.repartidor].cash, 85000);
  assert.ok(valid(c.pack()));
  falla = false;
  assert.ok(c.step(1, bueno));
  assert.equal(c.stock, PIEZAS);
  assert.deepEqual(c.pack().pagos, [recibo('lote:1', 'pescador'), recibo('lote:1', 'repartidor')]);
  assert.equal(bolsas[NPC.pescador].cash, 85000 + PIEZAS * 8500);
  assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
  assert.equal(bolsas[NPC.pescador].ledger.length, 1);
  assert.equal(bolsas[NPC.repartidor].ledger.length, 1);
});

test('Una muestra con existencias pero sin lote recibido se rechaza', () => {
  const c = cadena({ rng: () => 0 });
  assert.equal(c.pack().rev, 0);
  assert.ok(valid(c.pack()));
  hasta(c, (x) => x.stock > 0);
  const servido = c.pack();
  assert.equal(servido.llegaron, PIEZAS);
  // Un lote recibido trae entre una y PIEZAS piezas: uno de una pieza es admisible.
  assert.ok(valid({ ...servido, llegaron: 1, stock: 1, vendidos: 0 }));
  const malas = [
    { ...servido, recibidos: [], pagos: [] },
    { ...servido, recibidos: [], pagos: [], stock: PIEZAS, vendidos: 0 },
    { ...servido, llegaron: PIEZAS + 1, stock: PIEZAS + 1 },
    { ...servido, llegaron: PIEZAS + 1, stock: PIEZAS, vendidos: 1 },
    { ...servido, llegaron: 2 * PIEZAS, stock: 2 * PIEZAS },
  ];
  for (const mala of malas) {
    const resumen = JSON.stringify(mala).slice(0, 160);
    assert.equal(valid(mala), false, resumen);
    assert.ok(!c.apply(mala), resumen);
    assert.deepEqual(c.pack(), servido, resumen);
  }
});

test('Toda mutación sube la revisión: una muestra de antes de una venta, a la misma hora, no la retrocede', () => {
  const c = cadena({ rng: () => 0 });
  const r0 = c.pack().rev;
  assert.ok(c.step(1, bueno));
  assert.equal(c.pack().rev, r0 + 1);
  for (const dt of [0, -1, NaN, Infinity]) assert.equal(c.step(dt, bueno), false);
  assert.equal(c.pack().rev, r0 + 1, 'un paso inválido no muta');
  assert.equal(c.vender(1), 0);
  assert.equal(c.pack().rev, r0 + 1, 'vender sin existencias no muta');
  assert.ok(c.salir());
  assert.equal(c.pack().rev, r0 + 2);
  assert.equal(c.salir(), false);
  assert.equal(c.pack().rev, r0 + 2);
  assert.ok(c.step(1, bueno));
  assert.equal(c.pack().lanzamientos, 1);
  assert.equal(c.pack().rev, r0 + 3);
  assert.ok(c.take('pescador', 'ana'));
  assert.equal(c.pack().rev, r0 + 4);
  assert.equal(c.take('pescador', 'ana'), false);
  assert.equal(c.pack().rev, r0 + 4);
  assert.ok(c.leave('pescador', 'ana'));
  assert.equal(c.pack().rev, r0 + 5);
  assert.equal(c.leave('repartidor'), false);
  assert.equal(c.pack().rev, r0 + 5);
  // En el muelle el paso y la recogida del repartidor ficticio son dos mutaciones.
  hasta(c, (x) => x.fase === 'muelle');
  const r1 = c.pack().rev;
  assert.ok(c.step(1, bueno));
  assert.equal(c.fase, 'camino');
  assert.equal(c.pack().rev, r1 + 2);
  hasta(c, (x) => x.stock > 0);
  const antes = c.pack();
  assert.equal(c.vender(2), 2);
  const despues = c.pack();
  assert.equal(despues.rev, antes.rev + 1);
  assert.equal(despues.t, antes.t, 'vender no avanza el reloj');
  assert.equal(despues.stock, PIEZAS - 2);
  assert.ok(!c.apply(antes), 'la muestra de antes de la venta no retrocede la venta a la misma hora');
  assert.deepEqual(c.pack(), despues);
  assert.ok(c.apply(despues), 'repetir la muestra actual no cambia nada');
  assert.deepEqual(c.pack(), despues);
  assert.equal(c.vender(PIEZAS), PIEZAS - 2);
  assert.equal(c.vender(1), 0);
  const agotado = c.pack();
  // La revisión viaja con la muestra: quien la recibe no vuelve a vender lo ya vendido.
  const sucesor = cadena({ rng: () => 0 });
  assert.ok(sucesor.apply(antes));
  assert.equal(sucesor.vender(1), 1);
  assert.ok(!sucesor.apply(antes));
  assert.equal(sucesor.stock, PIEZAS - 1);
  const otro = cadena({ rng: () => 0 });
  assert.ok(otro.apply(despues));
  assert.equal(otro.stock, PIEZAS - 2);
  assert.equal(otro.vender(PIEZAS), PIEZAS - 2);
  // Sin revisión entera, o con menos revisión aunque tenga más hora, no se acepta.
  for (const mala of [{ ...despues, rev: undefined }, { ...despues, rev: -1 }, { ...despues, rev: 1.5 }, { ...despues, rev: '7' }]) {
    assert.ok(!valid(mala), JSON.stringify(mala.rev));
    assert.ok(!c.apply(mala));
  }
  assert.ok(!c.apply({ ...despues, rev: despues.rev - 1, t: despues.t + 100 }), 'más hora no compensa menos revisión');
  assert.ok(!c.apply({ ...despues, rev: despues.rev + 1, t: despues.t - 1 }), 'más revisión no compensa menos hora');
  assert.deepEqual(c.pack(), agotado);
});

test('Tras el relevo los lances siguen la caña del lote, no la opción del anfitrión que continúa', () => {
  for (const cana of [true, false]) {
    const precio = cana ? 8500 : 5500;
    const anfitrion = cadena({ rng: () => 0, cana });
    hasta(anfitrion, (x) => !!x.pack().pez);
    const snap = anfitrion.pack();
    assert.equal(snap.lote.cana, cana);
    const sucesor = cadena({ rng: () => 0, cana: !cana });
    assert.ok(sucesor.apply(snap));
    assert.equal(sucesor.fase, 'mar');
    hasta(sucesor, (x) => x.fase === 'muelle');
    const s = sucesor.pack();
    assert.equal(s.lote.cana, cana);
    assert.ok(s.lote.piezas.length > 0);
    assert.ok(s.lote.piezas.every((p) => p.amount === precio), `piezas a ${precio}`);
    assert.ok(valid(s), 'la muestra del sucesor es admisible');
    const n = s.lote.piezas.length;
    hasta(sucesor, (x) => x.stock > 0);
    assert.equal(sucesor.stock, n);
    assert.equal(sucesor.bolsa(NPC.pescador).cash, n * precio);
    assert.ok(valid(sucesor.pack()));
  }
});

test('Entregar antes de tiempo limpia el resto: la siguiente salida da una muestra admisible', () => {
  const { bolsas, c } = conBolsas({ rng: () => 0 }, 'ben');
  hasta(c, (x) => x.fase === 'camino');
  correr(c, T_CAMINO / 3);
  assert.ok(c.pack().resto > 0);
  assert.ok(c.take('repartidor', 'ben'));
  assert.ok(c.entregar(PUERTA));
  const s = c.pack();
  assert.equal(s.fase, 'tierra');
  assert.equal(s.resto, 0, 'la entrega anticipada deja el viaje en cero');
  assert.ok(valid(s));
  assert.equal(bolsas.ben.cash, 85000 + FLETE);
  assert.ok(c.leave('repartidor', 'ben'));
  hasta(c, (x) => x.fase === 'mar');
  const mar = c.pack();
  assert.equal(mar.resto, 0);
  assert.ok(valid(mar), 'la fase de mar después de una entrega anticipada es admisible');
  const sucesor = cadena({ rng: () => 0 });
  assert.ok(sucesor.apply(mar));
  assert.equal(sucesor.fase, 'mar');
  hasta(sucesor, (x) => x.stock > 0);
  assert.equal(sucesor.stock, PIEZAS);
  assert.ok(valid(sucesor.pack()));
  hasta(c, (x) => x.stock > PIEZAS);
  assert.equal(c.stock, 2 * PIEZAS);
  assert.ok(valid(c.pack()));
  assert.equal(bolsas[NPC.pescador].cash, 85000 + 2 * PIEZAS * 8500);
  assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
  assert.equal(bolsas.ben.cash, 85000 + FLETE);
});

test('Un cobro a medias sube la revisión: la muestra de antes no lo deshace y el reintento no cobra dos veces', () => {
  const bolsas = { [NPC.pescador]: fresh(), [NPC.repartidor]: fresh() };
  let falla = true;
  const c = cadena({ rng: () => 0, change: (quien, aplicar) => (quien === NPC.repartidor && falla ? false : aplicar(bolsas[quien])) });
  hasta(c, (x) => x.fase === 'puerta' && x.pack().pagos.length === 1);
  const cobrado = c.pack();
  // La muestra de un instante antes: misma puerta y misma hora, sin el cobro del pescador.
  const sinCobro = { ...cobrado, pagos: [], rev: cobrado.rev - 1 };
  assert.ok(valid(sinCobro));
  assert.ok(!c.apply(sinCobro), 'la muestra de antes del cobro no lo deshace');
  assert.deepEqual(c.pack(), cobrado);
  assert.equal(bolsas[NPC.pescador].cash, 85000 + PIEZAS * 8500);
  assert.equal(bolsas[NPC.pescador].ledger.length, 1);
  // Con el fallo resuelto, el reintento cobra solo el flete.
  falla = false;
  assert.ok(c.step(1, bueno));
  assert.equal(c.stock, PIEZAS);
  assert.deepEqual(c.pack().pagos, [recibo('lote:1', 'pescador'), recibo('lote:1', 'repartidor')]);
  assert.equal(bolsas[NPC.pescador].ledger.length, 1);
  assert.equal(bolsas[NPC.repartidor].ledger.length, 1);
  assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
  // Repetir la entrega o la muestra actual no cobra otra vez; la muestra atrasada no entra.
  assert.ok(!c.entregar(PUERTA));
  const fin = c.pack();
  assert.ok(c.apply(fin));
  assert.deepEqual(c.pack(), fin);
  assert.ok(!c.apply(cobrado));
  assert.equal(bolsas[NPC.pescador].cash, 85000 + PIEZAS * 8500);
  assert.equal(bolsas[NPC.repartidor].cash, 85000 + FLETE);
});

test('Instantáneas inválidas se rechazan sin tocar la cadena', () => {
  const c = cadena({ rng: () => 0 });
  hasta(c, (x) => x.fase === 'muelle');
  const enMano = c.pack();
  hasta(c, (x) => x.fase === 'camino');
  const camino = c.pack();
  assert.ok(valid(camino));
  hasta(c, (x) => x.stock > 0);
  const servido = c.pack();
  const lote = (cambio) => ({ ...enMano, lote: { ...enMano.lote, ...cambio } });
  const pieza = (kind, amount) => lote({ piezas: [{ id: 'lote:1:0', kind, amount }] });
  const pez = (id, cana, cambio = {}) => ({ ...enMano, pez: { ...cast(id, cana, PUNTO.depth, 9, PUNTO.x, 5, () => 0), ...cambio } });
  const malas = [
    null,
    undefined,
    [],
    'lote',
    { ...enMano, v: 2 },
    { ...enMano, fase: 'cocina' },
    { ...enMano, clima: 'regular' },
    { ...enMano, espera: DESCANSO + 1 },
    { ...enMano, resto: 1 },
    { ...enMano, faena: -1 },
    { ...enMano, stock: 1 },
    { ...enMano, t: NaN },
    { ...servido, stock: servido.stock - 1 },
    { ...servido, vendidos: servido.vendidos + 1 },
    { ...servido, llegaron: 1.5 },
    { ...servido, salidas: 0 },
    { ...enMano, salidas: 2 },
    { ...enMano, lanzamientos: LANZAMIENTOS + 1 },
    { ...enMano, roles: { ...enMano.roles, pescador: 'npc:pescador' } },
    { ...enMano, roles: { ...enMano.roles, repartidor: '' } },
    { ...enMano, roles: { pescador: null } },
    { ...enMano, roles: null },
    { ...enMano, recibidos: ['lote:1'] },
    { ...enMano, recibidos: ['lote:0'] },
    { ...servido, recibidos: ['lote:1', 'lote:1'] },
    { ...servido, recibidos: ['lote:2'] },
    { ...servido, pagos: ['pescado:lote:1:pescador'] },
    { ...servido, pagos: [...servido.pagos, 'pescado:lote:2:pescador'] },
    { ...enMano, pagos: [recibo('lote:1', 'pescador')] },
    { ...enMano, registro: ['x'.repeat(201)] },
    { ...enMano, registro: 'texto' },
    { ...enMano, lote: null },
    { ...enMano, lote: 'lote:1' },
    lote({ id: 'lote:2' }),
    lote({ recogido: true }),
    lote({ portador: NPC.repartidor }),
    lote({ cana: 'sí' }),
    lote({ pescador: 'npc:x' }),
    lote({ pescador: 'npc:repartidor' }),
    lote({ pescador: null }),
    { ...camino, lote: { ...camino.lote, portador: 'npc:pescador' } },
    { ...camino, lote: { ...camino.lote, portador: null } },
    { ...camino, resto: T_CAMINO + 1 },
    { ...camino, fase: 'puerta', resto: 0.5 },
    lote({ piezas: 'tres' }),
    pieza('parrot', 8500),
    pieza('turtle', 8500),
    pieza('grunt', 5500),
    pieza('snapper', 8501),
    pieza('lobster', 8500),
    pieza('conch', 8500),
    lote({ piezas: [{ id: 'lote:1:2', kind: 'grunt', amount: 8500 }, { id: 'lote:1:1', kind: 'grunt', amount: 8500 }] }),
    lote({ piezas: [{ id: 'lote:1:3', kind: 'grunt', amount: 8500 }] }),
    lote({ piezas: Array.from({ length: PIEZAS + 1 }, (_, k) => ({ id: `lote:1:${k}`, kind: 'grunt', amount: 8500 })) }),
    lote({ piezas: [0, 1].map((k) => ({ id: 'lote:1:0', kind: 'grunt', amount: 8500 })) }),
    lote({ cana: false }),
    { ...enMano, pez: 'pescado' },
    pez('lote:1:3', true),
    pez('lote:1:2', false),
    pez('lote:1:2', true, { phase: 'caught' }),
    pez('lote:1:2', true, { tension: 1.2 }),
    pez('lote:1:2', true, { amount: 5500 }),
    pez('lote:1:2', true, { kind: 'parrot' }),
    pez('lote:1:2', true, { held: 'sí' }),
    { ...enMano, lanzamientos: 2 },
    { ...enMano, fase: 'camino' },
    { ...enMano, fase: 'puerta', resto: 0 },
    { ...servido, fase: 'puerta' },
    { ...servido, fase: 'mar' },
    { ...servido, resto: 1 },
    { ...servido, rev: undefined },
    { ...servido, rev: -1 },
    { ...servido, rev: 1.5 },
    { ...servido, rev: '7' },
    { ...servido, recibidos: [], pagos: [] },
    { ...servido, llegaron: PIEZAS + 1, stock: PIEZAS + 1 },
  ];
  for (const mala of malas) {
    const resumen = JSON.stringify(mala)?.slice(0, 160);
    assert.equal(valid(mala), false, resumen);
    assert.ok(!c.apply(mala), resumen);
    assert.deepEqual(c.pack(), servido, resumen);
  }
  // Estado admisible: la fase de pesca con el pez en la línea; el relevo continúa desde ahí.
  const d = cadena({ rng: () => 0 });
  hasta(d, (x) => !!x.pack().pez && x.pack().pez.phase === 'fight');
  assert.ok(valid(d.pack()));
  const e = cadena({ rng: () => 0 });
  assert.ok(e.apply(d.pack()));
  assert.equal(e.fase, 'mar');
  assert.ok(e.pack().pez && e.pack().pez.phase === 'fight');
  assert.ok(!e.apply({ ...d.pack(), t: 0 }), 'una muestra atrasada no retrocede');
  hasta(e, (x) => x.stock > 0);
  assert.equal(e.pack().salidas, 1);
  // step ignora un paso inválido.
  for (const dt of [0, -1, NaN, Infinity]) assert.equal(e.step(dt, bueno), false);
});

test('Respeta las reglas de pesca del módulo del mar y los datos del juego', () => {
  assert.equal(menu[PLATO][0], 'Pescado con yuca');
  assert.deepEqual(PUERTA, { x: restaurant.puerta[0], z: restaurant.puerta[1] });
  assert.deepEqual(ROLES, ['pescador', 'repartidor']);
  // La Piscinita está fuera de la bahía prohibida y la profundidad del modelo es la de diepte.bin.
  const sea = chart(readFileSync('data/san-andres/diepte.bin'));
  assert.ok(!bay(PUNTO.x, PUNTO.z));
  assert.ok(Math.abs(sea.depth(PUNTO.x, PUNTO.z) - PUNTO.depth) < 0.5);
  assert.equal(T_CAMINO, viaje(PUNTO));
  assert.equal(T_CAMINO, Math.hypot(PUERTA.x - PUNTO.x, PUERTA.z - PUNTO.z) / VEL_REPARTIDOR);
  assert.ok(T_CAMINO > 600 && T_CAMINO < 900);
  assert.equal(viaje(PUNTO, null), 0);
  // Sin local no hay cadena; con otra puerta, el viaje se calcula desde ella.
  assert.throws(() => cadena({ puerta: null }), /La Olla Azul está cerrada/);
  const cerca1 = cadena({ rng: () => 0, puerta: { x: PUNTO.x + 120, z: PUNTO.z } });
  hasta(cerca1, (x) => x.fase === 'camino');
  assert.equal(cerca1.pack().resto, 10);
  hasta(cerca1, (x) => x.stock > 0);
  assert.ok(valid(cerca1.pack(), { camino: 10 }));
  assert.ok(cerca1.apply(cerca1.pack()));
  assert.ok(cerca(PUNTO, { x: PUNTO.x + 5, z: PUNTO.z }));
  assert.ok(!cerca(PUNTO, { x: PUNTO.x + CERCA, z: PUNTO.z }));
  assert.ok(!cerca(null, PUNTO) && !cerca(PUNTO, undefined));
  // Mal tiempo: tormenta, viento desde 10 m/s o lluvia desde 0,6.
  assert.equal(rough(bueno), false);
  assert.equal(rough(undefined), false);
  assert.equal(rough({}), false);
  assert.equal(rough({ storm: true }), true);
  assert.equal(rough({ wind: 9.9 }), false);
  assert.equal(rough({ wind: 10 }), true);
  assert.equal(rough({ rain: 0.59 }), false);
  assert.equal(rough({ rain: 0.6 }), true);
  assert.equal(rough({ wind: NaN, rain: 'x' }), false);
  // Especies del módulo: de noche pargo, de día jurel en La Piscinita (x < 0), con caña 8.500.
  for (const [hours, especie, nombre] of [[20, 'snapper', 'Pargo'], [9, 'jack', 'Jurel'], [5.5, 'snapper', 'Pargo']]) {
    const clock = { hours };
    const c = cadena({ rng: () => 0.2, clock });
    hasta(c, (x) => x.fase === 'muelle');
    assert.ok(c.pack().lote.piezas.every((p) => p.kind === especie && p.amount === 8500));
    assert.ok(texto(c).includes(`Captura: ${nombre} · $8500`));
    assert.equal(cast('x', true, PUNTO.depth, clock.hours, PUNTO.x, 5, () => 0.2).kind, especie);
  }
  // Línea de mano: 5.500 por pieza, como cast.
  const mano = cadena({ rng: () => 0, cana: false });
  hasta(mano, (x) => x.stock > 0);
  assert.equal(mano.pack().lote, null);
  assert.equal(mano.bolsa(NPC.pescador).cash, PIEZAS * 5500);
  assert.equal(cast('x', false, 2, 9, 0, 5, () => 0).amount, 5500);
  assert.equal(cast('x', true, 2, 9, 0, 5, () => 0).amount, 8500);
  // Sitio dentro de la bahía: prohibido pescar, aunque el tiempo acompañe.
  const muelle = cadena({ rng: () => 0, spot: { x: 2607.6, z: -4466.9, depth: 2, nombre: 'Muelle Toninos' } });
  assert.ok(bay(2607.6, -4466.9));
  correr(muelle, DESCANSO * 3);
  assert.equal(muelle.pack().salidas, 0);
  assert.equal(muelle.fase, 'tierra');
  assert.ok(texto(muelle).includes('Don Joel sale a') === false);
  assert.equal(ultima(muelle), 'Prohibido pescar en la bahía');
});
