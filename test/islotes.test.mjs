import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const guion = fileURLToPath(new URL('../scripts/islotes/contar.py', import.meta.url));
// La prueba del PBF necesita un intérprete con pyosmium; se indica con QUYCA_PYTHON.
// Sin la variable se usa el python3 del PATH y esa prueba se omite de forma explícita.
const python = process.env.QUYCA_PYTHON || 'python3';

// La entrada sintética nunca reclama la fuente real: fecha y SHA de prueba, archivo fijo.
const ARCHIVO_PRUEBA = 'prueba.osm.pbf';
const fecha = '2001-02-03T04:05:06Z';
const sha = 'b'.repeat(64);
const cabecera = { timestamp: fecha, sha256: sha };

function ejecutar(entrada) {
  const r = spawnSync(python, [guion, '--entrada-json'], {
    input: typeof entrada === 'string' ? entrada : JSON.stringify(entrada),
    encoding: 'utf8',
    timeout: 20000,
  });
  assert.equal(r.error, undefined, String(r.error));
  return r;
}

function informe(entrada) {
  const r = ejecutar(entrada);
  assert.equal(r.status, 0, r.stderr);
  return { texto: r.stdout, datos: JSON.parse(r.stdout) };
}

// Rechazo sin salida estándar, con el patrón esperado y sin repetir ningún valor recibido.
function rechazo(entrada, patron, ...valores) {
  const r = ejecutar(entrada);
  assert.notEqual(r.status, 0, r.stdout);
  assert.equal(r.stdout.trim(), '');
  assert.match(r.stderr, patron);
  for (const valor of valores) {
    if (valor !== undefined && valor !== null && valor !== '') {
      assert.equal(r.stderr.includes(String(valor)), false, String(valor));
    }
  }
  return r;
}

const elemento = (tipo, tags, extra = {}) => ({
  tipo,
  tags,
  id: 987654321,
  lat: 12.345678,
  lon: -81.987654,
  ...extra,
});

const secreto = 'Isla Secreta del Test';
const secretoIslote = 'Islote Secreto del Test';

const elementos = [
  elemento('nodo', { place: 'island', name: secreto }),
  elemento('nodo', { place: 'island', name: '' }),
  elemento('nodo', { place: 'island', 'name:en': 'Hidden' }),
  elemento('nodo', { place: 'island' }),
  elemento('via', { place: 'island', name: secreto }, { nodos: [1, 2, 3] }),
  elemento('via', { place: 'island', 'name:es': 'Oculto' }, { nodos: [4, 5, 4, 5] }),
  elemento('via', { place: 'island', name: secreto }, { nodos: [1, 2, 3, 1] }),
  elemento('via', { place: 'island' }, { nodos: [9, 8, 7, 9] }),
  elemento('relacion', { type: 'multipolygon', place: 'island', name: secreto }),
  elemento('relacion', { type: 'multipolygon', place: 'island' }),
  elemento('relacion', { type: 'boundary', place: 'island', name: secreto }),
  elemento('relacion', { place: 'island', name: secreto }),
  elemento('nodo', { place: 'islet', name: secretoIslote }),
  elemento('nodo', { place: 'islet', 'name:es': 'Oculto' }),
  elemento('via', { place: 'islet' }, { nodos: [10, 11] }),
  elemento('via', { place: 'islet', name: secretoIslote }, { nodos: [20, 21, 22, 20] }),
  elemento('relacion', { type: 'multipolygon', place: 'islet', name: secretoIslote }),
  elemento('relacion', { type: 'multipolygon', place: 'islet' }),
  elemento('nodo', { place: 'city', name: secreto }),
];

const cero = { total: 0, con_nombre: 0, sin_nombre: 0 };
const recuentosEsperados = {
  island: {
    nodo: { total: 4, con_nombre: 2, sin_nombre: 2 },
    via_abierta: { total: 2, con_nombre: 1, sin_nombre: 1 },
    via_cerrada: { total: 2, con_nombre: 1, sin_nombre: 1 },
    relacion_multipoligono: { total: 2, con_nombre: 1, sin_nombre: 1 },
  },
  islet: {
    nodo: { total: 2, con_nombre: 1, sin_nombre: 1 },
    via_abierta: { total: 1, con_nombre: 0, sin_nombre: 1 },
    via_cerrada: { total: 1, con_nombre: 1, sin_nombre: 0 },
    relacion_multipoligono: { total: 2, con_nombre: 1, sin_nombre: 1 },
  },
};

const totalEsperado = {
  nodo: { total: 6, con_nombre: 3, sin_nombre: 3 },
  via_abierta: { total: 3, con_nombre: 1, sin_nombre: 2 },
  via_cerrada: { total: 3, con_nombre: 2, sin_nombre: 1 },
  relacion_multipoligono: { total: 4, con_nombre: 2, sin_nombre: 2 },
  general: { total: 16, con_nombre: 8, sin_nombre: 8 },
};

function claves(valor, salida = []) {
  if (Array.isArray(valor)) {
    for (const v of valor) claves(v, salida);
  } else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      salida.push(k);
      claves(v, salida);
    }
  }
  return salida;
}

// Doble controlado de PBF: elementos sintéticos escritos con pyosmium en un directorio temporal.
// Cubre la ruta real (cabecera, SHA del archivo, fuente y licencia) sin tocar un extracto.
const PY_DOBLE = `
import sys
from datetime import datetime, timezone
import osmium

ruta, fecha = sys.argv[1], sys.argv[2]
ts = datetime(2001, 2, 3, 4, 5, 6, tzinfo=timezone.utc)
cabecera = osmium.io.Header()
cabecera.set("osmosis_replication_timestamp", fecha)
comun = dict(version=1, visible=True, changeset=1, timestamp=ts, uid=1, user="")
w = osmium.SimpleWriter(ruta, header=cabecera)
w.add_node(osmium.osm.mutable.Node(id=11, location=(-74.1, 4.5), tags={"place": "island", "name": "Isla Opaca"}, **comun))
w.add_node(osmium.osm.mutable.Node(id=12, location=(-74.2, 4.6), tags={"place": "island"}, **comun))
w.add_node(osmium.osm.mutable.Node(id=13, location=(-74.3, 4.7), tags={}, **comun))
w.add_node(osmium.osm.mutable.Node(id=14, location=(-74.4, 4.8), tags={"place": "island", "name:es": "Oculto"}, **comun))
w.add_way(osmium.osm.mutable.Way(id=21, nodes=[13, 14, 13], tags={"place": "islet", "name": "Islote Opaco"}, **comun))
w.add_way(osmium.osm.mutable.Way(id=22, nodes=[13, 14], tags={"place": "islet"}, **comun))
w.add_way(osmium.osm.mutable.Way(id=23, nodes=[13, 14, 13], tags={"place": "island"}, **comun))
w.add_relation(osmium.osm.mutable.Relation(id=31, members=[("w", 21, "outer")], tags={"type": "multipolygon", "place": "island", "name": "Isla Opaca"}, **comun))
w.add_relation(osmium.osm.mutable.Relation(id=32, members=[("w", 21, "outer")], tags={"type": "boundary", "place": "islet", "name": "Islote Opaco"}, **comun))
w.close()
`;

const recuentosDoble = {
  island: {
    nodo: { total: 3, con_nombre: 1, sin_nombre: 2 },
    via_abierta: { total: 0, con_nombre: 0, sin_nombre: 0 },
    via_cerrada: { total: 1, con_nombre: 0, sin_nombre: 1 },
    relacion_multipoligono: { total: 1, con_nombre: 1, sin_nombre: 0 },
  },
  islet: {
    nodo: { total: 0, con_nombre: 0, sin_nombre: 0 },
    via_abierta: { total: 1, con_nombre: 0, sin_nombre: 1 },
    via_cerrada: { total: 1, con_nombre: 1, sin_nombre: 0 },
    relacion_multipoligono: { total: 0, con_nombre: 0, sin_nombre: 0 },
  },
};

const totalDoble = {
  nodo: { total: 3, con_nombre: 1, sin_nombre: 2 },
  via_abierta: { total: 1, con_nombre: 0, sin_nombre: 1 },
  via_cerrada: { total: 2, con_nombre: 1, sin_nombre: 1 },
  relacion_multipoligono: { total: 1, con_nombre: 1, sin_nombre: 0 },
  general: { total: 7, con_nombre: 3, sin_nombre: 4 },
};

function temporal(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'quyca-islotes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Escribe el doble en un directorio temporal. Sin pyosmium devuelve la razón para omitir.
function doblePbf(t) {
  const dir = temporal(t);
  const ruta = path.join(dir, ARCHIVO_PRUEBA);
  const r = spawnSync(python, ['-', ruta, fecha], { input: PY_DOBLE, encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0 && /No module named ['"]osmium['"]/.test(r.stderr)) {
    return { omitir: 'El intérprete no tiene pyosmium; defina QUYCA_PYTHON para ejecutar la prueba del PBF' };
  }
  assert.equal(r.error, undefined, String(r.error));
  assert.equal(r.status, 0, r.stderr);
  return { ruta, dir };
}

test('agrega nodos, vías abiertas y cerradas y relaciones multipolígono por lugar y presencia de name', () => {
  const { datos } = informe({ cabecera, elementos });
  assert.deepEqual(datos.recuentos, recuentosEsperados);
  assert.deepEqual(datos.total, totalEsperado);
  for (const lugar of Object.values(datos.recuentos)) {
    for (const fila of Object.values(lugar)) {
      assert.equal(fila.con_nombre + fila.sin_nombre, fila.total);
    }
  }
  assert.equal(datos.total.general.total, 16);
  assert.equal(datos.total.general.con_nombre + datos.total.general.sin_nombre, datos.total.general.total);
});

test('solo publica cifras agregadas y metadatos: sin nombres, identificadores ni posiciones', () => {
  const { texto, datos } = informe({ cabecera, elementos });
  for (const prohibido of [secreto, secretoIslote, 'Hidden', 'Oculto', '987654321', '12.345678', '-81.987654']) {
    assert.equal(texto.includes(prohibido), false, prohibido);
  }
  const prohibidas = new Set(['name', 'nombre', 'id', 'lat', 'lon', 'posicion', 'limites', 'acceso']);
  for (const clave of claves(datos)) assert.equal(prohibidas.has(clave), false, clave);
  assert.equal(texto.includes('\u2014'), false);
});

test('--entrada-json marca la salida como sintética y no reclama la fuente Geofabrik ni su licencia', () => {
  const { texto, datos } = informe({ cabecera, elementos: [] });
  assert.equal(datos.sintetico, true);
  assert.equal(datos.fuente, 'sintetico');
  for (const clave of ['url_fuente', 'publicador', 'atribucion', 'url_atribucion', 'licencia', 'url_licencia']) {
    assert.equal(clave in datos, false, clave);
  }
  assert.doesNotMatch(texto, /geofabrik|OpenStreetMap|ODbL|GmbH/i);
  assert.equal(datos.conjunto, 'islotes');
  assert.equal(datos.ambito, 'Colombia');
  assert.equal(datos.archivo, ARCHIVO_PRUEBA);
  assert.equal(datos.fecha_pbf, fecha);
  assert.equal(datos.sha256, sha);
  for (const lugar of Object.values(datos.recuentos)) {
    for (const fila of Object.values(lugar)) assert.deepEqual(fila, cero);
  }
  assert.deepEqual(datos.total.general, cero);
});

test('--entrada-json no reenvía rutas ni texto del campo archivo: siempre informa prueba.osm.pbf', () => {
  for (const archivo of ['/ruta/local/SECRETO-ARCHIVO.osm.pbf', '../../SECRETO-ARCHIVO', 'SECRETO-ARCHIVO', '', 12345, null]) {
    const { texto, datos } = informe({ cabecera: { ...cabecera, archivo }, elementos: [] });
    assert.equal(datos.archivo, ARCHIVO_PRUEBA);
    assert.equal(texto.includes('SECRETO-ARCHIVO'), false, 'SECRETO-ARCHIVO');
    assert.equal(texto.includes('/ruta/local'), false, '/ruta/local');
  }
  const { datos } = informe({ cabecera: { timestamp: fecha, sha256: sha }, elementos: [] });
  assert.equal(datos.archivo, ARCHIVO_PRUEBA);
});

test('PBF: publica la fuente Geofabrik, la fecha de cabecera, el SHA del archivo y los recuentos del doble', (t) => {
  const doble = doblePbf(t);
  if (doble.omitir) return t.skip(doble.omitir);
  const r = spawnSync(python, [guion, doble.ruta], { encoding: 'utf8', timeout: 60000 });
  const ascii = spawnSync(python, [guion, doble.ruta], {
    encoding: 'utf8', timeout: 60000, env: { ...process.env, PYTHONIOENCODING: 'ascii' },
  });
  assert.equal(ascii.status, 0);
  assert.equal(ascii.stderr, '');
  assert.equal(ascii.stdout, r.stdout);
  assert.equal(r.error, undefined, String(r.error));
  assert.equal(r.status, 0, r.stderr);
  const datos = JSON.parse(r.stdout);
  assert.equal(datos.sintetico, false);
  assert.equal(datos.fuente, 'Geofabrik');
  assert.match(datos.url_fuente, /^https:\/\/download\.geofabrik\.de\/south-america\/colombia/);
  assert.equal(datos.publicador, 'Geofabrik GmbH');
  assert.equal(datos.atribucion, '© OpenStreetMap contributors');
  assert.match(datos.url_atribucion, /^https:\/\/www\.openstreetmap\.org\/copyright/);
  assert.equal(datos.licencia, 'ODbL 1.0');
  assert.match(datos.url_licencia, /opendatacommons\.org\/licenses\/odbl/);
  assert.equal(datos.conjunto, 'islotes');
  assert.equal(datos.ambito, 'Colombia');
  assert.equal(datos.archivo, ARCHIVO_PRUEBA);
  assert.equal(datos.fecha_pbf, fecha);
  assert.equal(datos.sha256, createHash('sha256').update(readFileSync(doble.ruta)).digest('hex'));
  assert.deepEqual(datos.recuentos, recuentosDoble);
  assert.deepEqual(datos.total, totalDoble);
  for (const prohibido of ['Isla Opaca', 'Islote Opaco', 'Oculto', doble.dir]) {
    assert.equal(r.stdout.includes(prohibido), false, prohibido);
  }
});

test('PBF: los errores no revelan la ruta ni el contenido del archivo', (t) => {
  const dir = temporal(t);
  const falta = path.join(dir, 'no-existe.osm.pbf');
  const r1 = spawnSync(python, [guion, falta], { encoding: 'utf8', timeout: 20000 });
  assert.notEqual(r1.status, 0);
  assert.equal(r1.stdout.trim(), '');
  assert.match(r1.stderr, /^Error: /m);
  assert.equal(r1.stderr.includes(dir), false);

  const texto = path.join(dir, 'texto.osm.pbf');
  writeFileSync(texto, 'SECRETO-DE-CONTENIDO: esto no es un PBF');
  const r2 = spawnSync(python, [guion, texto], { encoding: 'utf8', timeout: 20000 });
  assert.notEqual(r2.status, 0);
  assert.equal(r2.stdout.trim(), '');
  assert.match(r2.stderr, /^Error/m);
  assert.equal(r2.stderr.includes(dir), false);
  assert.equal(r2.stderr.includes('SECRETO-DE-CONTENIDO'), false);
});

test('rechaza argumentos desconocidos o de más sin repetir su contenido', () => {
  for (const args of [[], ['--desconocido'], ['uno', 'dos'], ['--entrada-json', 'SECRETO-ARG']]) {
    const r = spawnSync(python, [guion, ...args], { encoding: 'utf8', timeout: 20000 });
    assert.equal(r.error, undefined, String(r.error));
    assert.notEqual(r.status, 0);
    assert.equal(r.stdout.trim(), '');
    assert.match(r.stderr, /Uso:/);
    assert.equal(r.stderr.includes('SECRETO-ARG'), false);
    assert.equal(r.stderr.includes('desconocido'), false);
  }
});

test('rechaza fechas que no son un instante UTC estricto y real, sin repetir el valor', () => {
  const invalidas = [
    '٢٠٠١-02-03T04:05:06Z',
    undefined, null, 20010203, '', '   ',
    '2001-02-03 04:05:06', '2001-02-03T04:05:06', '2001-02-03T04:05:06+00:00', '2001-02-03T04:05:06.000Z',
    '2001-02-03T04:05:06z', '2001-02-03t04:05:06Z', '2001-2-3T04:05:06Z', '2001-02-03T04:05Z', '2001-02-03',
    '2001-13-03T04:05:06Z', '2001-02-30T04:05:06Z', '2001-02-03T24:05:06Z', '2001-02-03T04:60:06Z', '2001-02-03T04:05:60Z',
    '0000-01-01T00:00:00Z',
    ' 2001-02-03T04:05:06Z', '2001-02-03T04:05:06Z ',
    'mañana', 'SECRETO-FECHA',
  ];
  for (const timestamp of invalidas) {
    rechazo({ cabecera: { ...cabecera, timestamp }, elementos: [] }, /fecha|timestamp/i, timestamp);
  }
  for (const timestamp of [fecha, '2000-02-29T00:00:00Z', '1999-12-31T23:59:59Z', '2026-12-30T21:21:26Z']) {
    const { datos } = informe({ cabecera: { ...cabecera, timestamp }, elementos: [] });
    assert.equal(datos.fecha_pbf, timestamp);
  }
});

test('rechaza un sha256 que no son exactamente 64 caracteres hexadecimales en minúscula, sin repetir el valor', () => {
  const invalidos = [
    undefined, null, 12345, '',
    'b'.repeat(63), 'b'.repeat(65), 'B'.repeat(64),
    '+' + 'b'.repeat(63), '-' + 'b'.repeat(63), ' ' + 'b'.repeat(63), 'b'.repeat(63) + ' ', 'b'.repeat(64) + '\n',
    'g'.repeat(64), '0x' + 'b'.repeat(62),
    'SECRETO-SHA',
  ];
  for (const resumen of invalidos) {
    rechazo({ cabecera: { ...cabecera, sha256: resumen }, elementos: [] }, /sha/i, resumen);
  }
  const { datos } = informe({ cabecera: { ...cabecera, sha256: '0123456789abcdef'.repeat(4) }, elementos: [] });
  assert.equal(datos.sha256, '0123456789abcdef'.repeat(4));
});

test('rechaza una entrada que no es JSON, no es un objeto o no trae la lista de elementos, sin repetir su contenido', () => {
  rechazo('{roto', /JSON/i);
  rechazo('["SECRETO-LISTA"]', /objeto/i, 'SECRETO-LISTA');
  rechazo({ elementos: [] }, /cabecera/i);
  rechazo({ cabecera: 'SECRETO-CABECERA', elementos: [] }, /cabecera/i, 'SECRETO-CABECERA');
  rechazo({ cabecera, elementos: 'SECRETO-ELEMENTOS' }, /elementos/i, 'SECRETO-ELEMENTOS');
  rechazo({ cabecera, elementos: ['SECRETO-ELEMENTO'] }, /elemento/i, 'SECRETO-ELEMENTO');
});
