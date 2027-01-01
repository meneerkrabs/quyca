import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const RUTA_NUCLEO = join(RAIZ, 'scripts/cimas/nucleo.py');
const RUTA_INFORME_PY = join(RAIZ, 'scripts/cimas/informe.py');
const RUTA_RESUMEN_PY = join(RAIZ, 'scripts/cimas/resumen.py');
const RUTA_JSON = join(RAIZ, 'scripts/cimas/informe.json');
const RUTA_MD = join(RAIZ, 'scripts/cimas/INFORME.md');
const ARCHIVOS_MODULO = [RUTA_NUCLEO, RUTA_INFORME_PY, RUTA_RESUMEN_PY, RUTA_JSON, RUTA_MD];
const SHA256 = /^[0-9a-f]{64}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const RUTA_LOCAL = /colombia-3d|steekproef|~\/projects\//;
const CONJUNTOS = ['cimas', 'volcanes', 'glaciares', 'pasos', 'miradores'];

function buscarPython() {
  const candidatos = [process.env.CIMAS_PYTHON, 'python3', 'python'].filter(Boolean);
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

function entorno(extra = {}) {
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
  delete env.CIMAS_PBF;
  return { ...env, ...extra };
}

function correrPython(script, args, opciones = {}) {
  return spawnSync(PYTHON, ['-B', script, ...args], {
    encoding: 'utf8',
    env: entorno(),
    ...opciones,
  });
}

function featuresSinteticas() {
  return {
    features: [
      { osm: 'node', natural: 'peak', name_presente: true, ele: '4500' },
      { osm: 'node', natural: 'peak', name_presente: false, ele: null },
      { osm: 'way', natural: 'peak', name_presente: true, ele: 'P.' },
      { osm: 'node', natural: 'volcano', name_presente: true, ele: '5.400 m' },
      { osm: 'node', natural: 'volcano', name_presente: false, ele: '   ' },
      { osm: 'way', natural: 'glacier', way_cerrado: true, name_presente: true, ele: null },
      { osm: 'way', natural: 'glacier', way_cerrado: false, name_presente: false, ele: '3200' },
      { osm: 'relation', natural: 'glacier', relacion_multipoligono: true, name_presente: true, ele: null },
      { osm: 'relation', natural: 'glacier', relacion_multipoligono: false, name_presente: false, ele: 'abc' },
      { osm: 'node', natural: 'glacier', name_presente: false, ele: null },
      { osm: 'node', mountain_pass: 'yes', name_presente: true, ele: '1.331 m' },
      { osm: 'node', mountain_pass: 'yes', name_presente: false, ele: null },
      { osm: 'way', mountain_pass: 'yes', name_presente: true, ele: '3100.5' },
      { osm: 'node', tourism: 'viewpoint', name_presente: true, ele: '1010.6' },
      { osm: 'way', tourism: 'viewpoint', name_presente: false, ele: null },
      { osm: 'node', tourism: 'viewpoint', name_presente: true, ele: '-5' },
      { osm: 'node', natural: 'tree', name_presente: true, ele: '100' },
    ],
  };
}

const CLAVES_PERMITIDAS = new Set([
  'esquema', 'titulo', 'fuente', 'bron', 'url', 'autor', 'atribucion', 'licencia', 'licencia_url',
  'entrada', 'archivo', 'bytes', 'sha256', 'fecha_replicacion', 'generador', 'lectura',
  'metodo', 'seleccion', 'cimas', 'volcanes', 'glaciares', 'pasos', 'miradores',
  'etiquetas_leidas', 'etiquetas_presencia', 'etiquetas_estructura_relacion',
  'nombre', 'ele', 'contornos_glaciar', 'privacidad', 'reproducibilidad',
  'conteos', 'total', 'por_elemento', 'node', 'way', 'relation',
  'con_nombre', 'sin_nombre', 'ele_valida', 'ele_ausente', 'ele_invalida',
  'nombre_ele_valida', 'nombre_ele_ausente', 'nombre_ele_invalida',
  'contornos', 'way_cerrado', 'way_abierto', 'relacion_multipoligono', 'relacion_otro',
  'limitaciones',
]);
const LISTAS_PERMITIDAS = new Set([
  'metodo.etiquetas_leidas',
  'metodo.etiquetas_presencia',
  'metodo.etiquetas_estructura_relacion',
  'limitaciones',
]);

function revisarAgregado(valor, ruta = 'informe') {
  if (Array.isArray(valor)) {
    const clave = ruta.replace(/^informe\./, '');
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

test('el núcleo puro clasifica selectores y ele en metros sin leer nombres', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['autoprueba']);
  assert.equal(r.status, 0, r.stderr);
  const datos = JSON.parse(r.stdout);

  assert.deepEqual(datos.selectores.cima, ['cimas']);
  assert.deepEqual(datos.selectores.volcan, ['volcanes']);
  assert.deepEqual(datos.selectores.glaciar, ['glaciares']);
  assert.deepEqual(datos.selectores.paso, ['pasos']);
  assert.deepEqual(datos.selectores.mirador, ['miradores']);
  assert.deepEqual(datos.selectores.glaciar_mirador, ['glaciares', 'miradores']);
  assert.deepEqual(datos.selectores.arbol, []);

  assert.deepEqual(datos.ele.entero, ['valida', 4500]);
  assert.deepEqual(datos.ele.con_m, ['valida', 4500]);
  assert.deepEqual(datos.ele.miles_punto, ['valida', 1331]);
  assert.deepEqual(datos.ele.miles_ambiguo_sin_m, ['valida', 1331]);
  assert.deepEqual(datos.ele.miles_punto_m, ['valida', 4368]);
  assert.deepEqual(datos.ele.decimal, ['valida', 1010.6]);
  assert.deepEqual(datos.ele.decimal_12, ['valida', 12.345]);
  assert.deepEqual(datos.ele.decimal_cero, ['valida', 0.5]);
  assert.deepEqual(datos.ele.ausente, ['ausente', null]);
  assert.deepEqual(datos.ele.vacia, ['ausente', null]);
  assert.deepEqual(datos.ele.letra, ['invalida', null]);
  assert.deepEqual(datos.ele.negativo, ['invalida', null]);
  assert.deepEqual(datos.ele.coma, ['invalida', null]);
  assert.deepEqual(datos.ele.solo_m, ['invalida', null]);

  assert.deepEqual(datos.etiquetas_leidas, ['natural', 'tourism', 'mountain_pass', 'ele']);
  assert.deepEqual(datos.etiquetas_presencia, ['name']);
});

test('12.345 se toma como decimal y la ambigüedad de 1.331 m no cambia ningún conteo', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['fixture', '-'], {
    input: JSON.stringify({
      features: [
        { osm: 'node', natural: 'peak', name_presente: true, ele: '1.331 m' },
        { osm: 'node', natural: 'peak', name_presente: true, ele: '1.331' },
        { osm: 'node', natural: 'peak', name_presente: true, ele: '1331' },
        { osm: 'node', natural: 'peak', name_presente: true, ele: '12.345' },
      ],
    }),
  });
  assert.equal(r.status, 0, r.stderr);
  const a = JSON.parse(r.stdout).conteos.cimas;
  assert.deepEqual(a, {
    total: 4, por_elemento: { node: 4, way: 0, relation: 0 },
    con_nombre: 4, sin_nombre: 0,
    ele_valida: 4, ele_ausente: 0, ele_invalida: 0,
    nombre_ele_valida: 4, nombre_ele_ausente: 0, nombre_ele_invalida: 0,
  });
  for (const valor of ['1331', '1.331', '12.345']) {
    assert.ok(!r.stdout.includes(valor), `el agregado no debe publicar el valor numérico ${valor}`);
  }
});

test('el agregado sintético separa conjunto, elemento, nombre y estado de ele', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['fixture', '-'], { input: JSON.stringify(featuresSinteticas()) });
  assert.equal(r.status, 0, r.stderr);
  const a = JSON.parse(r.stdout).conteos;

  for (const nombre of CONJUNTOS) {
    const c = a[nombre];
    assert.equal(Object.values(c.por_elemento).reduce((x, y) => x + y, 0), c.total, `por_elemento de ${nombre}`);
    assert.equal(c.con_nombre + c.sin_nombre, c.total, `nombre de ${nombre}`);
    assert.equal(c.ele_valida + c.ele_ausente + c.ele_invalida, c.total, `ele de ${nombre}`);
    assert.equal(c.nombre_ele_valida + c.nombre_ele_ausente + c.nombre_ele_invalida, c.con_nombre, `cruce de ${nombre}`);
  }

  assert.deepEqual(a.cimas, {
    total: 3, por_elemento: { node: 2, way: 1, relation: 0 },
    con_nombre: 2, sin_nombre: 1,
    ele_valida: 1, ele_ausente: 1, ele_invalida: 1,
    nombre_ele_valida: 1, nombre_ele_ausente: 0, nombre_ele_invalida: 1,
  });
  assert.deepEqual(a.volcanes, {
    total: 2, por_elemento: { node: 2, way: 0, relation: 0 },
    con_nombre: 1, sin_nombre: 1,
    ele_valida: 1, ele_ausente: 1, ele_invalida: 0,
    nombre_ele_valida: 1, nombre_ele_ausente: 0, nombre_ele_invalida: 0,
  });
  assert.deepEqual(a.glaciares, {
    total: 5, por_elemento: { node: 1, way: 2, relation: 2 },
    con_nombre: 2, sin_nombre: 3,
    ele_valida: 1, ele_ausente: 3, ele_invalida: 1,
    nombre_ele_valida: 0, nombre_ele_ausente: 2, nombre_ele_invalida: 0,
    contornos: { way_cerrado: 1, way_abierto: 1, relacion_multipoligono: 1, relacion_otro: 1, node: 1 },
  });
  assert.deepEqual(a.pasos, {
    total: 3, por_elemento: { node: 2, way: 1, relation: 0 },
    con_nombre: 2, sin_nombre: 1,
    ele_valida: 2, ele_ausente: 1, ele_invalida: 0,
    nombre_ele_valida: 2, nombre_ele_ausente: 0, nombre_ele_invalida: 0,
  });
  assert.deepEqual(a.miradores, {
    total: 3, por_elemento: { node: 2, way: 1, relation: 0 },
    con_nombre: 2, sin_nombre: 1,
    ele_valida: 1, ele_ausente: 1, ele_invalida: 1,
    nombre_ele_valida: 1, nombre_ele_ausente: 0, nombre_ele_invalida: 1,
  });
  assert.equal(
    Object.values(a.glaciares.contornos).reduce((x, y) => x + y, 0),
    a.glaciares.total,
    'los contornos de glaciar deben sumar el total de glaciares',
  );
});

test('el método declara selectores, lista blanca, presencia de name, referencias solo en memoria y licencia ODbL sin leer el PBF', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_INFORME_PY, ['--metodo']);
  assert.equal(r.status, 0, r.stderr);
  const datos = JSON.parse(r.stdout);
  assert.deepEqual(datos.metodo.seleccion, {
    cimas: 'natural=peak',
    volcanes: 'natural=volcano',
    glaciares: 'natural=glacier',
    pasos: 'mountain_pass=yes',
    miradores: 'tourism=viewpoint',
  });
  assert.deepEqual(datos.metodo.etiquetas_leidas, ['natural', 'tourism', 'mountain_pass', 'ele']);
  assert.deepEqual(datos.metodo.etiquetas_presencia, ['name']);
  assert.deepEqual(datos.metodo.etiquetas_estructura_relacion, ['type']);
  assert.match(datos.metodo.nombre, /presencia/i);
  assert.match(datos.metodo.nombre, /sin leer/i);
  assert.match(datos.metodo.privacidad, /no se lee ni escribe el valor de name/i);
  assert.match(datos.metodo.privacidad, /referencias de nodo/);
  assert.match(datos.metodo.privacidad, /solo en memoria/);
  assert.match(datos.metodo.privacidad, /no se guardan ni se publican/);
  assert.match(datos.metodo.ele, /metros/i);
  assert.match(datos.metodo.ele, /12\.345/);
  assert.match(datos.metodo.ele, /ambig/);
  assert.match(datos.metodo.ele, /no cambia ningún conteo/);
  assert.match(datos.metodo.contornos_glaciar, /en memoria/);
  assert.match(datos.metodo.contornos_glaciar, /no se guardan ni se publican/);
  assert.match(datos.metodo.reproducibilidad, /ruta local/);
  assert.equal(datos.fuente.licencia, 'ODbL 1.0');
  assert.equal(datos.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.match(datos.fuente.bron, /Geofabrik/);
  assert.match(datos.fuente.atribucion, /OpenStreetMap contributors/);
});

test('--pbf es una opción explícita: sin --pbf ni CIMAS_PBF no se genera el informe', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_INFORME_PY, []);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /--pbf/);
  assert.match(r.stderr, /CIMAS_PBF/);

  const rEnv = correrPython(RUTA_INFORME_PY, [], { env: entorno({ CIMAS_PBF: '/ruta/que/no/existe.osm.pbf' }) });
  assert.notEqual(rEnv.status, 0);
  assert.match(rEnv.stderr, /No existe el PBF/);

  const rArg = correrPython(RUTA_INFORME_PY, ['--pbf', '/ruta/que/no/existe.osm.pbf']);
  assert.notEqual(rArg.status, 0);
  assert.match(rArg.stderr, /No existe el PBF/);
});

test('el lector del PBF no lee el valor de name ni copia referencias: cierre en memoria y sin coordenadas', () => {
  const fuente = readFileSync(RUTA_INFORME_PY, 'utf8');
  assert.doesNotMatch(fuente, /\.get\(\s*['"]name['"]\s*\)/, 'no debe leer el valor de name con get');
  assert.doesNotMatch(fuente, /\[\s*['"]name['"]\s*\]/, 'no debe indexar el valor de name');
  assert.match(fuente, /['"]name['"]\s+in\s+/, 'debe comprobar la presencia de name con in');
  assert.match(fuente, /is_closed\(\)/, 'debe comprobar el cierre con is_closed de pyosmium');
  assert.doesNotMatch(fuente, /\.ref\b/, 'no debe copiar referencias de nodo a una variable');
  assert.doesNotMatch(fuente, /locations=True/, 'no debe cargar coordenadas');
  assert.match(fuente, /CIMAS_PBF/, 'debe admitir la ruta del PBF por variable');
});

test('ningún archivo del módulo fija una ruta local del PBF', () => {
  for (const ruta of ARCHIVOS_MODULO) {
    const texto = readFileSync(ruta, 'utf8');
    assert.doesNotMatch(texto, RUTA_LOCAL, `${ruta} fija una ruta local`);
    assert.ok(!texto.includes(['', 'Users', ''].join('/')), `${ruta} incluye una ruta local absoluta`);
    assert.ok(!texto.includes('\u2014'), `${ruta} contiene una raya larga`);
  }
  const md = readFileSync(RUTA_MD, 'utf8');
  assert.match(md, /--pbf RUTA\/co\.osm\.pbf/);
  assert.match(md, /CIMAS_PBF=RUTA\/co\.osm\.pbf/);
});

test('el informe agregado comprometido tiene metadatos, sumas coherentes y solo agregados', () => {
  const texto = readFileSync(RUTA_JSON, 'utf8');
  const inf = JSON.parse(texto);
  revisarAgregado(inf);

  assert.equal(inf.esquema, 1);
  assert.equal(inf.titulo, 'Cimas, volcanes, glaciares, pasos y miradores de Colombia: agregado de OpenStreetMap');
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

  for (const nombre of CONJUNTOS) {
    const c = inf.conteos[nombre];
    assert.ok(c.total > 0, `${nombre} debe tener elementos`);
    assert.deepEqual(Object.keys(c.por_elemento).sort(), ['node', 'relation', 'way']);
    assert.equal(Object.values(c.por_elemento).reduce((x, y) => x + y, 0), c.total);
    assert.equal(c.con_nombre + c.sin_nombre, c.total);
    assert.equal(c.ele_valida + c.ele_ausente + c.ele_invalida, c.total);
    assert.equal(c.nombre_ele_valida + c.nombre_ele_ausente + c.nombre_ele_invalida, c.con_nombre);
    assert.ok(c.con_nombre <= c.total && c.sin_nombre <= c.total);
  }

  const g = inf.conteos.glaciares;
  assert.deepEqual(Object.keys(g.contornos).sort(), ['node', 'relacion_multipoligono', 'relacion_otro', 'way_abierto', 'way_cerrado']);
  assert.equal(Object.values(g.contornos).reduce((x, y) => x + y, 0), g.total);
  assert.ok(g.contornos.way_cerrado > 0);
  assert.equal(g.total, 122);
  assert.equal(inf.conteos.volcanes.total, 64);
  assert.equal(inf.conteos.cimas.total, 7163);
  assert.equal(inf.conteos.pasos.total, 133);
  assert.equal(inf.conteos.miradores.total, 1056);

  assert.match(inf.metodo.nombre, /sin leer/i);
  assert.match(inf.metodo.privacidad, /no se lee ni escribe el valor de name/i);
  assert.match(inf.metodo.privacidad, /referencias de nodo.*solo en memoria/);
  assert.match(inf.metodo.privacidad, /no se guardan ni se publican/);
  assert.match(inf.metodo.contornos_glaciar, /en memoria/);
  assert.match(inf.metodo.ele, /12\.345/);
  assert.match(inf.metodo.ele, /no cambia ningún conteo/);
  assert.match(inf.metodo.reproducibilidad, /ruta local/);
  assert.ok(Array.isArray(inf.limitaciones) && inf.limitaciones.length >= 9);
  assert.ok(
    inf.limitaciones.some((l) => /no mide el hielo actual/i.test(l)),
    'debe declarar que los contornos no miden el hielo actual',
  );
  assert.ok(
    inf.limitaciones.some((l) => /no se redistribuye una base de elementos/.test(l)),
    'debe declarar la licencia de solo agregados',
  );
  assert.ok(
    inf.limitaciones.some((l) => /ambig/.test(l) && /1\.331 m/.test(l) && /no cambia ningún conteo/.test(l)),
    'debe declarar que la ambigüedad de 1.331 m no cambia ningún conteo',
  );
  assert.ok(
    inf.limitaciones.some((l) => /referencias de nodo/.test(l) && /solo en memoria/.test(l) && /no se publican/.test(l)),
    'debe declarar que las referencias de nodo se comparan solo en memoria y no se publican',
  );
});

test('el informe legible cita PBF, SHA256, fuente Geofabrik, ODbL y atribución sin nombres ni coordenadas', () => {
  const md = readFileSync(RUTA_MD, 'utf8');
  const inf = JSON.parse(readFileSync(RUTA_JSON, 'utf8'));
  assert.match(md, /^# Cimas, volcanes, glaciares, pasos y miradores de Colombia/m);
  assert.ok(md.includes(inf.entrada.sha256));
  assert.ok(md.includes(inf.entrada.fecha_replicacion));
  assert.ok(md.includes(inf.fuente.url));
  assert.ok(md.includes('Geofabrik'));
  assert.ok(md.includes('ODbL 1.0'));
  assert.ok(md.includes('© OpenStreetMap contributors'));
  assert.ok(md.includes('no se redistribuye una base de elementos'));
  assert.match(md, /no mide el hielo actual/i);
  assert.match(md, /solo en memoria/);
  assert.match(md, /no se guardan ni se publican/);
  assert.match(md, /12\.345/);
  assert.match(md, /no cambia ningún conteo/);
  assert.match(md, /ningún identificador de elemento llega a la salida/);
  assert.ok(!md.includes('\u2014'), 'no debe contener raya larga');
  assert.doesNotMatch(md, /[\w.+-]+@[\w-]+\.[\w.-]+/, 'correo electrónico');
  assert.doesNotMatch(md, /\b[36]\d{9}\b/, 'teléfono colombiano');
  assert.ok(!md.includes(['', 'Users', ''].join('/')), 'no debe incluir rutas locales');
  assert.doesNotMatch(md, /\b-?\d{1,2}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}\b/, 'par de coordenadas');
  assert.doesNotMatch(md, /Nevado del (Ruiz|Tolima)|Sierra Nevada de Santa Marta|El Cocuy|Pico Cristóbal Colón/, 'nombre de lugar identificable');
  assert.match(md, /node --test test\/cimas\.test\.mjs/);
});

test('resumen.py regenera INFORME.md idéntico y rechaza informes con licencia o sumas inválidas', { skip: SIN_PYTHON }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'cimas-test-'));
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
    copia.conteos.cimas.total += 1;
    writeFileSync(malasSumas, JSON.stringify(copia));
    const rSuma = correrPython(RUTA_RESUMEN_PY, ['--informe', malasSumas, '--salida', join(dir, 'no2.md')]);
    assert.notEqual(rSuma.status, 0);
    assert.match(rSuma.stderr, /suman/);

    const malosContornos = join(dir, 'malos-contornos.json');
    const copia2 = structuredClone(inf);
    copia2.conteos.glaciares.contornos.node += 1;
    writeFileSync(malosContornos, JSON.stringify(copia2));
    const rCont = correrPython(RUTA_RESUMEN_PY, ['--informe', malosContornos, '--salida', join(dir, 'no3.md')]);
    assert.notEqual(rCont.status, 0);
    assert.match(rCont.stderr, /contornos/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los archivos del módulo respetan el límite de 5 MB', () => {
  for (const ruta of ARCHIVOS_MODULO) {
    assert.ok(statSync(ruta).size <= 5 * 1024 * 1024, `${ruta} supera 5 MB`);
  }
});
