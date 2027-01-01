import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACTIVIDADES,
  CERCA_DE_PLAYA,
  COLORES,
  COLORES_PELO,
  EDADES,
  FORMAS,
  LLUVIA,
  LUGARES,
  PEINADOS,
  PIELES,
  SEGUIDAS,
  TALLAS,
  clave,
  combinaciones,
  fila,
  persona,
  sinRepetir,
  vestir,
} from '../src/vestuario/model.js';
import { PLAYA, ROPA } from '../src/vestuario/catalogo.js';

const seco = (lugar, extra = {}) => ({ lugar, lluvia: 0, playa: Infinity, ...extra });
const lluvioso = (lugar, extra = {}) => ({ lugar, lluvia: 0.8, playa: Infinity, ...extra });
// Una fila completa con los contextos alternando en el orden dado.
const emision = (seed, contextos, n) => {
  const f = fila(seed);
  return Array.from({ length: n }, (_, i) => f.siguiente(contextos[i % contextos.length]));
};
const prendas = (ropa) => [ropa.arriba?.prenda, ropa.abajo?.prenda, ropa.calzado, ropa.encima, ...ropa.accesorios].filter(Boolean);
const identidad = (v) => ({ id: v.id, cuerpo: v.cuerpo, piel: v.piel, pelo: v.pelo });
const visible = ({ cuerpo: { forma, talla }, pelo, ropa: { arriba, abajo, calzado, encima, accesorios } }) =>
  JSON.stringify([forma, talla, pelo, arriba, abajo, calzado, encima, accesorios]);
// Todo lo que se puede llevar paseando sin lluvia en un lugar, según el catálogo.
const catalogoDe = (lugar) => new Set(prendasDePaseo(lugar));
const ropaDe = (contexto, n = 200, seed = 4) => Array.from({ length: n }, (_, i) => vestir(persona(seed, i), contexto).ropa);
// Revisa que en toda ventana de ocho seguidas ninguna clave se repita y cuenta las ventanas.
function sinRepeticion(gente, etiqueta) {
  let ventanas = 0;
  for (let i = 0; i + SEGUIDAS <= gente.length; i++) {
    const ventana = gente.slice(i, i + SEGUIDAS);
    const claves = ventana.map(clave);
    assert.equal(new Set(ventana.map(visible)).size, SEGUIDAS, `${etiqueta}: repetición visible en la ventana ${i}`);
    assert.equal(new Set(claves).size, SEGUIDAS, `${etiqueta}: repetición en la ventana ${i}`);
    ventanas++;
  }
  return ventanas;
}

test('ocho personas seguidas no comparten a la vez cuerpo, peinado y ropa', () => {
  const contextos = [
    seco('bogota'),
    seco('san-andres', { actividad: 'playa', playa: 30 }),
    lluvioso('medellin', { actividad: 'trabajar' }),
    seco('costa-caribe'),
    seco('eje-cafetero', { actividad: 'estudiar' }),
    lluvioso('san-andres'),
    seco('san-andres', { actividad: 'pasear' }),
    seco('san-andres', { actividad: 'baile' }),
  ];
  let ventanas = 0;
  for (let seed = 0; seed < 40; seed++) {
    // Un mismo contexto sostenido y también contextos que cambian en cada persona.
    for (const c of contextos) ventanas += sinRepeticion(emision(seed, [c], 120), `semilla ${seed} ${c.lugar}`);
    ventanas += sinRepeticion(emision(seed, contextos, 120), `semilla ${seed} mixta`);
  }
  assert.equal(ventanas, 40 * (contextos.length + 1) * (120 - SEGUIDAS + 1));
});

test('la fila sigue el orden de la semilla: cada posición es la misma persona', () => {
  const ctx = seco('bogota');
  const f = fila(5);
  const gente = Array.from({ length: 40 }, () => f.siguiente(ctx));
  assert.equal(f.posicion, 40);
  gente.forEach((v, i) => assert.deepEqual(identidad(v), identidad(persona(5, i)), `posición ${i}`));
  assert.deepEqual(emision(5, [ctx], 40), gente);
  assert.notDeepEqual(emision(6, [ctx], 40), gente);
  // Cambiar el contexto cambia la ropa, no el orden de las personas.
  const otra = emision(5, [lluvioso('medellin')], 40);
  otra.forEach((v, i) => assert.deepEqual(identidad(v), identidad(gente[i])));
});

test('recargar reproduce la misma fila y cada persona sigue siendo la misma', () => {
  const contextos = [seco('san-andres'), seco('san-andres', { actividad: 'playa', playa: 20 }), lluvioso('bogota'), seco('medellin', { actividad: 'deporte' })];
  const antes = emision(11, contextos, 64);
  // Después de recargar no queda memoria: se vuelve a crear la fila con la misma semilla.
  const despues = emision(11, contextos, 64);
  assert.deepEqual(despues, antes);
  assert.deepEqual(emision(11, contextos.slice().reverse(), 64).map(identidad), antes.map(identidad));
});

test('sinRepetir evita el mismo vestido de paseo y de baile en San Andrés', () => {
  const paseo = seco('san-andres', { actividad: 'pasear' });
  const baile = seco('san-andres', { actividad: 'baile' });
  const p = persona(1, 9);
  const anterior = vestir(p, paseo, 50);
  const inicial = vestir(p, baile);
  assert.deepEqual(prendas(anterior.ropa), ['vestido ligero', 'sandalias']);
  assert.notEqual(anterior.ropa.uso, inicial.ropa.uso);
  assert.equal(visible(anterior), visible(inicial));
  const siguiente = sinRepetir(p, baile, [clave(anterior)]);
  assert.notEqual(visible(siguiente), visible(anterior));
  assert.deepEqual(identidad(siguiente), p);
  assert.equal(siguiente.ropa.uso, 'baile');
});

test('la edad por sí sola no distingue dos apariencias', () => {
  const v = vestir(persona(1, 9), seco('san-andres'));
  for (const edad of EDADES) assert.equal(clave({ ...v, cuerpo: { ...v.cuerpo, edad } }), clave(v));
});

test('al pasear no se cambia de ropa al cruzar el límite de la playa', () => {
  const paseo = (playa) => seco('san-andres', { actividad: 'pasear', playa });
  assert.deepEqual(ropaDe(paseo(CERCA_DE_PLAYA)), ropaDe(paseo(CERCA_DE_PLAYA + 1)));
});

test('si una combinación se repite, la fila cambia solo la ropa y nunca a la persona', () => {
  const p = persona(2, 2);
  const ctx = seco('bogota');
  const primera = vestir(p, ctx);
  const segunda = sinRepetir(p, ctx, [clave(primera)]);
  assert.notEqual(clave(segunda), clave(primera));
  assert.deepEqual(identidad(segunda), identidad(p));
  // Siete anteriores bloquean como máximo siete combinaciones: siempre queda una libre.
  const bloqueadas = Array.from({ length: SEGUIDAS - 1 }, (_, k) => clave(vestir(p, ctx, k)));
  const libre = sinRepetir(p, ctx, bloqueadas);
  assert.ok(!bloqueadas.includes(clave(libre)));
  assert.deepEqual(identidad(libre), identidad(p));
  // Con todas las combinaciones bloqueadas no hay salida posible.
  const todas = Array.from({ length: combinaciones(ctx) }, (_, k) => clave(vestir(p, ctx, k)));
  assert.throws(() => sinRepetir(p, ctx, todas), /ocho seguidas/);
  // Lo mismo en la playa, donde hay menos combinaciones.
  const playa = seco('san-andres', { actividad: 'playa', playa: 5 });
  assert.ok(combinaciones(playa) >= SEGUIDAS);
  const enPlaya = sinRepetir(p, playa, [clave(vestir(p, playa))]);
  assert.notEqual(clave(enPlaya), clave(vestir(p, playa)));
  assert.equal(enPlaya.ropa.uso, 'playa');
});

test('cambiar de ropa no cambia a la persona', () => {
  for (let n = 0; n < 20; n++) {
    const p = persona(11, n);
    const foto = structuredClone(p);
    const vestidas = LUGARES.map((lugar) => [lugar, vestir(p, seco(lugar))]);
    for (const [lugar, v] of vestidas) {
      assert.deepEqual(identidad(v), foto);
      assert.deepEqual(v.ropa, vestir(p, seco(lugar)).ropa); // pura: siempre la misma ropa
    }
    assert.deepEqual(p, foto);
    assert.equal(Object.isFrozen(p), true);
    assert.equal(Object.isFrozen(p.cuerpo) && Object.isFrozen(p.pelo), true);
    assert.equal(new Set(vestidas.map(([, v]) => clave(v))).size, LUGARES.length);
    // Con lluvia y otra actividad, la persona es la misma y la ropa cambia.
    const conLluvia = vestir(p, lluvioso('bogota', { actividad: 'trabajar' }));
    assert.deepEqual(identidad(conLluvia), foto);
    assert.notDeepEqual(conLluvia.ropa, vestidas[1][1].ropa);
  }
});

test('el cuerpo, la piel y el pelo se eligen por separado', () => {
  const p = persona(21, 7);
  const ctx = seco('costa-caribe');
  const ropa = vestir(p, ctx).ropa;
  for (let piel = 0; piel < PIELES; piel++) assert.deepEqual(vestir({ ...p, piel }, ctx).ropa, ropa, `piel ${piel}`);
  // La piel no depende del cuerpo ni del pelo: cada complexión recibe todos los tonos.
  const gente = Array.from({ length: 600 }, (_, i) => persona(3, i));
  for (const forma of FORMAS) {
    const tonos = new Set(gente.filter((v) => v.cuerpo.forma === forma).map((v) => v.piel));
    assert.equal(tonos.size, PIELES, forma);
  }
  const valores = (f) => new Set(gente.map(f));
  assert.deepEqual(valores((v) => v.cuerpo.edad), new Set(EDADES));
  assert.deepEqual(valores((v) => v.cuerpo.forma), new Set(FORMAS));
  assert.deepEqual(valores((v) => v.cuerpo.talla), new Set(TALLAS));
  assert.deepEqual(valores((v) => v.pelo.estilo), new Set(PEINADOS));
  assert.deepEqual(valores((v) => v.pelo.color), new Set(COLORES_PELO));
  assert.deepEqual(valores((v) => v.piel), new Set(Array(PIELES).keys()));
  const canas = (edad) => gente.filter((v) => v.cuerpo.edad === edad && v.pelo.canas).length / gente.filter((v) => v.cuerpo.edad === edad).length;
  assert.ok(canas('mayor') > canas('adulto') && canas('adulto') > canas('joven'));
});

test('nada en el vestuario habla de oficio, dinero, peligro u origen', () => {
  const v = vestir(persona(1, 1), lluvioso('bogota', { actividad: 'trabajar' }));
  assert.deepEqual(Object.keys(v).sort(), ['cuerpo', 'id', 'pelo', 'piel', 'ropa']);
  assert.deepEqual(Object.keys(v.cuerpo).sort(), ['edad', 'forma', 'talla']);
  assert.deepEqual(Object.keys(v.pelo).sort(), ['canas', 'color', 'estilo']);
  assert.deepEqual(Object.keys(v.ropa).sort(), ['abajo', 'accesorios', 'arriba', 'calzado', 'encima', 'uso']);
  const vedado = /ofici|profesi|dinero|peligro|riesgo|delincu|crimina|ladr[oó]n|narc|etni|raza|origen|pueblo|clase|pobr|ric[oa]|polic|ej[eé]rc|guerr|insignia|escudo|uniform|t[ií]pic/i;
  const todo = [];
  for (const lugar of LUGARES)
    for (const actividad of ACTIVIDADES)
      for (const lluvia of [0, 0.9])
        for (const playa of [Infinity, 10]) {
          const c = { lugar, actividad, lluvia, playa };
          for (let k = 0; k < combinaciones(c); k++) todo.push(vestir(persona(0, 0), c, k).ropa);
        }
  assert.ok(todo.length > 5000);
  assert.doesNotMatch(JSON.stringify(todo), vedado);
  for (const archivo of ['catalogo.js', 'model.js'])
    assert.doesNotMatch(readFileSync(new URL(`../src/vestuario/${archivo}`, import.meta.url), 'utf8'), /ni[ñn]o|child|menor de edad/);
});

test('cada lugar tiene su ropa y no se mezcla', () => {
  const vocabulario = (lugar, extra = {}) => {
    const s = new Set();
    ropaDe(seco(lugar, extra), 300, 8).forEach((r) => prendas(r).forEach((p) => s.add(p)));
    return s;
  };
  const v = Object.fromEntries(LUGARES.map((l) => [l, vocabulario(l)]));
  for (const l of LUGARES)
    for (const m of LUGARES)
      if (l < m) assert.notDeepEqual([...v[l]].sort(), [...v[m]].sort(), `${l} y ${m}`);
  assert.ok(v['san-andres'].has('pantaloneta') && v['san-andres'].has('chanclas') && v['san-andres'].has('camisa suelta') && v['san-andres'].has('vestido ligero'));
  assert.ok(!v['san-andres'].has('jean') && !v['san-andres'].has('saco') && !v['san-andres'].has('botas'));
  assert.ok(v.bogota.has('jean') && v.bogota.has('saco') && v.bogota.has('chaqueta') && v.bogota.has('bufanda') && v.bogota.has('morral'));
  assert.ok(v.medellin.has('polo') && v.medellin.has('camiseta deportiva') && v.medellin.has('chaqueta ligera') && !v.medellin.has('saco') && !v.medellin.has('bufanda'));
  assert.ok(v['costa-caribe'].has('camisa estampada') && v['costa-caribe'].has('bermuda') && v['costa-caribe'].has('vestido suelto') && v['costa-caribe'].has('gorra'));
  assert.ok(v['eje-cafetero'].has('botas') && v['eje-cafetero'].has('saco') && v['eje-cafetero'].has('camisa de trabajo') && !v['eje-cafetero'].has('chaqueta'));
  for (const l of LUGARES) {
    // Sin lluvia no hay ropa de lluvia, y toda prenda de paseo viene del catálogo del lugar.
    assert.ok(!v[l].has('impermeable') && !v[l].has('paraguas'), l);
    for (const p of v[l]) assert.ok(catalogoDe(l).has(p), `${l}: ${p}`);
  }
});
function prendasDePaseo(lugar) {
  return ROPA[lugar].pasear.flatMap((t) => [t.arriba, t.abajo, t.calzado, t.encima, ...t.accesorios]).filter(Boolean);
}

test('la lluvia cambia la ropa según el lugar y retira la de playa', () => {
  for (const r of ropaDe(lluvioso('bogota'))) assert.equal(r.encima, 'impermeable');
  for (const r of ropaDe(lluvioso('eje-cafetero'))) assert.equal(r.encima, 'impermeable');
  for (const r of ropaDe(lluvioso('medellin'))) assert.equal(r.encima, 'chaqueta ligera');
  for (const r of ropaDe(seco('bogota'))) assert.ok(r.encima === 'saco' || r.encima === 'chaqueta');
  for (const r of ropaDe(seco('eje-cafetero'))) assert.equal(r.encima, 'saco');
  for (const l of LUGARES) assert.ok(ropaDe(lluvioso(l)).some((r) => r.accesorios.includes('paraguas')), l);
  // En el caribe la lluvia no pone chaqueta: solo paraguas.
  for (const l of ['san-andres', 'costa-caribe'])
    for (const r of ropaDe(lluvioso(l))) assert.equal(r.encima, null);
  // Bajo la lluvia la ropa de trabajo sigue siendo de trabajo.
  for (const r of ropaDe(lluvioso('bogota', { actividad: 'trabajar' }), 100)) assert.equal(r.uso, 'trabajo');
});

test('ropa de playa solo cerca de la playa, en la costa, sin lluvia y para bañarse', () => {
  const distancias = [0, 30, CERCA_DE_PLAYA - 1, CERCA_DE_PLAYA, CERCA_DE_PLAYA + 1, 400, Infinity];
  let casos = 0;
  for (const lugar of LUGARES)
    for (const actividad of ACTIVIDADES)
      for (const lluvia of [0, 0.1, LLUVIA, 0.7])
        for (const playa of distancias)
          for (let i = 0; i < 6; i++) {
            const r = vestir(persona(9, i), { lugar, actividad, lluvia, playa }).ropa;
            const esperado = ['san-andres', 'costa-caribe'].includes(lugar) && actividad === 'playa' && playa <= CERCA_DE_PLAYA && lluvia < LLUVIA;
            const bano = prendas(r).some((p) => p === 'banador' || p === 'vestido de baño');
            assert.equal(r.uso === 'playa', esperado, `${lugar} ${actividad} lluvia ${lluvia} playa ${playa}`);
            assert.equal(bano, esperado, `${lugar} ${actividad} lluvia ${lluvia} playa ${playa}`);
            casos++;
          }
  assert.equal(casos, LUGARES.length * ACTIVIDADES.length * 4 * distancias.length * 6);
  assert.ok(PLAYA.every((t) => t.calzado === 'chanclas' || t.calzado === 'sandalias'));
});

test('la actividad cambia la ropa', () => {
  for (const l of LUGARES) {
    const gente = (actividad) => ropaDe(seco(l, { actividad }), 100, 6);
    for (const r of gente('trabajar')) {
      assert.equal(r.uso, 'trabajo');
      assert.ok(!['chanclas', 'sandalias'].includes(r.calzado), `${l}: ${r.calzado}`);
      assert.ok(prendas(r).some((p) => ['camisa de trabajo', 'overol', 'delantal'].includes(p)), `${l}: sin ropa de trabajo`);
    }
    for (const r of gente('estudiar')) assert.ok(r.accesorios.includes('morral'), l);
    for (const r of gente('deporte')) {
      assert.equal(r.arriba.prenda, 'camiseta deportiva', l);
      assert.equal(r.calzado, 'tenis', l);
      assert.equal(r.uso, 'deporte');
    }
    for (const r of gente('baile')) {
      assert.equal(r.uso, 'baile');
      assert.ok(r.accesorios.every((a) => !['gorra', 'sombrero', 'gafas de sol', 'morral', 'delantal'].includes(a)), l);
    }
    for (const r of gente('pasear')) assert.equal(r.uso, 'ciudad');
  }
});

test('las variantes de una persona cubren combinaciones distintas de ropa', () => {
  const contextos = [
    seco('bogota'),
    seco('san-andres', { actividad: 'playa', playa: 5 }),
    lluvioso('medellin', { actividad: 'trabajar' }),
    seco('eje-cafetero', { actividad: 'baile' }),
    seco('bogota', { actividad: 'playa', playa: 5 }),
  ];
  for (const c of contextos) {
    const p = persona(2, 2);
    const n = combinaciones(c);
    assert.ok(n >= SEGUIDAS, c.lugar);
    const claves = new Set(Array.from({ length: n }, (_, k) => clave(vestir(p, c, k))));
    assert.equal(claves.size, n, `${c.lugar} ${c.actividad}`);
    assert.deepEqual(identidad(vestir(p, c, n - 1)), identidad(p));
    // Cada color de la paleta aparece en las variantes.
    const colores = new Set(Array.from({ length: n }, (_, k) => vestir(p, c, k).ropa.arriba?.color).filter(Boolean));
    assert.deepEqual(colores, new Set(COLORES));
  }
});

test('sin azar ni reloj, y sin raya larga', () => {
  for (const archivo of ['catalogo.js', 'model.js']) {
    const texto = readFileSync(new URL(`../src/vestuario/${archivo}`, import.meta.url), 'utf8');
    assert.doesNotMatch(texto, /Math\.random|Date\.now|new Date|performance\.now|crypto\.|setTimeout/);
    assert.ok(!texto.includes('\u2014') && !texto.includes('\u2013'), archivo);
  }
});

test('contextos imposibles: lugar desconocido se rechaza, lo demás se ajusta', () => {
  const p = persona(0, 0);
  assert.throws(() => vestir(p, { lugar: 'cartagena' }), /lugar/);
  assert.throws(() => vestir(p, {}), /lugar/);
  assert.deepEqual(vestir(p, { lugar: 'bogota', actividad: 'volar' }).ropa, vestir(p, seco('bogota')).ropa);
  assert.deepEqual(vestir(p, { lugar: 'bogota' }).ropa, vestir(p, seco('bogota')).ropa);
  assert.deepEqual(vestir(p, { lugar: 'bogota', lluvia: 7 }).ropa, vestir(p, lluvioso('bogota')).ropa);
  assert.deepEqual(vestir(p, { lugar: 'bogota', lluvia: true }).ropa, vestir(p, lluvioso('bogota')).ropa);
  assert.deepEqual(vestir(p, { lugar: 'bogota', lluvia: -1 }).ropa, vestir(p, seco('bogota')).ropa);
});
