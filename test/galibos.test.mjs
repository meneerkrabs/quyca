import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { cabecera, terreno, vias } from '../scripts/galibos/tesela.mjs';
import { leerQV1, cruces } from '../scripts/galibos/qv1.mjs';
import { clasificar, evidenciaOsm, REGLAS, CLASES, PEATONAL } from '../scripts/galibos/clasificar.mjs';
import { SUMAS, sha256 } from '../scripts/galibos/fuentes.mjs';

// --- codificadores mínimos para las pruebas ---

function varint(v) {
  const out = [];
  while (v > 127) { out.push(128 | (v & 127)); v >>>= 7; }
  out.push(v);
  return out;
}
const zigzag = d => (d >= 0 ? 2 * d : -2 * d - 1);

// QV1: firma, suma de la tesela de origen, número de vías y deltas por vía.
function codificarQV1(fuente, ways) {
  const bytes = [81, 86, 49, 0, ...Buffer.from(fuente, 'hex')];
  bytes.push(...varint(ways.length));
  for (const w of ways) {
    bytes.push(...varint((w.bridge ? 5 : 0) | (w.tunnel ? 6 : 0)));
    bytes.push(...varint(w.points.length));
    let sPrev = 0, hPrev = 0;
    for (const [s, h] of w.points) {
      const a = Math.round(s * 1000), z = Math.round(h * 1000), dh = z - hPrev;
      bytes.push(...varint(a - sPrev), ...varint(zigzag(dh)));
      sPrev = a; hPrev = z;
    }
  }
  return Uint8Array.from(bytes).buffer;
}

// QTS1: cabecera de 104 bytes y ocho secciones con deflate (zlib).
function codificarQTS1({ ix, iz, flags = 0, alturas, nombres = [], roads = [] }) {
  const SEC = 8;
  const buf = Buffer.alloc(104);
  buf.write('QTS1', 0, 'latin1');
  buf.writeUInt16LE(2, 4); buf.writeUInt16LE(100, 6);
  buf.writeInt32LE(ix, 8); buf.writeInt32LE(iz, 12);
  buf.writeUInt16LE(360, 16); buf.writeUInt16LE(360, 18);
  const X0 = (ix + 819) * 1105859 / 100, Z0 = (134 - iz) * 1111951 / 100;
  buf.writeInt32LE(Math.round(X0 * 100), 20); buf.writeInt32LE(Math.round(Z0 * 100), 24);
  buf.writeUInt32LE(0, 28); buf.writeUInt8(flags, 32);
  const secciones = Array.from({ length: SEC }, () => Buffer.alloc(0));
  // sección 0: alturas
  const n = 361 * 361;
  const crudo0 = Buffer.alloc(4 + 2 * n);
  const base = alturas?.base ?? 1000;
  crudo0.writeInt32LE(base, 0);
  for (let i = 0; i < n; i++) crudo0.writeUInt16LE(alturas?.muestra ?? 5, 4 + 2 * i);
  secciones[0] = crudo0;
  // sección 1: nombres
  const nb = [];
  for (const s of nombres) {
    const b = Buffer.from(s, 'utf8');
    const l = Buffer.alloc(2); l.writeUInt16LE(b.length, 0);
    nb.push(l, b);
  }
  secciones[1] = Buffer.concat(nb.length ? nb : [Buffer.alloc(0)]);
  // sección 2: vías
  const ax = Math.round(X0 * 10), az = Math.round(Z0 * 10);
  const TIPOS = 'trunk primary secondary tertiary unclassified residential living_street service track pedestrian footway path cycleway steps runway taxiway'.split(' ');
  const SUELOS = ' asphalt paved unpaved gravel concrete dirt compacted paving_stones cobblestone ground sand grass metal wood sett concrete:plates'.split(' ');
  const rb = [];
  const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v, 0); return b; };
  const u16 = v => { const b = Buffer.alloc(2); b.writeUInt16LE(v, 0); return b; };
  const i32 = v => { const b = Buffer.alloc(4); b.writeInt32LE(v, 0); return b; };
  rb.push(u32(roads.length));
  for (const r of roads) {
    const id = Buffer.alloc(8); id.writeBigUInt64LE(BigInt(r.id), 0);
    rb.push(id, Buffer.from([TIPOS.indexOf(r.kind), Math.round(r.width * 2), r.sentido ?? 0, r.flags ?? 0, SUELOS.indexOf(r.surface ?? 'asphalt')]), u16(r.nameIndex ?? 0), u16(r.line.length));
  }
  for (const r of roads) {
    let pa = 0, pc = 0;
    for (const [x, z] of r.line) {
      const a = Math.round(x * 10) - ax, c = Math.round(z * 10) - az;
      rb.push(Buffer.from(varint(zigzag(a - pa))), Buffer.from(varint(zigzag(c - pc))));
      pa = a; pc = c;
    }
  }
  secciones[2] = Buffer.concat(rb);
  const comprimidas = secciones.map(s => deflateSync(s));
  for (let i = 0; i < SEC; i++) {
    buf.writeUInt32LE(secciones[i].length, 40 + 8 * i);
    buf.writeUInt32LE(comprimidas[i].length, 40 + 8 * i + 4);
  }
  const salida = Buffer.concat([buf, ...comprimidas]);
  return salida.buffer.slice(salida.byteOffset, salida.byteOffset + salida.byteLength);
}

const ipv4fake = 'f'.repeat(64);

test('Lector QV1: reconstruye cotas y rechaza firmas o sumas ajenas', () => {
  const roads = [
    { bridge: false, tunnel: false, line: [[0, 0], [18, 0]] },
    { bridge: true, tunnel: false, line: [[0, -20], [0, -2]] },
  ];
  // Muestreo de 18 m: la primera vía tiene 2 puntos (s 0 y 18) y la segunda 2 (s 0 y 18).
  const buffer = codificarQV1(ipv4fake, [
    { points: [[0, 10], [18, 11]] },
    { bridge: true, points: [[0, 20], [18, 21]] },
  ]);
  const perfiles = leerQV1(buffer, ipv4fake, roads);
  assert.deepEqual([...perfiles[0].cotas], [10, 11]);
  assert.deepEqual([...perfiles[1].cotas], [20, 21]);
  assert.deepEqual(perfiles[1].line, [[0, -20], [0, -2]]);
  assert.throws(() => leerQV1(buffer, 'e'.repeat(64), roads), /Rasante inválida/);
  assert.throws(() => leerQV1(buffer, ipv4fake, [roads[0]]), /Rasante inválida/);
  assert.throws(() => leerQV1(Uint8Array.from([1, 2, 3]).buffer, ipv4fake, roads));
  assert.throws(() => leerQV1(codificarQV1(ipv4fake, [{ points: [[0, 10], [18, 11]] }]), ipv4fake, roads), /Rasante inválida/);
});

test('Lector QTS1: lee alturas y la sección 2 de vías con su identificador', async () => {
  const qts = codificarQTS1({
    ix: -819, iz: 134,
    nombres: ['Calle Prueba'],
    alturas: { base: 1000, muestra: 5 },
    roads: [{ id: 123456789, kind: 'trunk', width: 9, sentido: 1, flags: 1, surface: 'asphalt', nameIndex: 0, line: [[10, 20], [40, 20]] }],
  });
  const t = cabecera(qts);
  assert.equal(t.X0, 0); assert.equal(t.Z0, 0);
  const capa = await terreno(qts);
  assert.equal(capa.height(50, 50), 100.5);
  assert.equal(capa.distancia(50, 50), Infinity);
  const lista = await vias(qts);
  assert.equal(lista.length, 1);
  assert.equal(String(lista[0].id), '123456789');
  assert.equal(lista[0].kind, 'trunk');
  assert.equal(lista[0].width, 9);
  assert.equal(lista[0].name, 'Calle Prueba');
  assert.equal(lista[0].bridge, true);
  assert.equal(lista[0].tunnel, false);
  assert.deepEqual(lista[0].line, [[10, 20], [40, 20]]);
});

test('Cruces: misma detección que quyca-vias con umbral de extremos y anchos', () => {
  const base = () => [
    { id: 1, kind: 'trunk', width: 9, bridge: false, tunnel: false, line: [[0, 0], [100, 0]] },
    { id: 2, kind: 'footway', width: 2, bridge: true, tunnel: false, line: [[50, -30], [50, 30]] },
  ];
  const perfiles = (roads, cotas) => roads.map((r, i) => ({ line: r.line, cotas: Float64Array.from(cotas[i]), flags: 0 }));
  let roads = base();
  let lista = cruces(roads, perfiles(roads, [[10, 10], [20, 20]]));
  assert.equal(lista.length, 1);
  assert.ok(Math.abs(lista[0].holgura - 10) < 1e-9);
  assert.ok(Math.abs(lista[0].x - 50) < 1e-9 && Math.abs(lista[0].z) < 1e-9);
  assert.ok(Math.abs(lista[0].angulo - 90) < 1e-9);
  assert.ok(Math.abs(lista[0].s - 30) < 1e-9 && Math.abs(lista[0].largo - 60) < 1e-9);
  assert.ok(Math.abs(lista[0].sInf - 50) < 1e-9 && Math.abs(lista[0].largoInf - 100) < 1e-9);

  // Cruce a menos de 4 m del extremo: no se registra.
  roads = base();
  roads[1].line = [[50, -2], [50, 30]];
  assert.equal(cruces(roads, perfiles(roads, [[10, 10], [20, 20]])).length, 0);
  // Vía inferior estrecha o en túnel: fuera del índice.
  roads = base(); roads[0].width = 2.5;
  assert.equal(cruces(roads, perfiles(roads, [[10, 10], [20, 20]])).length, 0);
  roads = base(); roads[0].tunnel = true;
  assert.equal(cruces(roads, perfiles(roads, [[10, 10], [20, 20]])).length, 0);
  // Puente sobre puente: no cuenta.
  roads = base(); roads[0].bridge = true;
  assert.equal(cruces(roads, perfiles(roads, [[10, 10], [20, 20]])).length, 0);
  // Túnel: la holgura es la cobertura hacia arriba.
  roads = base(); roads[1] = { id: 3, kind: 'service', width: 4, bridge: false, tunnel: true, line: [[50, -30], [50, 30]] };
  lista = cruces(roads, perfiles(roads, [[10, 10], [4, 4]]));
  assert.equal(lista.length, 1);
  assert.ok(Math.abs(lista[0].holgura - 6) < 1e-9);
  assert.equal(lista[0].tunel, true);
  // Cruce en aspa a 45 grados. La celda mide 32 m: si la obra atraviesa varias celdas
  // que contienen el mismo segmento inferior, el mismo cruce se registra una vez por celda.
  roads = base();
  roads[1].line = [[10, -10], [90, 70]];
  lista = cruces(roads, perfiles(roads, [[10, 10], [20, 20]]));
  assert.equal(lista.length, 3);
  for (const c of lista) {
    assert.ok(Math.abs(c.x - 20) < 1e-9 && Math.abs(c.z) < 1e-9);
    assert.ok(Math.abs(c.angulo - 45) < 1e-6);
  }
  // Mismo vértice: la detección registra dos veces el mismo cruce (por eso hay copias).
  roads = base(); roads[0].line = [[0, 0], [50, 0], [100, 0]];
  lista = cruces(roads, perfiles(roads, [[10, 10, 10], [20, 20]]));
  assert.equal(lista.length, 2);
  assert.ok(Math.abs(lista[0].x - lista[1].x) < 1e-9 && Math.abs(lista[0].sInf - lista[1].sInf) < 1e-9);
});

// --- clasificación ---

function registro(over = {}) {
  const r = {
    registro: 0, tesela: '-741_46', lat: 4.6, lon: -74.1, x: 0, z: 0, tunel: false,
    obra: { id: '10', tipo: 'footway', nombre: null, ancho: 2, largo: 40, posicion: 20, extremo: 20, angulo: 80 },
    inferior: { id: '20', tipo: 'trunk', nombre: 'Vía', ancho: 9, largo: 200, posicion: 100, extremo: 100 },
    holgura: 5,
    cota_obra: 100, cota_inferior: 95, dem: 95,
    osm: { obra: { bridge: 'yes' }, inferior: { highway: 'trunk' }, rutas_bus: [], nodos_obra: 3, nodos_inferior: 3, nodos_compartidos: 0, nodos_obra_en_inferior: 0, compartido_m: null },
    ...over,
  };
  r.osm = { ...r.osm, ...(over.osm ?? {}) };
  return r;
}
const conOsm = (over, osm) => registro({ ...over, osm: { ...registro().osm, ...osm } });

test('Clasificación: puentes frente a la referencia de la vía inferior', () => {
  let c = clasificar(registro({ holgura: 4.52 }));
  assert.equal(c.clase, 'sin_problema'); assert.equal(c.regla, 'cumple_referencia');
  c = clasificar(registro({ holgura: 4.6 - 0.2 }));
  assert.equal(c.clase, 'galibo_bajo'); assert.equal(c.regla, 'bajo_referencia'); assert.equal(c.severidad, 'bajo_referencia');
  c = clasificar(registro({ holgura: 2.9 }));
  assert.equal(c.severidad, 'aprieta_bus');
  c = clasificar(registro({ holgura: 2.5 }));
  assert.equal(c.severidad, 'bloquea_bus'); assert.match(c.motivo, /no pasa/);
  // maxheight publicado manda por debajo de 4,5 m.
  c = clasificar(conOsm({ holgura: 3.6 }, { inferior: { highway: 'residential', maxheight: '3.5' } }));
  assert.equal(c.clase, 'sin_problema'); assert.equal(c.referencia, 3.5);
  // Falta pequeña sin maxheight: certeza media, no alta.
  c = clasificar(registro({ holgura: 4.4 }));
  assert.equal(c.clase, 'galibo_bajo'); assert.equal(c.certeza, 'media');
  // Vía inferior peatonal: referencia 2,5 m y bloqueo peatonal por debajo de 2,0 m.
  c = clasificar(registro({ obra: { ...registro().obra, tipo: 'steps' }, inferior: { ...registro().inferior, tipo: 'pedestrian' }, holgura: 5.2 }));
  assert.equal(c.clase, 'sin_problema'); assert.equal(c.referencia, 2.5);
  c = clasificar(registro({ obra: { ...registro().obra, tipo: 'steps' }, inferior: { ...registro().inferior, tipo: 'pedestrian' }, holgura: 1.5 }));
  assert.equal(c.severidad, 'bloquea_peaton');
  // Ambas peatonales con nodo compartido y altura suficiente: no hay vehículo afectado.
  c = clasificar(conOsm({ obra: { ...registro().obra, tipo: 'steps' }, inferior: { ...registro().inferior, tipo: 'pedestrian' }, holgura: 5.2 }, { nodos_compartidos: 1, compartido_m: 0 }));
  assert.equal(c.clase, 'sin_problema');
});

test('Clasificación: topología y trazado de OSM producen error_de_datos', () => {
  let c = clasificar(conOsm({}, { nodos_compartidos: 1, compartido_m: 0.1, nodos_obra_en_inferior: 1 }));
  assert.equal(c.clase, 'error_de_datos'); assert.equal(c.regla, 'nodo_comun_en_cruce'); assert.equal(c.certeza, 'alta');
  c = clasificar(conOsm({}, { nodos_obra: 2, nodos_obra_en_inferior: 2, compartido_m: 9.4 }));
  assert.equal(c.clase, 'error_de_datos'); assert.equal(c.regla, 'atajo_entre_nodos');
  c = clasificar(registro({ obra: { ...registro().obra, angulo: 2 } }));
  assert.equal(c.clase, 'error_de_datos'); assert.equal(c.regla, 'trazado_paralelo');
  // Nodo compartido lejos del cruce y trazado transversal: cruce normal.
  c = clasificar(conOsm({}, { nodos_compartidos: 1, compartido_m: 13.7 }));
  assert.equal(c.clase, 'sin_problema');
});

test('Clasificación: túneles por cobertura y relieve', () => {
  const tunel = (over, osm = {}) => registro({ tunel: true, obra: { ...registro().obra, tipo: 'footway' }, holgura: 6.2, cota_obra: 100, dem: 106.5, ...over, osm: { ...registro().osm, ...osm } });
  let c = clasificar(tunel({}, { obra: { tunnel: 'yes', layer: '-1' } }));
  assert.equal(c.clase, 'sin_problema'); assert.equal(c.regla, 'cobertura_suficiente');
  c = clasificar(tunel({ holgura: -1.32 }));
  assert.equal(c.clase, 'galibo_bajo'); assert.equal(c.regla, 'tunel_sobre_superficie'); assert.equal(c.severidad, 'invertido');
  // Cobertura corta pero el relieve queda por encima de la bóveda: enterrado.
  c = clasificar(tunel({ holgura: 2, dem: 121 }));
  assert.equal(c.clase, 'sin_problema'); assert.equal(c.regla, 'boveda_bajo_dem'); assert.equal(c.certeza, 'media');
  // Cobertura corta y relieve por debajo de la bóveda: la bóveda sobresale.
  c = clasificar(tunel({ holgura: 3, dem: 101 }));
  assert.equal(c.clase, 'galibo_bajo'); assert.equal(c.regla, 'cobertura_insuficiente'); assert.equal(c.severidad, 'boveda_expuesta'); assert.equal(c.certeza, 'media');
});

test('Evidencia OSM: nodos compartidos y rutas de bus', () => {
  const osm = {
    vias: {
      10: { tags: { highway: 'cycleway', bridge: 'yes', layer: '1' }, nodos: [1, 2, 3] },
      20: { tags: { highway: 'trunk', name: 'Vía', maxheight: '4,5' }, nodos: [4, 2, 5] },
    },
    nodos: { 1: [-74.1, 4.6], 2: [-74.1, 4.6001], 3: [-74.09, 4.6], 4: [-74.2, 4.6], 5: [-74.0, 4.6] },
    rutas_bus: { 20: [{ ref: 'D214' }, { ref: '5-1' }, { ref: 'D214' }] },
  };
  const ev = evidenciaOsm({ registro: 0, lat: 4.6, lon: -74.1, obra: { id: '10' }, inferior: { id: '20' } }, osm);
  assert.equal(ev.nodos_compartidos, 1);
  assert.equal(ev.nodos_obra_en_inferior, 1);
  assert.ok(ev.compartido_m > 9 && ev.compartido_m < 12);
  assert.deepEqual(ev.rutas_bus, ['D214', '5-1']);
  assert.equal(ev.inferior.maxheight, '4,5');
  assert.throws(() => evidenciaOsm({ registro: 1, lat: 0, lon: 0, obra: { id: '99' }, inferior: { id: '20' } }, osm), /ausente/);
});

// --- informe publicado ---

const carpeta = new globalThis.URL('../scripts/galibos/', import.meta.url);
const leer = n => readFileSync(new globalThis.URL(n, carpeta), 'utf8');

test('Informe: cubre los 416 registros publicados sin duplicados ni faltas', () => {
  const lista = JSON.parse(leer('galibos-v1.json'));
  assert.equal(lista.length, 416);
  const inf = JSON.parse(leer('informe-galibos.json'));
  assert.deepEqual(CLASES, ['galibo_bajo', 'error_de_datos', 'sin_problema']);
  assert.ok(typeof inf.bron === 'string' && inf.bron.includes('OpenStreetMap'));
  assert.ok(typeof inf.licentie === 'string' && inf.licentie.includes('ODbL'));
  assert.equal(sha256(leer('galibos-v1.json')), SUMAS.galibos);
  assert.equal(inf.sumas.galibos_json, SUMAS.galibos);
  assert.equal(inf.sumas.osm_pbf_sha256, inf.sumas.osm_pbf_esperado);
  assert.equal(inf.registros.length, 416);
  assert.equal(inf.resumen.total, 416);
  assert.deepEqual(inf.registros.map(r => r.registro), Array.from({ length: 416 }, (_, i) => i));
  const cuentas = Object.fromEntries(CLASES.map(c => [c, inf.registros.filter(r => r.clase === c).length]));
  assert.deepEqual(inf.resumen.clases, cuentas);
  assert.equal(CLASES.reduce((a, c) => a + cuentas[c], 0), 416);
  for (const r of inf.registros) {
    const g = lista[r.registro];
    assert.equal(r.tesela, g[0]);
    assert.ok(Math.abs(r.x - g[1]) < 0.01 && Math.abs(r.z - g[2]) < 0.01);
    assert.ok(Math.abs(r.holgura - g[3]) < 0.001, `holgura ${r.registro}`);
    assert.ok(r.diferencia !== undefined && Math.abs(r.diferencia) <= 0.003);
    assert.ok(CLASES.includes(r.clase), `clase ${r.registro}`);
    assert.ok(['alta', 'media'].includes(r.certeza), `certeza ${r.registro}`);
    assert.ok(r.motivo && r.motivo.length > 30, `motivo ${r.registro}`);
    assert.equal(r.cruce, `${r.obra.id}|${r.inferior.id}|${r.x}|${r.z}`);
    assert.ok(r.grupo <= r.registro);
    assert.equal(inf.registros[r.grupo].cruce, r.cruce);
    if (r.clase === 'sin_problema' || r.clase === 'error_de_datos') assert.equal(r.severidad, 'sin_efecto');
    if (r.clase === 'galibo_bajo') assert.notEqual(r.severidad, 'sin_efecto');
    assert.ok(r.lat > 1 && r.lat < 11.5 && r.lon > -77.5 && r.lon < -72.2);
    assert.ok(PEATONAL.has(r.obra.tipo) || typeof r.obra.tipo === 'string');
  }
  // Los registros del mismo cruce comparten clase, regla y motivo.
  for (const r of inf.registros) {
    const p = inf.registros[r.grupo];
    assert.equal(r.clase, p.clase); assert.equal(r.regla, p.regla); assert.equal(r.motivo, p.motivo);
  }
  assert.equal(inf.reconstruccion.sin_cruce, 0);
  assert.equal(inf.reconstruccion.reconstruidos, 416);
  assert.ok(inf.reconstruccion.diferencia_maxima_m <= 0.003);
  assert.equal(inf.reconstruccion.cruces_distintos, new Set(inf.registros.map(r => r.cruce)).size);
});

test('Informe: el texto en español explica las cifras y no usa raya larga', () => {
  const md = leer('informe-galibos.md');
  const inf = JSON.parse(leer('informe-galibos.json'));
  assert.ok(!md.includes('\u2014'), 'raya larga');
  assert.ok(!leer('informe-galibos.json').includes('\u2014'), 'raya larga en JSON');
  for (const c of CLASES) assert.ok(md.includes(`| \`${c}\` | ${inf.resumen.clases[c]} |`), `tabla ${c}`);
  const completa = md.split('## Tabla completa')[1] ?? '';
  assert.equal((completa.match(/^\| \d+ \| /gm) ?? []).length, 416, 'filas de la tabla completa');
  assert.ok(md.includes('OpenStreetMap contributors'));
  assert.ok(md.includes('ODbL 1.0'));
  assert.ok(md.includes('Copernicus'));
  assert.ok(md.includes('Limitaciones'));
  assert.ok(md.includes('--pbf'));
  assert.ok(md.includes('hipótesis del juego'));
  assert.ok(md.includes('107 y 375'));
  assert.ok(md.includes('no una medición de campo'));
  const prohibidas = ['data' + 'fout', 'geen' + '_probleem', 'geen' + ' probleem'];
  assert.ok(prohibidas.every(t => !md.includes(t)));
  const json = leer('informe-galibos.json');
  assert.ok(prohibidas.every(t => !json.includes(t)));
  assert.equal(inf.registros.filter(r => r.clase === 'error_de_datos' && r.regla === 'nodo_comun_en_cruce').length, inf.resumen.reglas.nodo_comun_en_cruce);
});
