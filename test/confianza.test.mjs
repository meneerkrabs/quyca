import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALCANCE,
  BASE,
  PESO,
  REPARACION,
  VECINOS,
  alcance,
  ayuda,
  caminos,
  cancelar,
  cumplir,
  confianza,
  create,
  dia,
  hora,
  llamar,
  load,
  ofrecer,
  prometer,
  save,
  vencer,
} from '../src/confianza/model.js';
import { COMUNIDADES } from '../src/confianza/vecinos.js';
import * as D from '../src/confianza/palabras.js';

// Día 1 a las seis de la tarde: los tres vecinos de La Loma están libres.
const LLAMADA = { comunidad: 'la-loma', cosa: 'techo', ahora: 18 };
const ids = (lista) => lista.map((p) => p.id);
const par = (lista) => lista.map((p) => [p.id, p.razon]);
// Promete y deja esperando a alguien: una promesa rota.
function romper(s, quien, cosa, ahora = 0) {
  const p = prometer(s, { quien, cosa, plazo: 1, ahora });
  assert.ok(cancelar(s, { id: p.id, ahora: ahora + 1 }).ok);
  return p.id;
}

test('create: confianza de partida, alcance de vecinos y sin hechos', () => {
  const s = create();
  assert.equal(s.version, 1);
  assert.deepEqual(s.hechos, []);
  assert.deepEqual(s.promesas, []);
  assert.equal(confianza(s, 'la-loma'), BASE);
  assert.equal(alcance(s, 'la-loma'), 'vecinos');
  assert.equal(COMUNIDADES.length, 3);
  for (const c of COMUNIDADES) assert.ok(c.personas.length > VECINOS, c.id);
  assert.equal(hora(30), 6);
  assert.equal(hora(42), 18);
  assert.equal(dia(42), 2);
  assert.equal(dia(18), 1);
});

test('al principio vienen tres vecinos, nadie más, y lo dicen con palabras', () => {
  const r = llamar(create(), LLAMADA);
  assert.equal(r.alcance, 'vecinos');
  assert.equal(r.confianza, BASE);
  assert.deepEqual(ids(r.vienen), ['marta', 'jorge', 'carmen']);
  assert.deepEqual(r.noVienen, []);
  for (const p of r.vienen) {
    assert.equal(p.palabras, 'Aquí estoy, dime.');
    assert.equal(p.nombre, COMUNIDADES[0].personas.find((q) => q.id === p.id).nombre);
  }
});

test('la gente dice que no: trabajo, cansancio y desacuerdo, cada uno con su razón', () => {
  const s = create();
  // Día 1 a las diez: Carmen está en el trabajo.
  const r = llamar(s, { ...LLAMADA, ahora: 10 });
  assert.deepEqual(ids(r.vienen), ['marta', 'jorge']);
  assert.deepEqual(r.noVienen, [
    { id: 'carmen', nombre: 'Carmen', razon: 'trabajo', palabras: 'Estoy en el trabajo hasta las 16.' },
  ]);
  // A las seis de la mañana, Jorge viene de un turno largo.
  const t = llamar(s, { ...LLAMADA, ahora: 6 });
  assert.deepEqual(ids(t.vienen), ['marta', 'carmen']);
  assert.deepEqual(t.noVienen, [
    { id: 'jorge', nombre: 'don Jorge', razon: 'cansancio', palabras: 'Hoy no puedo más, vengo de un día largo.' },
  ]);
  // Un turno de noche se anuncia con su hora: Shirley trabaja hasta las 7.
  assert.ok(ayuda(s, { quien: 'marta', cosa: 'mercado', ahora: 0 }).ok);
  assert.equal(alcance(s, 'la-loma'), 'cuadra');
  const n = llamar(s, { ...LLAMADA, ahora: 6 });
  assert.deepEqual(par(n.noVienen), [['jorge', 'cansancio'], ['shirley', 'trabajo']]);
  assert.equal(n.noVienen[1].palabras, 'Estoy en el trabajo hasta las 7.');
  // Yolanda no ayuda con la fiesta, pero sí con lo demás.
  const f = llamar(s, { ...LLAMADA, cosa: 'fiesta' });
  assert.deepEqual(par(f.noVienen), [['yolanda', 'desacuerdo']]);
  assert.equal(f.noVienen[0].palabras, 'Eso no me parece. Para otra cosa, sí.');
  assert.equal(llamar(s, LLAMADA).noVienen.length, 0);
});

test('una promesa cumplida cambia quién viene y la persona explica por qué', () => {
  const s = create();
  const p = prometer(s, { quien: 'marta', cosa: 'mercado', plazo: 24, ahora: 18 });
  assert.equal(p.ok, true);
  assert.equal(p.id, 'p1');
  assert.equal(p.palabras, 'Prometiste a doña Marta llevar el mercado para el día 2.');
  assert.equal(confianza(s, 'la-loma'), BASE); // pendiente aún no cuenta
  const c = cumplir(s, { id: p.id, ahora: 30 });
  assert.equal(c.ok, true);
  assert.equal(c.estado, 'cumplida');
  assert.equal(c.palabras, 'Cumpliste lo prometido: llevar el mercado.');
  assert.equal(confianza(s, 'la-loma'), BASE + PESO.cumplida);
  assert.equal(alcance(s, 'la-loma'), 'cuadra');
  const r = llamar(s, { ...LLAMADA, ahora: 30 }); // día 2 a las seis de la mañana
  assert.equal(r.alcance, 'cuadra');
  assert.deepEqual(ids(r.vienen), ['marta', 'carmen', 'yolanda', 'milton']);
  assert.equal(r.vienen[0].palabras, 'Cumpliste lo que me prometiste, así que aquí estoy.');
  assert.deepEqual(par(r.noVienen), [['jorge', 'cansancio'], ['shirley', 'trabajo']]);
});

test('una promesa rota cambia quién viene y la persona explica por qué', () => {
  const s = create();
  const p = prometer(s, { quien: 'marta', cosa: 'mercado', plazo: 24, ahora: 18 });
  const x = cancelar(s, { id: p.id, ahora: 20 });
  assert.equal(x.ok, true);
  assert.equal(x.palabras, 'Dejaste esperando a doña Marta: llevar el mercado.');
  assert.equal(confianza(s, 'la-loma'), BASE + PESO.rota);
  assert.equal(alcance(s, 'la-loma'), 'vecinos');
  const r = llamar(s, { ...LLAMADA, ahora: 42 }); // día 2 a las seis de la tarde
  assert.deepEqual(ids(r.vienen), ['jorge', 'carmen']);
  assert.deepEqual(r.noVienen, [
    {
      id: 'marta',
      nombre: 'doña Marta',
      razon: 'promesa',
      palabras: 'El día 1 me prometiste llevar el mercado y no viniste. Hoy no.',
    },
  ]);
  // La segunda promesa rota deja la confianza por debajo del umbral: ya nadie viene.
  romper(s, 'jorge', 'techo', 43);
  assert.equal(confianza(s, 'la-loma'), BASE + 2 * PESO.rota);
  const t = llamar(s, { ...LLAMADA, ahora: 66 }); // día 3 a las seis de la tarde
  assert.deepEqual(t.vienen, []);
  assert.deepEqual(par(t.noVienen), [['marta', 'promesa'], ['jorge', 'promesa'], ['carmen', 'confianza']]);
  assert.equal(t.noVienen[2].palabras, 'Me fallaste 2 veces. Todavía no.');
});

test('si el plazo pasa, la promesa se rompe; cumplirla tarde la repara y la persona vuelve', () => {
  const s = create();
  const p = prometer(s, { quien: 'marta', cosa: 'techo', plazo: 8, ahora: 0 });
  assert.deepEqual(vencer(s, 8), []);
  assert.deepEqual(vencer(s, 8.5), [
    { id: p.id, quien: 'marta', nombre: 'doña Marta', cosa: 'techo', palabras: 'Se pasó el plazo con doña Marta: arreglar el techo.' },
  ]);
  assert.equal(s.promesas[0].estado, 'rota');
  assert.equal(s.promesas[0].resuelto, 8);
  assert.deepEqual(vencer(s, 9), []); // no se repite
  assert.equal(confianza(s, 'la-loma'), BASE + PESO.rota);
  const r = llamar(s, LLAMADA);
  assert.deepEqual(par(r.noVienen), [['marta', 'promesa']]);
  assert.equal(r.noVienen[0].palabras, 'El día 1 me prometiste arreglar el techo y no viniste. Hoy no.');
  // Cumplir después del plazo, aun sin haber pasado por vencer, cuenta como reparación.
  const q = prometer(s, { quien: 'jorge', cosa: 'recado', plazo: 8, ahora: 0 });
  const tarde = cumplir(s, { id: q.id, ahora: 12 });
  assert.equal(tarde.estado, 'reparada');
  assert.equal(tarde.palabras, 'Llegaste tarde, pero llegaste: hacer un recado.');
  const c = cumplir(s, { id: p.id, ahora: 9 });
  assert.equal(c.ok, true);
  assert.equal(c.estado, 'reparada');
  assert.equal(c.palabras, 'Llegaste tarde, pero llegaste: arreglar el techo.');
  // Cumplir tarde deja un saldo negativo: dos reparaciones dejan la cuadra por debajo de lo de partida.
  assert.equal(confianza(s, 'la-loma'), BASE + 2 * (PESO.rota + REPARACION));
  assert.ok(confianza(s, 'la-loma') < BASE);
  assert.equal(alcance(s, 'la-loma'), 'vecinos');
  const t = llamar(s, { ...LLAMADA, ahora: 33 }); // día 2 a las nueve
  assert.deepEqual(ids(t.vienen), ['marta', 'jorge']);
  assert.equal(t.vienen[0].palabras, 'Llegaste tarde, pero llegaste. Aquí estoy.');
  assert.equal(t.vienen[1].palabras, 'Llegaste tarde, pero llegaste. Aquí estoy.');
  assert.deepEqual(par(t.noVienen), [['carmen', 'trabajo']]);
});

test('vencer: el plazo vence estrictamente, rompe en el plazo y avisa una sola vez y en orden', () => {
  const s = create();
  const a = prometer(s, { quien: 'marta', cosa: 'techo', plazo: 8, ahora: 0 });
  const b = prometer(s, { quien: 'jorge', cosa: 'recado', plazo: 9, ahora: 0 });
  // Antes del plazo y en el plazo mismo no pasa nada: la promesa sigue pendiente.
  assert.deepEqual(vencer(s, 7), []);
  assert.deepEqual(vencer(s, 8), []);
  assert.deepEqual(s.promesas.map((o) => o.estado), ['pendiente', 'pendiente']);
  // Un paso largo rompe las vencidas en su propio plazo, no en el momento del paso, en el orden en
  // que están guardadas, y solo se avisa esa vez.
  assert.deepEqual(vencer(s, 20), [
    { id: a.id, quien: 'marta', nombre: 'doña Marta', cosa: 'techo', palabras: 'Se pasó el plazo con doña Marta: arreglar el techo.' },
    { id: b.id, quien: 'jorge', nombre: 'don Jorge', cosa: 'recado', palabras: 'Se pasó el plazo con don Jorge: hacer un recado.' },
  ]);
  assert.deepEqual(
    s.promesas.map((o) => [o.estado, o.resuelto]),
    [
      ['rota', 8],
      ['rota', 9],
    ],
  );
  assert.deepEqual(vencer(s, 21), []);
  // Cumplir en el plazo mismo cuenta como cumplida; un instante después, como reparación.
  const t = create();
  const c = prometer(t, { quien: 'carmen', cosa: 'playa', plazo: 8, ahora: 0 });
  assert.equal(cumplir(t, { id: c.id, ahora: 8 }).estado, 'cumplida');
  const d = prometer(t, { quien: 'milton', cosa: 'playa', plazo: 8, ahora: 0 });
  assert.equal(cumplir(t, { id: d.id, ahora: 8.5 }).estado, 'reparada');
  // Sin pasar por vencer, una promesa vencida sigue pendiente: no resta, no bloquea a nadie y no
  // aparece como camino. Por eso el juego llama a vencer en cada paso.
  const u = create();
  const e = prometer(u, { quien: 'yolanda', cosa: 'playa', plazo: 1, ahora: 0 });
  assert.deepEqual(vencer(u, 1), []);
  assert.equal(confianza(u, 'la-loma'), BASE);
  assert.deepEqual(caminos(u, 'la-loma').filter((c) => c.accion === 'cumplir'), []);
  assert.equal(cumplir(u, { id: e.id, ahora: 2 }).estado, 'reparada');
});

test('una promesa rota solo se repara en el momento en que se rompió o después', () => {
  const s = create();
  // Rota por cancelar antes del plazo: se rompió a las 5 y el plazo era a las 10.
  const p = prometer(s, { quien: 'marta', cosa: 'techo', plazo: 10, ahora: 0 });
  cancelar(s, { id: p.id, ahora: 5 });
  assert.throws(() => cumplir(s, { id: p.id, ahora: 4 }), /tiempo/);
  assert.deepEqual([s.promesas[0].estado, s.promesas[0].resuelto], ['rota', 5]); // no cambió nada
  assert.equal(cumplir(s, { id: p.id, ahora: 5 }).estado, 'reparada'); // en el mismo momento sí
  assert.equal(s.promesas[0].resuelto, 5);
  // Rota por vencer (plazo a las 8): repararla a las 7 sería antes de que existiera la rota.
  const q = prometer(s, { quien: 'jorge', cosa: 'recado', plazo: 2, ahora: 6 });
  assert.equal(vencer(s, 9).length, 1);
  assert.throws(() => cumplir(s, { id: q.id, ahora: 7 }), /tiempo/);
  assert.equal(s.promesas[1].estado, 'rota');
  assert.equal(cumplir(s, { id: q.id, ahora: 8 }).estado, 'reparada');
  assert.equal(s.promesas[1].resuelto, 8);
  assert.deepEqual(load(save(s)), s);
});

test('siempre hay una forma de recuperar la confianza', () => {
  const s = create();
  for (const [quien, cosa] of [['marta', 'mercado'], ['jorge', 'techo'], ['carmen', 'recado']]) romper(s, quien, cosa);
  assert.equal(confianza(s, 'la-loma'), 0);
  assert.deepEqual(llamar(s, LLAMADA).vienen, []);
  const caminos1 = caminos(s, 'la-loma');
  assert.deepEqual(
    caminos1.filter((c) => c.accion === 'cumplir').map((c) => c.id),
    ['p1', 'p2', 'p3'],
  );
  assert.equal(caminos1.filter((c) => c.accion === 'ayuda').length, 6);
  assert.ok(caminos1.every((c) => typeof c.palabras === 'string' && c.palabras.length > 0));
  assert.equal(caminos1[0].palabras, 'Cumplir tarde lo que le prometiste a doña Marta: llevar el mercado.');
  for (const c of caminos1.filter((c) => c.accion === 'cumplir')) assert.ok(cumplir(s, { id: c.id, ahora: 1 }).ok);
  // Reparar recupera una parte, no todo: 35 alcanza justo para los tres vecinos.
  assert.equal(confianza(s, 'la-loma'), 35);
  const r = llamar(s, LLAMADA);
  assert.deepEqual(ids(r.vienen), ['marta', 'jorge', 'carmen']);
  assert.ok(r.vienen.every((p) => p.palabras === 'Llegaste tarde, pero llegaste. Aquí estoy.'));
  // Ayudar con hechos concretos sigue subiendo hasta la cuadra.
  for (const quien of ['yolanda', 'milton', 'shirley']) assert.ok(ayuda(s, { quien, cosa: 'playa', ahora: 2 }).ok);
  assert.equal(confianza(s, 'la-loma'), 65);
  assert.equal(alcance(s, 'la-loma'), 'cuadra');
  const t = llamar(s, LLAMADA);
  assert.deepEqual(ids(t.vienen), ['marta', 'jorge', 'carmen', 'yolanda', 'milton', 'shirley']);
  assert.equal(t.vienen[3].palabras, 'Tú me ayudaste con recoger la playa, cuenta conmigo.');
  // Muchas promesas rotas más: nunca por debajo de cero y siempre queda un camino.
  for (let i = 0; i < 10; i++) romper(s, 'marta', 'mercado', 10 + i * 2);
  assert.equal(confianza(s, 'la-loma'), 0);
  assert.ok(caminos(s, 'la-loma').length > 0);
  assert.ok(caminos(s, 'north-end').length > 0);
});

test('caminos ofrece solo las promesas rotas de la cuadra pedida', () => {
  const s = create();
  romper(s, 'dunia', 'recado'); // San Luis
  romper(s, 'luz', 'techo'); // North End
  romper(s, 'marta', 'mercado'); // La Loma
  for (const [comunidad, id] of [
    ['la-loma', 'p3'],
    ['san-luis', 'p1'],
    ['north-end', 'p2'],
  ]) {
    const lista = caminos(s, comunidad);
    assert.deepEqual(
      lista.filter((c) => c.accion === 'cumplir').map((c) => c.id),
      [id],
      comunidad,
    );
    const propios = new Set(COMUNIDADES.find((c) => c.id === comunidad).personas.map((p) => p.id));
    assert.equal(lista.length, 7, comunidad);
    assert.ok(lista.every((c) => propios.has(c.quien)), comunidad);
  }
  assert.equal(caminos(s, 'la-loma')[0].palabras, 'Cumplir tarde lo que le prometiste a doña Marta: llevar el mercado.');
  // Seguir los caminos de una cuadra la recupera aunque las otras dos sigan rotas.
  for (const c of caminos(s, 'la-loma')) {
    if (c.accion === 'cumplir') assert.equal(cumplir(s, { id: c.id, ahora: 1 }).estado, 'reparada');
    else assert.ok(ayuda(s, { quien: c.quien, cosa: c.cosa, ahora: 2 }).ok);
  }
  assert.ok(llamar(s, LLAMADA).vienen.length >= VECINOS);
  assert.deepEqual(
    caminos(s, 'san-luis').filter((c) => c.accion === 'cumplir').map((c) => c.id),
    ['p1'],
  );
  assert.deepEqual(
    caminos(s, 'north-end').filter((c) => c.accion === 'cumplir').map((c) => c.id),
    ['p2'],
  );
});

test('si la confianza baja por llegar tarde, la gente lo dice y no dice que apenas se conocen', () => {
  const s = create();
  // Cumplir tarde una y otra vez: cada reparación deja saldo negativo en la cuadra.
  for (let i = 0; i < 4; i++) {
    const p = prometer(s, { quien: 'marta', cosa: 'mercado', plazo: 1, ahora: 2 * i });
    assert.equal(cumplir(s, { id: p.id, ahora: 2 * i + 2 }).estado, 'reparada');
  }
  assert.equal(confianza(s, 'la-loma'), 30); // justo al umbral: todavía vienen
  const r = llamar(s, LLAMADA);
  assert.deepEqual(ids(r.vienen), ['marta', 'jorge', 'carmen']);
  assert.deepEqual(
    r.vienen.map((p) => p.palabras),
    ['Llegaste tarde, pero llegaste. Aquí estoy.', 'Aquí estoy, dime.', 'Aquí estoy, dime.'],
  );
  // La quinta baja la confianza por debajo del umbral: nadie viene y cada quien dice la causa real.
  const q = prometer(s, { quien: 'marta', cosa: 'mercado', plazo: 1, ahora: 8 });
  assert.equal(cumplir(s, { id: q.id, ahora: 10 }).estado, 'reparada');
  assert.equal(confianza(s, 'la-loma'), 25);
  const t = llamar(s, LLAMADA);
  assert.deepEqual(t.vienen, []);
  assert.deepEqual(par(t.noVienen), [['marta', 'confianza'], ['jorge', 'confianza'], ['carmen', 'confianza']]);
  for (const p of t.noVienen) assert.equal(p.palabras, 'Llegaste tarde 5 veces. Todavía no.');
  // Con rotas y tardes en la cuadra dice las dos cosas; quien tiene una rota propia explica la suya.
  romper(s, 'jorge', 'techo', 11);
  const u = llamar(s, LLAMADA);
  assert.deepEqual(par(u.noVienen), [['marta', 'confianza'], ['jorge', 'promesa'], ['carmen', 'confianza']]);
  assert.equal(u.noVienen[0].palabras, 'Me fallaste una vez y llegaste tarde 5 veces. Todavía no.');
  assert.equal(u.noVienen[1].palabras, 'El día 1 me prometiste arreglar el techo y no viniste. Hoy no.');
  assert.equal(u.noVienen[2].palabras, 'Me fallaste una vez y llegaste tarde 5 veces. Todavía no.');
  // Nunca se echa en cara lo que no pasó: solo rotas y tardes, y sin ninguna, el desconocimiento.
  assert.equal(D.pocaConfianza(2, 0), 'Me fallaste 2 veces. Todavía no.');
  assert.equal(D.pocaConfianza(0, 1), 'Llegaste tarde una vez. Todavía no.');
  assert.equal(D.pocaConfianza(0, 0), 'Apenas nos conocemos. Todavía no.');
});

test('pagar no aumenta la confianza y no cambia a nadie', () => {
  const s = create();
  const antes = save(s);
  const o = ofrecer(s, { quien: 'marta', plata: 500000 });
  assert.deepEqual(o, {
    ok: false,
    razon: 'plata',
    palabras: 'La confianza no se compra. Ayúdame con algo concreto y ahí hablamos.',
  });
  assert.deepEqual(save(s), antes);
  assert.equal(confianza(s, 'la-loma'), BASE);
  // Tampoco compra a quien espera una promesa rota.
  romper(s, 'marta', 'mercado');
  ofrecer(s, { quien: 'marta', plata: 9999999 });
  assert.equal(llamar(s, LLAMADA).noVienen[0].razon, 'promesa');
  // El perfil del jugador (plata, pagos, origen, barrio) no se lee.
  const base = { comunidad: 'la-loma', cosa: 'techo', ahora: 18 };
  const a = llamar(s, { ...base, jugador: { id: 'ana', plata: 10000000, pagos: 12, origen: 'raizal', barrio: 'la-loma' } });
  const b = llamar(s, { ...base, jugador: { id: 'ana', plata: 0, pagos: 0, origen: 'costeña', barrio: 'north-end' } });
  assert.deepEqual(a, b);
  assert.deepEqual(llamar(s, base), a);
});

test('el origen o el barrio de alguien no cambian la confianza', () => {
  const clon = (origen, barrio) =>
    COMUNIDADES.map((c) => ({ ...c, personas: c.personas.map((p) => ({ ...p, origen, barrio })) }));
  const a = create(clon('isleña', 'la-loma'));
  const b = create(clon('costeña', 'north-end'));
  for (const s of [a, b]) {
    ayuda(s, { quien: 'yolanda', cosa: 'playa', ahora: 0 });
    const p = prometer(s, { quien: 'dunia', cosa: 'recado', plazo: 24, ahora: 18 });
    cumplir(s, { id: p.id, ahora: 20 });
    romper(s, 'marta', 'mercado');
  }
  assert.deepEqual(llamar(b, { ...LLAMADA, ahora: 66 }), llamar(a, { ...LLAMADA, ahora: 66 }));
  assert.deepEqual(
    llamar(b, { comunidad: 'san-luis', cosa: 'playa', ahora: 42 }),
    llamar(a, { comunidad: 'san-luis', cosa: 'playa', ahora: 42 }),
  );
  assert.deepEqual(
    [confianza(b, 'la-loma'), confianza(b, 'san-luis'), confianza(b, 'north-end')],
    [confianza(a, 'la-loma'), confianza(a, 'san-luis'), confianza(a, 'north-end')],
  );
  assert.deepEqual(caminos(b, 'la-loma'), caminos(a, 'la-loma'));
  assert.deepEqual(save(b), save(a));
});

test('se guarda y se recupera con la partida', () => {
  const s = create();
  ayuda(s, { quien: 'marta', cosa: 'mercado', ahora: 1 });
  const p = prometer(s, { quien: 'jorge', cosa: 'techo', plazo: 24, ahora: 2 });
  romper(s, 'carmen', 'recado', 3);
  prometer(s, { quien: 'yolanda', cosa: 'playa', plazo: 48, ahora: 4 });
  const g = save(s);
  assert.deepEqual(Object.keys(g), ['version', 'hechos', 'promesas']);
  assert.equal(g.version, 1);
  assert.equal(g.hechos.length, 1);
  assert.equal(g.promesas.length, 3);
  assert.deepEqual(g.promesas.map((o) => o.estado), ['pendiente', 'rota', 'pendiente']);
  assert.equal(g.promesas[0].resuelto, undefined);
  const copia = load(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(save(copia), g);
  assert.deepEqual(llamar(copia, LLAMADA), llamar(s, LLAMADA));
  assert.deepEqual(caminos(copia, 'la-loma'), caminos(s, 'la-loma'));
  // Continuar después de cargar da lo mismo que continuar sin recargar.
  assert.ok(cumplir(copia, { id: p.id, ahora: 30 }).ok);
  assert.ok(cumplir(s, { id: p.id, ahora: 30 }).ok);
  assert.deepEqual(vencer(copia, 100), vencer(s, 100));
  assert.deepEqual(save(copia), save(s));
  // Sin referencias compartidas con el guardado.
  copia.hechos.length = 0;
  copia.promesas.length = 0;
  assert.equal(g.hechos.length, 1);
  assert.equal(g.promesas.length, 3);
  // Una partida anterior sin confianza empieza de cero.
  for (const vieja of [undefined, null]) {
    const f = load(vieja);
    assert.equal(confianza(f, 'la-loma'), BASE);
    assert.deepEqual(save(f), { version: 1, hechos: [], promesas: [] });
  }
  // Guardados malos se rechazan en vez de inventar confianza.
  const buena = g.promesas[1];
  const malos = [
    7,
    [],
    'x',
    {},
    { version: 2, hechos: [], promesas: [] },
    { version: 1, promesas: [] },
    { version: 1, hechos: {}, promesas: [] },
    { version: 1, hechos: [{ at: -1, quien: 'marta', cosa: 'mercado' }], promesas: [] },
    { version: 1, hechos: [{ at: 1, quien: 'nadie', cosa: 'mercado' }], promesas: [] },
    { version: 1, hechos: [{ at: 1, quien: 'marta', cosa: 'otra' }], promesas: [] },
    { version: 1, hechos: [], promesas: [{ ...buena, id: 'p0' }] },
    { version: 1, hechos: [], promesas: [{ ...buena, estado: 'olvidada' }] },
    { version: 1, hechos: [], promesas: [{ ...buena, resuelto: undefined }] },
    { version: 1, hechos: [], promesas: [{ ...buena, due: 1 }] },
    { version: 1, hechos: [], promesas: [{ ...buena, at: 'a' }] },
    { version: 1, hechos: [], promesas: [{ ...buena, id: 'p2' }, { ...buena, id: 'p2' }] },
    { version: 1, hechos: [], promesas: [{ ...g.promesas[0], resuelto: 3 }] },
    // Cumplida a tiempo no puede resolverse después del plazo: eso sería una reparación.
    { version: 1, hechos: [], promesas: [{ ...buena, estado: 'cumplida', due: 10, resuelto: 20 }] },
    { version: 1, hechos: [], promesas: [{ ...buena, estado: 'cumplida', due: 10, resuelto: 10.5 }] },
  ];
  for (const m of malos) assert.throws(() => load(m), /JSON/, JSON.stringify(m));
  // Tiempos coherentes con el modelo sí se cargan: cumplida hasta el plazo inclusive; rota y
  // reparada antes o después del plazo (rota por cancelar antes del plazo y reparada antes también).
  for (const [estado, resuelto] of [
    ['cumplida', 3],
    ['cumplida', 10],
    ['reparada', 3],
    ['reparada', 5],
    ['reparada', 20],
    ['rota', 3],
    ['rota', 10],
    ['rota', 12],
  ]) {
    const o = { id: 'p1', quien: 'marta', cosa: 'mercado', at: 0, due: 10, estado, resuelto };
    assert.deepEqual(save(load({ version: 1, hechos: [], promesas: [o] })), { version: 1, hechos: [], promesas: [o] }, `${estado} ${resuelto}`);
  }
});

test('tras cargar promesas con ids no contiguos, la siguiente promesa no repite un id', () => {
  const pendiente = (id, quien, at) => ({ id, quien, cosa: 'mercado', at, due: at + 24, estado: 'pendiente' });
  // Un guardado válido puede traer ids no contiguos: el siguiente id sigue al mayor, no al número de filas.
  for (const [guardadas, siguiente] of [
    [[pendiente('p1', 'marta', 0), pendiente('p3', 'jorge', 0)], 'p4'],
    [[pendiente('p2', 'marta', 0)], 'p3'],
    [[pendiente('p2', 'marta', 0), pendiente('p3', 'jorge', 0)], 'p4'],
  ]) {
    const s = load({ version: 1, hechos: [], promesas: guardadas });
    const p = prometer(s, { quien: 'carmen', cosa: 'techo', plazo: 24, ahora: 1 });
    assert.equal(p.ok, true);
    assert.equal(p.id, siguiente, JSON.stringify(guardadas));
    assert.equal(new Set(s.promesas.map((o) => o.id)).size, s.promesas.length);
    assert.deepEqual(load(save(s)), s); // con un id repetido el propio guardado ya no se podía cargar
    // Cumplir por id toca solo esa promesa.
    assert.equal(cumplir(s, { id: p.id, ahora: 2 }).estado, 'cumplida');
    assert.deepEqual(
      s.promesas.map((o) => o.estado),
      [...guardadas.map(() => 'pendiente'), 'cumplida'],
    );
    assert.equal(s.promesas.at(-1).quien, 'carmen');
  }
  // Sin cargar, los ids siguen en orden y uno ya resuelto no se vuelve a usar.
  const f = create();
  assert.deepEqual(
    ['marta', 'jorge', 'carmen'].map((quien) => prometer(f, { quien, cosa: 'mercado', plazo: 1, ahora: 0 }).id),
    ['p1', 'p2', 'p3'],
  );
  assert.equal(cumplir(f, { id: 'p2', ahora: 1 }).estado, 'cumplida');
  assert.equal(prometer(f, { quien: 'jorge', cosa: 'mercado', plazo: 1, ahora: 2 }).id, 'p4');
});

test('ayudar otra vez con lo mismo vale menos; con otra cosa o con otra persona vale entero', () => {
  const s = create();
  const primera = ayuda(s, { quien: 'marta', cosa: 'mercado', ahora: 0 });
  assert.equal(primera.ok, true);
  assert.equal(primera.repite, false);
  assert.equal(primera.palabras, 'Gracias por llevar el mercado, cuenta conmigo para lo que necesites.');
  assert.equal(confianza(s, 'la-loma'), ALCANCE.cuadra);
  assert.equal(alcance(s, 'la-loma'), 'cuadra');
  const segunda = ayuda(s, { quien: 'marta', cosa: 'mercado', ahora: 1 });
  assert.equal(segunda.repite, true);
  assert.equal(segunda.palabras, 'Gracias otra vez.');
  assert.equal(confianza(s, 'la-loma'), BASE + PESO.primera + PESO.repite);
  ayuda(s, { quien: 'marta', cosa: 'techo', ahora: 2 });
  assert.equal(confianza(s, 'la-loma'), BASE + 2 * PESO.primera + PESO.repite);
  assert.equal(alcance(s, 'la-loma'), 'cuadra');
  ayuda(s, { quien: 'jorge', cosa: 'mercado', ahora: 3 }); // otra persona con lo mismo: vale entero
  assert.equal(confianza(s, 'la-loma'), ALCANCE.region);
  assert.equal(alcance(s, 'la-loma'), 'region');
  // Lo que pasa en una cuadra no cambia la confianza de otra.
  assert.deepEqual(
    ['san-luis', 'north-end'].map((c) => [confianza(s, c), alcance(s, c)]),
    [
      [BASE, 'vecinos'],
      [BASE, 'vecinos'],
    ],
  );
});

test('no se promete dos veces lo mismo pendiente ni se cumple dos veces', () => {
  const s = create();
  const p = prometer(s, { quien: 'marta', cosa: 'mercado', plazo: 24, ahora: 0 });
  const d = prometer(s, { quien: 'marta', cosa: 'mercado', plazo: 24, ahora: 1 });
  assert.equal(d.ok, false);
  assert.equal(d.razon, 'pendiente');
  assert.equal(d.palabras, 'Ya le prometiste eso y sigue pendiente.');
  assert.equal(s.promesas.length, 1);
  assert.equal(cancelar(s, { id: p.id, ahora: 2 }).ok, true);
  assert.deepEqual(cancelar(s, { id: p.id, ahora: 3 }), { ok: false, razon: 'resuelta' });
  const c = cumplir(s, { id: p.id, ahora: 4 });
  assert.equal(c.ok, true);
  assert.equal(c.estado, 'reparada');
  assert.deepEqual(cumplir(s, { id: p.id, ahora: 5 }), { ok: false, razon: 'resuelta' });
  // Datos imposibles se rechazan en vez de guardar basura.
  assert.throws(() => cumplir(s, { id: 'p9', ahora: 5 }), /promesa/);
  assert.throws(() => ayuda(s, { quien: 'nadie', cosa: 'techo', ahora: 1 }), /persona/);
  assert.throws(() => ayuda(s, { quien: 'marta', cosa: 'otra', ahora: 1 }), /cosa/);
  assert.throws(() => llamar(s, { ...LLAMADA, comunidad: 'nadie' }), /comunidad/);
  assert.throws(() => ayuda(s, { quien: 'marta', cosa: 'techo', ahora: -1 }), /tiempo/);
  assert.throws(() => prometer(s, { quien: 'marta', cosa: 'techo', plazo: 0, ahora: 1 }), /plazo/);
  // Una promesa no se resuelve ni se rompe antes de hacerse: lo que el modelo guarda siempre se puede cargar.
  const tarde2 = prometer(s, { quien: 'carmen', cosa: 'playa', plazo: 6, ahora: 10 });
  assert.throws(() => cumplir(s, { id: tarde2.id, ahora: 9 }), /tiempo/);
  assert.throws(() => cancelar(s, { id: tarde2.id, ahora: 9 }), /tiempo/);
  assert.deepEqual(load(save(s)), s);
  assert.equal(s.hechos.length, 0);
  assert.equal(s.promesas.length, 2);
});

test('con confianza alta responde la región, cada quien según su cuadra y su propia disponibilidad', () => {
  const s = create();
  const a = prometer(s, { quien: 'marta', cosa: 'mercado', plazo: 48, ahora: 18 });
  const b = prometer(s, { quien: 'jorge', cosa: 'techo', plazo: 48, ahora: 19 });
  cumplir(s, { id: a.id, ahora: 20 });
  cumplir(s, { id: b.id, ahora: 21 });
  ayuda(s, { quien: 'carmen', cosa: 'recado', ahora: 22 });
  assert.equal(confianza(s, 'la-loma'), 90);
  assert.equal(alcance(s, 'la-loma'), 'region');
  const r = llamar(s, { comunidad: 'la-loma', cosa: 'playa', ahora: 42 }); // día 2 a las seis de la tarde
  assert.equal(r.alcance, 'region');
  assert.equal(r.vienen.length + r.noVienen.length, 18);
  assert.ok(['dunia', 'raul', 'waldir'].every((id) => ids(r.vienen).includes(id)));
  assert.equal(r.vienen[0].palabras, 'Cumpliste lo que me prometiste, así que aquí estoy.');
  assert.equal(r.vienen[2].palabras, 'Tú me ayudaste con hacer un recado, cuenta conmigo.');
  assert.deepEqual(r.noVienen, [
    { id: 'javier', nombre: 'Javier', razon: 'desacuerdo', palabras: 'Eso no me parece. Para otra cosa, sí.' },
    { id: 'patricia', nombre: 'Patricia', razon: 'desacuerdo', palabras: 'Eso no me parece. Para otra cosa, sí.' },
  ]);
  // Las otras cuadras siguen en su propio alcance y con su propia confianza.
  assert.deepEqual(
    ['san-luis', 'north-end'].map((c) => [confianza(s, c), alcance(s, c)]),
    [
      [BASE, 'vecinos'],
      [BASE, 'vecinos'],
    ],
  );
  const t = llamar(s, { comunidad: 'san-luis', cosa: 'techo', ahora: 10 }); // día 1 a las diez
  assert.equal(t.alcance, 'vecinos');
  assert.deepEqual(ids(t.vienen), ['javier', 'kely']);
  assert.deepEqual(par(t.noVienen), [['dunia', 'trabajo']]);
});
