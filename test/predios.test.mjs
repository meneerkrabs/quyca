import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const RUTA_NUCLEO = join(RAIZ, 'scripts/predios/nucleo.py');
const RUTA_INFORME_PY = join(RAIZ, 'scripts/predios/informe.py');
const RUTA_RESUMEN_PY = join(RAIZ, 'scripts/predios/resumen.py');
const RUTA_JSON = join(RAIZ, 'scripts/predios/informe.json');
const RUTA_MD = join(RAIZ, 'scripts/predios/INFORME.md');
const SHA256 = /^[0-9a-f]{64}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const CONJUNTOS = ['lugar_finca', 'patio_finca', 'cultivo', 'huerto', 'edificio_agricola'];
const EDIFICIOS = ['farm', 'barn', 'cowshed', 'stable', 'greenhouse', 'glasshouse', 'sty', 'poultry_house', 'agricultural'];
const PARES = [
  'lugar_finca+patio_finca',
  'lugar_finca+cultivo',
  'lugar_finca+huerto',
  'lugar_finca+edificio_agricola',
  'patio_finca+cultivo',
  'patio_finca+huerto',
  'patio_finca+edificio_agricola',
  'cultivo+huerto',
  'cultivo+edificio_agricola',
  'huerto+edificio_agricola',
];
const DISTRIBUCION = ['uno', 'dos', 'tres', 'cuatro', 'cinco'];

function buscarPython() {
  const candidatos = [process.env.PREDIOS_PYTHON, 'python3', 'python'].filter(Boolean);
  for (const c of candidatos) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      return c;
    } catch {
      // prueba el siguiente intérprete
    }
  }
  return null;
}

const PYTHON = buscarPython();
const SIN_PYTHON = PYTHON ? false : 'sin intérprete Python 3';

function correrPython(script, args, opciones = {}) {
  return spawnSync(PYTHON, ['-B', script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    ...opciones,
  });
}

function registrosSinteticos() {
  return {
    registros: [
      { osm: 'node', place: 'farm' },
      { osm: 'node', place: 'farm', landuse: 'farmyard' },
      { osm: 'way', landuse: 'farmland', way_cerrado: true },
      { osm: 'way', landuse: 'farmland', way_cerrado: false },
      { osm: 'relation', landuse: 'farmland' },
      { osm: 'node', landuse: 'orchard' },
      { osm: 'way', landuse: 'orchard', way_cerrado: true },
      { osm: 'way', building: 'farm', way_cerrado: true },
      { osm: 'node', building: 'barn' },
      { osm: 'way', building: 'greenhouse', way_cerrado: true },
      { osm: 'way', building: 'warehouse', landuse: 'farmyard', way_cerrado: false },
      { osm: 'way', place: 'farm', landuse: 'farmyard', building: 'cowshed', way_cerrado: true },
      { osm: 'node', place: 'farm', building: 'stable' },
      { osm: 'node', place: 'house', building: 'yes', landuse: 'residential' },
      { osm: 'relation', building: 'farm' },
      { osm: 'node', landuse: 'farmland;orchard' },
      { osm: 'node', building: 'glasshouse' },
      { osm: 'way', landuse: 'farmland', building: 'farm', way_cerrado: true },
    ],
  };
}

const CLAVES_PERMITIDAS = new Set([
  'esquema', 'titulo', 'fuente', 'bron', 'url', 'autor', 'atribucion', 'licencia', 'licencia_url',
  'entrada', 'archivo', 'bytes', 'sha256', 'fecha_replicacion', 'generador', 'lectura',
  'metodo', 'seleccion', 'etiquetas_leidas', 'valores_edificio_agricola',
  'acceso_etiquetas', 'privacidad', 'solapamiento', 'geometria', 'reproducibilidad',
  'conteos', 'elementos_unicos', 'por_numero_de_conjuntos', 'conjuntos', 'pares', 'combinaciones',
  'lugar_finca', 'patio_finca', 'cultivo', 'huerto', 'edificio_agricola',
  'total', 'por_elemento', 'node', 'way', 'relation', 'way_cerrado', 'way_abierto',
  'uno', 'dos', 'tres', 'cuatro', 'cinco',
  ...PARES,
  'limitaciones',
]);
const LISTAS_PERMITIDAS = new Set([
  'metodo.etiquetas_leidas',
  'metodo.valores_edificio_agricola',
  'limitaciones',
]);
const LISTA_COMBINACIONES = 'conteos.combinaciones';

function revisarAgregado(valor, ruta = 'informe') {
  if (Array.isArray(valor)) {
    const clave = ruta.replace(/^informe\./, '');
    if (clave === LISTA_COMBINACIONES) {
      for (const item of valor) {
        assert.deepEqual(Object.keys(item).sort(), ['conjuntos', 'total'], `forma de ${ruta}`);
        assert.ok(Array.isArray(item.conjuntos) && item.conjuntos.length >= 2, `conjuntos de ${ruta}`);
        for (const nombre of item.conjuntos) assert.ok(CONJUNTOS.includes(nombre), `conjunto no permitido en ${ruta}`);
        assert.equal(typeof item.total, 'number');
      }
      return;
    }
    assert.ok(LISTAS_PERMITIDAS.has(clave), `lista no permitida en ${ruta}`);
    for (const item of valor) assert.equal(typeof item, 'string', `la lista ${ruta} debe contener solo texto`);
    return;
  }
  if (valor && typeof valor === 'object') {
    for (const [clave, hijo] of Object.entries(valor)) {
      assert.ok(CLAVES_PERMITIDAS.has(clave), `clave no permitida en el informe agregado: ${ruta}.${clave}`);
      revisarAgregado(hijo, `${ruta}.${clave}`);
    }
  }
}

test('el núcleo puro clasifica selectores por get directo y sin nombres', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['autoprueba']);
  assert.equal(r.status, 0, r.stderr);
  const datos = JSON.parse(r.stdout);

  assert.deepEqual(datos.selectores.solo_finca, ['lugar_finca']);
  assert.deepEqual(datos.selectores.solo_patio, ['patio_finca']);
  assert.deepEqual(datos.selectores.solo_cultivo, ['cultivo']);
  assert.deepEqual(datos.selectores.solo_huerto, ['huerto']);
  assert.deepEqual(datos.selectores.solo_edificio, ['edificio_agricola']);
  assert.deepEqual(datos.selectores.finca_patio, ['lugar_finca', 'patio_finca']);
  assert.deepEqual(datos.selectores.finca_patio_edificio, ['lugar_finca', 'patio_finca', 'edificio_agricola']);
  assert.deepEqual(datos.selectores.edificio_almacen, []);
  assert.deepEqual(datos.selectores.edificio_casa, []);
  assert.deepEqual(datos.selectores.valor_compuesto, []);
  assert.deepEqual(datos.selectores.sin_etiquetas, []);

  assert.deepEqual(datos.etiquetas_leidas, ['place', 'landuse', 'building']);
  assert.deepEqual(datos.valores_edificio_agricola, EDIFICIOS);
});

test('valores_fijos descarta texto libre incluso si otra clave selecciona el elemento', { skip: SIN_PYTHON }, () => {
  const r = correrPython('-', [], { cwd: dirname(RUTA_NUCLEO), input: `
from nucleo import valores_fijos
assert valores_fijos('farm', 'otro', 'otro') == ('farm', None, None)
assert valores_fijos('otro', 'orchard', 'barn') == (None, 'orchard', 'barn')
assert valores_fijos('otro', 'otro', 'farm') == (None, None, 'farm')
` });
  assert.equal(r.status, 0, r.stderr);
});

test('la cabecera solo aporta una versión de osmium o la constante sin dato', { skip: SIN_PYTHON }, () => {
  const r = correrPython('-', [], { cwd: dirname(RUTA_INFORME_PY), input: `
from informe import construir_informe
for valor in (None, '', 'otro/1.2.3', 'osmium/1.2.3 | texto', 'osmium/1.2.3\\n', 'osmium/１.2.3', 'osmium/1.16.0'):
    entrada = {'fecha_replicacion': '2000-01-01T00:00:00Z', 'generador': valor}
    resultado = construir_informe([], 'informe.py', entrada)
    assert resultado['entrada']['generador'] == (valor if valor == 'osmium/1.16.0' else 'sin dato')
` });
  assert.equal(r.status, 0, r.stderr);
});

function comprobarSolapamiento(c) {
  const ponderada = DISTRIBUCION.reduce((s, k, i) => s + (i + 1) * c.por_numero_de_conjuntos[k], 0);
  assert.equal(ponderada, Object.values(c.conjuntos).reduce((s, x) => s + x.total, 0));
  for (const { conjuntos } of c.combinaciones) {
    assert.ok(conjuntos.filter(k => ['patio_finca', 'cultivo', 'huerto'].includes(k)).length <= 1);
  }
}

test('el agregado sintético separa conjunto, elemento, solapamiento y combinaciones', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['fixture', '-'], { input: JSON.stringify(registrosSinteticos()) });
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(r.stdout).conteos;

  assert.equal(c.elementos_unicos, 16);
  comprobarSolapamiento(c);
  assert.deepEqual(c.por_numero_de_conjuntos, { uno: 12, dos: 3, tres: 1, cuatro: 0, cinco: 0 });
  assert.equal(Object.values(c.por_numero_de_conjuntos).reduce((x, y) => x + y, 0), c.elementos_unicos);

  assert.deepEqual(c.conjuntos.lugar_finca, {
    total: 4,
    por_elemento: { node: 3, way: 1, relation: 0 },
    way_cerrado: 1,
    way_abierto: 0,
  });
  assert.deepEqual(c.conjuntos.patio_finca, {
    total: 3,
    por_elemento: { node: 1, way: 2, relation: 0 },
    way_cerrado: 1,
    way_abierto: 1,
  });
  assert.deepEqual(c.conjuntos.cultivo, {
    total: 4,
    por_elemento: { node: 0, way: 3, relation: 1 },
    way_cerrado: 2,
    way_abierto: 1,
  });
  assert.deepEqual(c.conjuntos.huerto, {
    total: 2,
    por_elemento: { node: 1, way: 1, relation: 0 },
    way_cerrado: 1,
    way_abierto: 0,
  });
  assert.deepEqual(c.conjuntos.edificio_agricola, {
    total: 8,
    por_elemento: { node: 3, way: 4, relation: 1 },
    way_cerrado: 4,
    way_abierto: 0,
  });

  for (const nombre of CONJUNTOS) {
    const x = c.conjuntos[nombre];
    assert.deepEqual(Object.keys(x.por_elemento).sort(), ['node', 'relation', 'way']);
    assert.equal(Object.values(x.por_elemento).reduce((a, b) => a + b, 0), x.total, `por_elemento de ${nombre}`);
    assert.equal(x.way_cerrado + x.way_abierto, x.por_elemento.way, `vías de ${nombre}`);
  }

  assert.deepEqual(Object.keys(c.pares).sort(), [...PARES].sort());
  assert.equal(c.pares['lugar_finca+patio_finca'], 2);
  assert.equal(c.pares['lugar_finca+edificio_agricola'], 2);
  assert.equal(c.pares['patio_finca+edificio_agricola'], 1);
  assert.equal(c.pares['cultivo+edificio_agricola'], 1);
  assert.equal(c.pares['lugar_finca+cultivo'], 0);
  assert.equal(c.pares['cultivo+huerto'], 0);
  assert.equal(c.pares['huerto+edificio_agricola'], 0);

  assert.deepEqual(c.combinaciones, [
    { conjuntos: ['lugar_finca', 'patio_finca'], total: 1 },
    { conjuntos: ['lugar_finca', 'edificio_agricola'], total: 1 },
    { conjuntos: ['cultivo', 'edificio_agricola'], total: 1 },
    { conjuntos: ['lugar_finca', 'patio_finca', 'edificio_agricola'], total: 1 },
  ]);
});

test('el método declara selectores, valores de edificio, ODbL y Geofabrik sin leer el PBF', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_INFORME_PY, ['--metodo', '--pbf', '/ruta/que/no/existe.osm.pbf']);
  assert.equal(r.status, 0, r.stderr);
  const datos = JSON.parse(r.stdout);
  assert.deepEqual(datos.metodo.seleccion, {
    lugar_finca: 'place=farm',
    patio_finca: 'landuse=farmyard',
    cultivo: 'landuse=farmland',
    huerto: 'landuse=orchard',
    edificio_agricola: 'building en {' + EDIFICIOS.join(', ') + '}',
  });
  assert.deepEqual(datos.metodo.etiquetas_leidas, ['place', 'landuse', 'building']);
  assert.deepEqual(datos.metodo.valores_edificio_agricola, EDIFICIOS);
  assert.match(datos.metodo.acceso_etiquetas, /get directo/i);
  assert.match(datos.metodo.acceso_etiquetas, /sin iterar/i);
  assert.match(datos.metodo.privacidad, /name/i);
  assert.match(datos.metodo.privacidad, /no se consultan/i);
  assert.match(datos.metodo.reproducibilidad, /cabecera del PBF/i);
  assert.equal(datos.fuente.licencia, 'ODbL 1.0');
  assert.equal(datos.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.match(datos.fuente.bron, /Geofabrik/);
  assert.match(datos.fuente.atribucion, /OpenStreetMap contributors/);
});

test('el lector solo usa get directo sobre claves fijas, sin iterar etiquetas ni leer nombres', () => {
  const fuentes = [RUTA_NUCLEO, RUTA_INFORME_PY].map((ruta) => readFileSync(ruta, 'utf8'));
  const texto = fuentes.join('\n');
  const claves = [...texto.matchAll(/tags\.get\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert.ok(claves.length >= 3, 'debe consultar las claves fijas con get directo');
  for (const clave of claves) {
    assert.ok(['place', 'landuse', 'building'].includes(clave), `clave no permitida con get: ${clave}`);
  }
  for (const clave of ['place', 'landuse', 'building']) {
    assert.ok(fuentes.some((f) => f.includes(`tags.get('${clave}')`)), `falta get directo de ${clave}`);
  }
  assert.doesNotMatch(texto, /tags\.get\(\s*['"]name['"]/, 'no debe leer el valor de name');
  assert.doesNotMatch(texto, /['"]name['"]\s+in\s+tags/, 'no debe comprobar name');
  assert.doesNotMatch(texto, /tags\s*\[/, 'no debe indexar etiquetas');
  assert.doesNotMatch(texto, /for\s+\w+(?:\s*,\s*\w+)?\s+in\s+[^\n]*\btags\b/, 'no debe iterar etiquetas con for');
  assert.doesNotMatch(texto, /\.tags\.(?:items|keys|values|__iter__)\(/, 'no debe iterar etiquetas con items, keys o values');
  assert.doesNotMatch(texto, /(?:dict|list|set|tuple)\(\s*(?:\w+\.)?tags\s*\)/, 'no debe convertir todas las etiquetas');
  assert.doesNotMatch(texto, /tags\.(?:items|keys|values)\b/, 'no debe listar etiquetas');
  assert.doesNotMatch(texto, /(?:urllib|requests|http\.client|socket|fetch\()/, 'no debe usar red');
});

test('scripts y salida no contienen rutas locales, fecha manual ni datos personales', () => {
  const rutas = [RUTA_NUCLEO, RUTA_INFORME_PY, RUTA_RESUMEN_PY, RUTA_JSON, RUTA_MD];
  for (const ruta of rutas) {
    const texto = readFileSync(ruta, 'utf8');
    assert.ok(!texto.includes(['', 'Users', ''].join('/')), `ruta local en ${ruta}`);
    assert.ok(!texto.includes('~/projects'), `ruta local en ${ruta}`);
    assert.ok(!texto.includes('colombia-3d'), `ruta local en ${ruta}`);
    assert.ok(!texto.includes('\\u2014') && !texto.includes('\u2014'), `raya larga en ${ruta}`);
  }
  const fuentes = [RUTA_NUCLEO, RUTA_INFORME_PY, RUTA_RESUMEN_PY].map((ruta) => readFileSync(ruta, 'utf8')).join('\n');
  assert.doesNotMatch(fuentes, /fecha_extraccion|fecha-de-extraccion|--fecha/, 'no debe registrar fecha de extracción manual');
  assert.doesNotMatch(fuentes, /2026-12-30/, 'no debe fijar la fecha del PBF a mano');
});

test('el informe agregado comprometido tiene metadatos, sumas coherentes y solo agregados', () => {
  const texto = readFileSync(RUTA_JSON, 'utf8');
  const inf = JSON.parse(texto);
  revisarAgregado(inf);

  assert.equal(inf.esquema, 1);
  assert.equal(inf.titulo, 'Predios agrícolas de Colombia: agregado de OpenStreetMap');
  assert.equal(inf.fuente.licencia, 'ODbL 1.0');
  assert.equal(inf.fuente.licencia_url, 'https://www.openstreetmap.org/copyright');
  assert.equal(inf.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.match(inf.fuente.bron, /Geofabrik/);
  assert.match(inf.fuente.autor, /OpenStreetMap contributors/);
  assert.match(inf.fuente.atribucion, /OpenStreetMap contributors.*ODbL 1\.0/);
  assert.equal(inf.entrada.archivo, 'co.osm.pbf');
  assert.match(inf.entrada.sha256, SHA256);
  assert.match(inf.entrada.fecha_replicacion, FECHA);
  assert.ok(inf.entrada.bytes > 0);
  assert.equal(inf.entrada.lectura, 'local, solo lectura');
  assert.ok(!texto.includes(['', 'Users', ''].join('/')), 'el informe no debe incluir rutas locales');
  assert.ok(!/fecha_extraccion/.test(texto), 'no debe incluir fecha de extracción');

  const c = inf.conteos;
  comprobarSolapamiento(c);
  assert.deepEqual(Object.keys(c.conjuntos).sort(), [...CONJUNTOS].sort());
  for (const nombre of CONJUNTOS) {
    const x = c.conjuntos[nombre];
    assert.ok(x.total > 0, `${nombre} debe tener elementos`);
    assert.deepEqual(Object.keys(x.por_elemento).sort(), ['node', 'relation', 'way']);
    assert.equal(Object.values(x.por_elemento).reduce((a, b) => a + b, 0), x.total, `por_elemento de ${nombre}`);
    assert.equal(x.way_cerrado + x.way_abierto, x.por_elemento.way, `vías de ${nombre}`);
  }
  assert.equal(c.conjuntos.lugar_finca.total, 2491);
  assert.equal(c.conjuntos.patio_finca.total, 2649);
  assert.equal(c.conjuntos.cultivo.total, 14627);
  assert.equal(c.conjuntos.huerto.total, 5613);
  assert.equal(c.conjuntos.edificio_agricola.total, 5999);

  assert.deepEqual(Object.keys(c.por_numero_de_conjuntos), DISTRIBUCION);
  assert.equal(Object.values(c.por_numero_de_conjuntos).reduce((a, b) => a + b, 0), c.elementos_unicos);
  assert.ok(c.elementos_unicos > 0 && c.elementos_unicos < c.conjuntos.cultivo.total + c.conjuntos.edificio_agricola.total + c.conjuntos.lugar_finca.total + c.conjuntos.patio_finca.total + c.conjuntos.huerto.total);
  assert.deepEqual(Object.keys(c.pares).sort(), [...PARES].sort());
  for (const par of PARES) {
    const [a, b] = par.split('+');
    assert.ok(c.pares[par] <= Math.min(c.conjuntos[a].total, c.conjuntos[b].total), `par ${par}`);
    assert.ok(c.pares[par] >= 0);
  }
  assert.ok(Array.isArray(c.combinaciones));
  for (const item of c.combinaciones) {
    assert.ok(item.conjuntos.length >= 2);
    assert.ok(item.total > 0);
    assert.deepEqual(item.conjuntos, [...item.conjuntos].sort((x, y) => CONJUNTOS.indexOf(x) - CONJUNTOS.indexOf(y)));
  }
  const conVarios = DISTRIBUCION.slice(1).reduce((a, k) => a + c.por_numero_de_conjuntos[k], 0);
  const totalCombinaciones = c.combinaciones.reduce((a, item) => a + item.total, 0);
  assert.equal(totalCombinaciones, conVarios, 'las combinaciones deben sumar los elementos con más de un conjunto');
  assert.ok(c.combinaciones.length > 0, 'debe haber combinaciones con más de un conjunto');
  assert.equal(totalCombinaciones, c.por_numero_de_conjuntos.dos + c.por_numero_de_conjuntos.tres
    + c.por_numero_de_conjuntos.cuatro + c.por_numero_de_conjuntos.cinco);

  assert.deepEqual(inf.metodo.valores_edificio_agricola, EDIFICIOS);
  assert.match(inf.metodo.privacidad, /no se consultan/i);
  assert.match(inf.metodo.acceso_etiquetas, /sin iterar/i);
  assert.ok(Array.isArray(inf.limitaciones) && inf.limitaciones.length >= 6);
  assert.ok(inf.limitaciones.some((l) => /no se redistribuye una base de elementos/.test(l)));
});

test('el informe legible cita PBF, SHA256, Geofabrik, ODbL y atribución sin nombres ni coordenadas', () => {
  const md = readFileSync(RUTA_MD, 'utf8');
  const inf = JSON.parse(readFileSync(RUTA_JSON, 'utf8'));
  assert.match(md, /^# Predios agrícolas de Colombia/m);
  assert.ok(md.includes(inf.entrada.sha256));
  assert.ok(md.includes(inf.entrada.fecha_replicacion));
  assert.ok(md.includes(inf.fuente.url));
  assert.ok(md.includes('Geofabrik'));
  assert.ok(md.includes('ODbL 1.0'));
  assert.ok(md.includes('© OpenStreetMap contributors'));
  assert.ok(md.includes('no se redistribuye una base de elementos'));
  assert.ok(!md.includes('\u2014'), 'no debe contener raya larga');
  assert.doesNotMatch(md, /[\w.+-]+@[\w-]+\.[\w.-]+/, 'correo electrónico');
  assert.doesNotMatch(md, /\b[36]\d{9}\b/, 'teléfono colombiano');
  assert.ok(!md.includes(['', 'Users', ''].join('/')), 'no debe incluir rutas locales');
  assert.ok(!md.includes('~/projects'), 'no debe incluir rutas locales');
  assert.doesNotMatch(md, /\b-?\d{1,2}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}\b/, 'par de coordenadas');
  assert.doesNotMatch(md, /Federación Nacional de Cafeteros|ICA|Finca [A-Z]|Hacienda [A-Z]/, 'nombre o entidad concreta');
  assert.ok(md.includes('fecha de replicación'), 'debe explicar que la fecha sale de la cabecera');
  assert.match(md, /node --test test\/predios\.test\.mjs/);
});

test('resumen.py regenera INFORME.md idéntico y rechaza licencia o sumas inválidas', { skip: SIN_PYTHON }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'predios-test-'));
  try {
    const salida = join(dir, 'INFORME.md');
    const r = correrPython(RUTA_RESUMEN_PY, ['--informe', RUTA_JSON, '--salida', salida]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(salida, 'utf8'), readFileSync(RUTA_MD, 'utf8'));

    const inf = JSON.parse(readFileSync(RUTA_JSON, 'utf8'));
    const malaLicencia = join(dir, 'mala-licencia.json');
    writeFileSync(malaLicencia, JSON.stringify({ ...inf, fuente: { ...inf.fuente, licencia: 'CC BY-SA 4.0' } }));
    const rLic = correrPython(RUTA_RESUMEN_PY, ['--informe', malaLicencia, '--salida', join(dir, 'no.md')]);
    assert.notEqual(rLic.status, 0);
    assert.match(rLic.stderr, /ODbL/);

    const malasSumas = join(dir, 'malas-sumas.json');
    const copia = structuredClone(inf);
    copia.conteos.conjuntos.cultivo.total += 1;
    writeFileSync(malasSumas, JSON.stringify(copia));
    const rSuma = correrPython(RUTA_RESUMEN_PY, ['--informe', malasSumas, '--salida', join(dir, 'no2.md')]);
    assert.notEqual(rSuma.status, 0);
    assert.match(rSuma.stderr, /suman/);

    const malaDistribucion = join(dir, 'mala-distribucion.json');
    const copia2 = structuredClone(inf);
    copia2.conteos.por_numero_de_conjuntos.uno += 1;
    writeFileSync(malaDistribucion, JSON.stringify(copia2));
    const rDist = correrPython(RUTA_RESUMEN_PY, ['--informe', malaDistribucion, '--salida', join(dir, 'no3.md')]);
    assert.notEqual(rDist.status, 0);
    assert.match(rDist.stderr, /conjuntos|distribución|suman/i);

    for (const [campo, valor] of [
      ['generador', 'osmium/1.16.0 | texto'], ['generador', 'osmium/1.16.0\n'],
      ['sha256', inf.entrada.sha256 + '\n'], ['fecha_replicacion', inf.entrada.fecha_replicacion + '\n'],
    ]) {
      const entrada = { ...inf.entrada, [campo]: valor };
      writeFileSync(malasSumas, JSON.stringify({ ...inf, entrada }));
      const fallo = correrPython(RUTA_RESUMEN_PY, ['--informe', malasSumas, '--salida', salida]);
      assert.notEqual(fallo.status, 0, campo);
      assert.match(fallo.stderr, new RegExp(campo.split('_')[0], 'i'));
      assert.doesNotMatch(fallo.stderr, /\| texto/);
    }
    copia.conteos.conjuntos.cultivo.por_elemento.node += 1;
    writeFileSync(malasSumas, JSON.stringify(copia));
    const ponderada = correrPython(RUTA_RESUMEN_PY, ['--informe', malasSumas, '--salida', salida]);
    assert.notEqual(ponderada.status, 0);
    assert.match(ponderada.stderr, /ponderada/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los archivos del módulo respetan el límite de 5 MB', () => {
  for (const ruta of [RUTA_NUCLEO, RUTA_INFORME_PY, RUTA_RESUMEN_PY, RUTA_JSON, RUTA_MD]) {
    assert.ok(statSync(ruta).size <= 5 * 1024 * 1024, `${ruta} supera 5 MB`);
  }
});
