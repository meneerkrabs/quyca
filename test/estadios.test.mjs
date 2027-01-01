import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const RUTA_NUCLEO = join(RAIZ, 'scripts/estadios/nucleo.py');
const RUTA_INFORME_PY = join(RAIZ, 'scripts/estadios/informe.py');
const RUTA_RESUMEN_PY = join(RAIZ, 'scripts/estadios/resumen.py');
const RUTA_JSON = join(RAIZ, 'scripts/estadios/informe.json');
const RUTA_MD = join(RAIZ, 'scripts/estadios/INFORME.md');
const SHA256 = /^[0-9a-f]{64}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function buscarPython() {
  const candidatos = [process.env.ESTADIOS_PYTHON, 'python3', 'python'].filter(Boolean);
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

function featuresSinteticas() {
  const estadio = [[-74.102, 4.598], [-74.098, 4.598], [-74.098, 4.602], [-74.102, 4.602], [-74.102, 4.598]];
  const estadioOtro = [[-74.302, 4.598], [-74.298, 4.598], [-74.298, 4.602], [-74.302, 4.602], [-74.302, 4.598]];
  const canchaWay = [[-74.0997, 4.5993], [-74.0993, 4.5993], [-74.0993, 4.5997], [-74.0997, 4.5997], [-74.0997, 4.5993]];
  const canchaDup = [[-74.0503, 4.5997], [-74.0497, 4.5997], [-74.0497, 4.6003], [-74.0503, 4.6003], [-74.0503, 4.5997]];
  const canchaRelacion = [[-73.0002, 3.9998], [-72.9998, 3.9998], [-72.9998, 4.0002], [-73.0002, 4.0002], [-73.0002, 3.9998]];
  return {
    features: [
      { tipo: 'estadio', osm: 'way', sport: 'soccer', capacity: '45000', anillos: [estadio] },
      { tipo: 'estadio', osm: 'node', sport: 'football', capacity: '0', lat: 4.6, lon: -74.1 },
      { tipo: 'estadio', osm: 'way', sport: 'basketball', capacity: null, anillos: [estadioOtro] },
      { tipo: 'estadio', osm: 'node', sport: null, capacity: '45.000', lat: 4.6, lon: -74.2 },
      { tipo: 'cancha', osm: 'node', sport: 'soccer', lat: 4.6, lon: -74.1005 },
      { tipo: 'cancha', osm: 'way', sport: 'futbol', anillos: [canchaWay] },
      { tipo: 'cancha', osm: 'node', sport: null, lat: 4.6, lon: -74.05 },
      { tipo: 'cancha', osm: 'node', sport: 'soccer', lat: 4.6, lon: -74.05 },
      { tipo: 'cancha', osm: 'way', sport: 'soccer;athletics', anillos: [canchaDup] },
      { tipo: 'cancha', osm: 'node', sport: 'futsal', lat: 4.6, lon: -74.201 },
      { tipo: 'cancha', osm: 'node', sport: null, lat: 4.6, lon: -74.3 },
      { tipo: 'cancha', osm: 'relation', sport: 'soccer', anillos: [canchaRelacion] },
    ],
  };
}

function clavePermitida(clave, permitidas, ruta) {
  assert.ok(permitidas.has(clave), `clave no permitida en el informe agregado: ${ruta}.${clave}`);
}

const CLAVES_PERMITIDAS = new Set([
  'esquema', 'titulo', 'fuente', 'bron', 'url', 'autor', 'atribucion', 'licencia', 'licencia_url',
  'entrada', 'archivo', 'bytes', 'sha256', 'fecha_replicacion', 'generador', 'lectura',
  'metodo', 'seleccion', 'estadios', 'canchas', 'etiquetas_leidas', 'etiquetas_estructura_relacion',
  'clasificacion_deporte', 'clases', 'futbol', 'desconocido', 'otros', 'futbol_con_otros_deportes',
  'capacidad', 'duplicados', 'regla', 'radio_estadio_m', 'radio_cancha_m', 'punto_representativo',
  'canchas_dentro_de_estadio', 'canchas_cerca_de_estadio_nodo', 'radio_m', 'privacidad', 'reproducibilidad',
  'conteos', 'total', 'por_elemento', 'node', 'way', 'relation', 'por_deporte', 'sin_geometria',
  'valida', 'ausente', 'invalida', 'min', 'max', 'mediana',
  'espacial', 'estadios_con_canchas', 'estadios_con_poligono', 'que_tambien_son_duplicado_de_cancha',
  'estadios_nodo', 'posibles_duplicados', 'grupos', 'elementos', 'exceso', 'pares',
  'pares_por_proximidad', 'pares_por_contencion', 'limitaciones',
]);
const LISTAS_PERMITIDAS = new Set([
  'metodo.etiquetas_leidas',
  'metodo.etiquetas_estructura_relacion',
  'metodo.clasificacion_deporte.clases',
  'limitaciones',
]);

function revisarAgregado(valor, ruta = 'informe') {
  if (Array.isArray(valor)) {
    assert.ok(LISTAS_PERMITIDAS.has(ruta.replace(/^informe\./, '')), `lista no permitida en ${ruta}`);
    for (const item of valor) assert.equal(typeof item, 'string', `la lista ${ruta} debe contener solo texto`);
    return;
  }
  if (valor && typeof valor === 'object') {
    for (const [clave, hijo] of Object.entries(valor)) {
      clavePermitida(clave, CLAVES_PERMITIDAS, ruta);
      revisarAgregado(hijo, `${ruta}.${clave}`);
    }
  }
}

test('el núcleo puro clasifica deporte, capacidad y polígono con lista blanca de etiquetas', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['autoprueba']);
  assert.equal(r.status, 0, r.stderr);
  const datos = JSON.parse(r.stdout);

  assert.deepEqual(datos.clases.soccer, ['futbol', false]);
  assert.deepEqual(datos.clases.football, ['futbol', false]);
  assert.deepEqual(datos.clases.futbol, ['futbol', false]);
  assert.deepEqual(datos.clases['fútbol'], ['futbol', false]);
  assert.deepEqual(datos.clases.mixto, ['futbol', true]);
  assert.deepEqual(datos.clases.futsal, ['otros', false]);
  assert.deepEqual(datos.clases.vacio, ['desconocido', false]);
  assert.deepEqual(datos.clases.none, ['desconocido', false]);

  assert.deepEqual(datos.capacidad.valida, ['valida', 45000]);
  assert.deepEqual(datos.capacidad.ausente, ['ausente', null]);
  assert.deepEqual(datos.capacidad.vacia, ['ausente', null]);
  assert.deepEqual(datos.capacidad.invalida, ['invalida', null]);
  assert.deepEqual(datos.capacidad.cero, ['invalida', null]);

  assert.equal(datos.poligono.centro_dentro, true);
  assert.equal(datos.poligono.fuera, false);
  assert.equal(datos.poligono.borde, true);

  assert.deepEqual(datos.lista_blanca, { capacity: '100', leisure: 'pitch', sport: 'soccer' });
});

test('el centroide de área es exacto en edificios pequeños y se traslada con el anillo', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['autoprueba']);
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(r.stdout).centroide;

  // Unidad de 0.0001 grados (unos 11 m). Tolerancia de 1e-9 grados: con la resta
  // del origen local el error es de redondeo; sobre lon/lat crudos sería de metros.
  const U = 0.0001;
  const LON0 = -74.1;
  const LAT0 = 4.6;
  const cercaDe = (obtido, esperado) => {
    assert.ok(Math.abs(obtido[0] - esperado[0]) <= 1e-9, `lon ${obtido[0]} lejos de ${esperado[0]}`);
    assert.ok(Math.abs(obtido[1] - esperado[1]) <= 1e-9, `lat ${obtido[1]} lejos de ${esperado[1]}`);
  };
  // L de 22 m de lado: centroide ponderado por área a 2.5/3 del lado, no la media de vértices.
  const ele = [LON0 + (2.5 / 3) * U, LAT0 + (2.5 / 3) * U];
  const eleGrande = [LON0 + 6 * U + (2.5 / 3) * 2 * U, LAT0 + (2.5 / 3) * 2 * U];

  cercaDe(c.rectangulo_pequeno, [LON0, LAT0]);
  cercaDe(c.ele_pequeno, ele);
  cercaDe(c.ele_trasladada, [ele[0] - 20, ele[1] + 10]);
  // Segundo anillo disjunto con cuatro veces el área: promedio ponderado por área.
  cercaDe(c.ele_dos_anillos, [(ele[0] + 4 * eleGrande[0]) / 5, (ele[1] + 4 * eleGrande[1]) / 5]);
  // Sin área (tres puntos colineales) se usa la media de los puntos; sin anillos, nada.
  cercaDe(c.sin_area, [LON0 + U, LAT0]);
  assert.equal(c.vacio, null);
});

test('agregado con edificios pequeños agrupa por distancia real y no depende de dónde esté la figura', { skip: SIN_PYTHON }, () => {
  const U = 0.0001;
  const LON0 = -74.1;
  const LAT0 = 4.6;
  const rect = (cx, cy, w, h) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2], [cx - w / 2, cy - h / 2]];
  // Estadio de 66 m x 44 m con tres canchas de 22 m x 11 m dentro: dos a 4.4 m
  // entre sí (posible duplicado a 10 m) y la tercera a 40 m o más de las otras.
  const escenario = (dlon, dlat) => {
    const lon0 = LON0 + dlon;
    const lat0 = LAT0 + dlat;
    return {
      features: [
        { tipo: 'estadio', osm: 'way', sport: 'soccer', anillos: [rect(lon0, lat0, 12 * U, 8 * U)] },
        { tipo: 'cancha', osm: 'way', sport: 'soccer', anillos: [rect(lon0 - 2 * U, lat0, 2 * U, U)] },
        { tipo: 'cancha', osm: 'way', sport: 'soccer', anillos: [rect(lon0 - 1.6 * U, lat0, 2 * U, U)] },
        { tipo: 'cancha', osm: 'way', sport: 'futsal', anillos: [rect(lon0 + 2 * U, lat0, 2 * U, U)] },
      ],
    };
  };
  const correr = (esc) => {
    const r = correrPython(RUTA_NUCLEO, ['fixture', '-'], { input: JSON.stringify(esc) });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };

  const a = correr(escenario(0, 0));
  const d = a.espacial.posibles_duplicados.canchas;
  assert.deepEqual(
    { grupos: d.grupos, elementos: d.elementos, exceso: d.exceso, pares: d.pares, prox: d.pares_por_proximidad, cont: d.pares_por_contencion, radio: d.radio_m },
    { grupos: 1, elementos: 2, exceso: 1, pares: 1, prox: 1, cont: 1, radio: 10 },
  );
  const dentro = a.espacial.canchas_dentro_de_estadio;
  assert.equal(dentro.total, 3);
  assert.deepEqual(dentro.por_deporte, { futbol: 2, desconocido: 0, otros: 1 });
  assert.equal(dentro.estadios_con_canchas, 1);
  assert.equal(dentro.estadios_con_poligono, 1);
  assert.equal(dentro.que_tambien_son_duplicado_de_cancha, 2);

  // La misma figura 10 grados al este y 5 al sur da exactamente el mismo agregado.
  assert.deepEqual(correr(escenario(10, -5)), a);
});

test('agregado sintético separa fútbol, desconocido y otros, capacidad, duplicados y canchas dentro de estadio', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['fixture', '-'], { input: JSON.stringify(featuresSinteticas()) });
  assert.equal(r.status, 0, r.stderr);
  const a = JSON.parse(r.stdout);

  assert.equal(a.conteos.estadios.total, 4);
  assert.deepEqual(a.conteos.estadios.por_elemento, { node: 2, way: 2, relation: 0 });
  assert.deepEqual(a.conteos.estadios.por_deporte, { futbol: 2, desconocido: 1, otros: 1 });
  assert.equal(a.conteos.estadios.futbol_con_otros_deportes, 0);
  assert.equal(a.conteos.estadios.sin_geometria, 0);
  assert.equal(a.conteos.canchas.total, 8);
  assert.deepEqual(a.conteos.canchas.por_elemento, { node: 5, way: 2, relation: 1 });
  assert.deepEqual(a.conteos.canchas.por_deporte, { futbol: 5, desconocido: 2, otros: 1 });
  assert.equal(a.conteos.canchas.futbol_con_otros_deportes, 1);
  assert.equal(a.conteos.canchas.sin_geometria, 0);

  assert.equal(a.capacidad.valida, 1);
  assert.equal(a.capacidad.ausente, 1);
  assert.equal(a.capacidad.invalida, 2);
  assert.equal(a.capacidad.min, 45000);
  assert.equal(a.capacidad.max, 45000);
  assert.equal(a.capacidad.mediana, 45000);

  const dentro = a.espacial.canchas_dentro_de_estadio;
  assert.equal(dentro.total, 3);
  assert.deepEqual(dentro.por_deporte, { futbol: 2, desconocido: 1, otros: 0 });
  assert.equal(dentro.estadios_con_canchas, 2);
  assert.equal(dentro.estadios_con_poligono, 2);
  assert.equal(dentro.que_tambien_son_duplicado_de_cancha, 0);

  const cerca = a.espacial.canchas_cerca_de_estadio_nodo;
  assert.equal(cerca.radio_m, 150);
  assert.equal(cerca.total, 1);
  assert.deepEqual(cerca.por_deporte, { futbol: 0, desconocido: 0, otros: 1 });
  assert.equal(cerca.estadios_nodo, 2);

  const dEst = a.espacial.posibles_duplicados.estadios;
  assert.deepEqual(
    { grupos: dEst.grupos, elementos: dEst.elementos, exceso: dEst.exceso, pares: dEst.pares, prox: dEst.pares_por_proximidad, cont: dEst.pares_por_contencion, radio: dEst.radio_m },
    { grupos: 1, elementos: 2, exceso: 1, pares: 1, prox: 1, cont: 1, radio: 50 },
  );
  const dCan = a.espacial.posibles_duplicados.canchas;
  assert.deepEqual(
    { grupos: dCan.grupos, elementos: dCan.elementos, exceso: dCan.exceso, pares: dCan.pares, prox: dCan.pares_por_proximidad, cont: dCan.pares_por_contencion, radio: dCan.radio_m },
    { grupos: 1, elementos: 3, exceso: 2, pares: 3, prox: 3, cont: 2, radio: 10 },
  );
  assert.equal(a.espacial.sin_geometria.estadios, 0);
  assert.equal(a.espacial.sin_geometria.canchas, 0);

  // Los totales por clase y el exceso de duplicados son coherentes.
  for (const nombre of ['estadios', 'canchas']) {
    const c = a.conteos[nombre];
    assert.equal(Object.values(c.por_deporte).reduce((x, y) => x + y, 0), c.total);
    assert.equal(Object.values(c.por_elemento).reduce((x, y) => x + y, 0), c.total);
  }
  for (const tipo of ['estadios', 'canchas']) {
    const d = a.espacial.posibles_duplicados[tipo];
    assert.equal(d.exceso, d.elementos - d.grupos);
  }
});

test('el método declara la lista blanca de etiquetas y la licencia ODbL sin leer el PBF', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_INFORME_PY, ['--metodo', '--pbf', '/ruta/que/no/existe.osm.pbf']);
  assert.equal(r.status, 0, r.stderr);
  const datos = JSON.parse(r.stdout);
  assert.deepEqual(datos.metodo.etiquetas_leidas, ['leisure', 'sport', 'capacity']);
  assert.deepEqual(datos.metodo.etiquetas_estructura_relacion, ['type']);
  assert.deepEqual(datos.metodo.clasificacion_deporte.clases, ['futbol', 'desconocido', 'otros']);
  assert.match(datos.metodo.privacidad, /no se leen ni escriben nombres/i);
  assert.equal(datos.fuente.licencia, 'ODbL 1.0');
  assert.equal(datos.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.match(datos.fuente.atribucion, /OpenStreetMap contributors/);
  assert.equal(datos.metodo.duplicados.radio_estadio_m, 50);
  assert.equal(datos.metodo.duplicados.radio_cancha_m, 10);
});

test('el informe agregado comprometido tiene metadatos, sumas coherentes y solo agregados', () => {
  const texto = readFileSync(RUTA_JSON, 'utf8');
  const inf = JSON.parse(texto);
  revisarAgregado(inf);

  assert.equal(inf.esquema, 1);
  assert.equal(inf.titulo, 'Estadios y canchas de todos los deportes en Colombia: conteo agregado de OpenStreetMap');
  assert.doesNotMatch(inf.titulo, /de fútbol en Colombia/, 'el título cubre todos los deportes');
  assert.equal(inf.fuente.licencia, 'ODbL 1.0');
  assert.equal(inf.fuente.licencia_url, 'https://www.openstreetmap.org/copyright');
  assert.match(inf.fuente.autor, /OpenStreetMap contributors/);
  assert.match(inf.fuente.atribucion, /OpenStreetMap contributors.*ODbL 1\.0/);
  assert.equal(inf.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.equal(inf.entrada.archivo, 'co.osm.pbf');
  assert.match(inf.entrada.sha256, SHA256);
  assert.match(inf.entrada.fecha_replicacion, FECHA);
  assert.ok(inf.entrada.bytes > 0);
  assert.equal(inf.entrada.lectura, 'local, solo lectura');
  assert.ok(!texto.includes(['', 'Users', ''].join('/')), 'el informe no debe incluir rutas locales');

  for (const nombre of ['estadios', 'canchas']) {
    const c = inf.conteos[nombre];
    assert.ok(c.total > 0);
    assert.deepEqual(Object.keys(c.por_elemento).sort(), ['node', 'relation', 'way']);
    assert.deepEqual(Object.keys(c.por_deporte).sort(), ['desconocido', 'futbol', 'otros']);
    assert.equal(Object.values(c.por_elemento).reduce((x, y) => x + y, 0), c.total);
    assert.equal(Object.values(c.por_deporte).reduce((x, y) => x + y, 0), c.total);
    assert.ok(c.futbol_con_otros_deportes <= c.por_deporte.futbol);
    assert.ok(c.sin_geometria <= c.total);
    assert.equal(inf.espacial.sin_geometria[nombre], c.sin_geometria);
  }

  const cap = inf.capacidad;
  assert.equal(cap.valida + cap.ausente + cap.invalida, inf.conteos.estadios.total);
  assert.equal(inf.metodo.privacidad.includes('teléfonos'), true);

  const dentro = inf.espacial.canchas_dentro_de_estadio;
  assert.equal(Object.values(dentro.por_deporte).reduce((x, y) => x + y, 0), dentro.total);
  assert.ok(dentro.total <= inf.conteos.canchas.total);
  assert.ok(dentro.estadios_con_canchas <= dentro.estadios_con_poligono);
  assert.ok(dentro.que_tambien_son_duplicado_de_cancha <= dentro.total);

  const cerca = inf.espacial.canchas_cerca_de_estadio_nodo;
  assert.equal(cerca.radio_m, 150);
  assert.equal(Object.values(cerca.por_deporte).reduce((x, y) => x + y, 0), cerca.total);
  assert.ok(cerca.estadios_nodo <= inf.conteos.estadios.por_elemento.node);

  for (const tipo of ['estadios', 'canchas']) {
    const d = inf.espacial.posibles_duplicados[tipo];
    assert.equal(d.exceso, d.elementos - d.grupos);
    assert.ok(d.grupos >= 0 && d.elementos >= 2 * d.grupos);
    assert.ok(d.pares >= d.grupos);
    assert.ok(d.pares_por_proximidad <= d.pares);
    assert.ok(d.pares_por_contencion <= d.pares);
    assert.ok(d.radio_m > 0);
  }
  assert.equal(inf.espacial.posibles_duplicados.estadios.radio_m, 50);
  assert.equal(inf.espacial.posibles_duplicados.canchas.radio_m, 10);
  assert.ok(Array.isArray(inf.limitaciones) && inf.limitaciones.length >= 5);
  assert.ok(
    inf.limitaciones.some((l) => /building=stadium/.test(l) && /sin etiqueta leisure/.test(l) && /fuera de la selección/.test(l)),
    'debe declarar que building=stadium sin leisure queda fuera de la selección',
  );
});

test('el informe legible cita PBF, SHA256, fuente, ODbL y atribución sin raya larga ni contactos', () => {
  const md = readFileSync(RUTA_MD, 'utf8');
  const inf = JSON.parse(readFileSync(RUTA_JSON, 'utf8'));
  assert.match(md, /^# Estadios y canchas de todos los deportes en Colombia/m);
  assert.doesNotMatch(md, /^# .*de fútbol en Colombia/m, 'el título no puede limitarse al fútbol');
  assert.match(md, /building=stadium, sin etiqueta leisure, queda fuera de la selección/);
  assert.ok(md.includes(inf.entrada.sha256));
  assert.ok(md.includes(inf.entrada.fecha_replicacion));
  assert.ok(md.includes(inf.fuente.url));
  assert.ok(md.includes('ODbL 1.0'));
  assert.ok(md.includes('© OpenStreetMap contributors'));
  assert.ok(md.includes('no se redistribuye una base de elementos'));
  assert.ok(!md.includes('\u2014'), 'no debe contener raya larga');
  assert.doesNotMatch(md, /[\w.+-]+@[\w-]+\.[\w.-]+/, 'correo electrónico');
  assert.doesNotMatch(md, /\b[36]\d{9}\b/, 'teléfono colombiano');
  assert.ok(!md.includes(['', 'Users', ''].join('/')), 'no debe incluir rutas locales');
  assert.match(md, /node --test test\/estadios\.test\.mjs/);
});

test('resumen.py regenera INFORME.md idéntico y rechaza informes con licencia o sumas inválidas', { skip: SIN_PYTHON }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'estadios-test-'));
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
    copia.conteos.estadios.total += 1;
    writeFileSync(malasSumas, JSON.stringify(copia));
    const rSuma = correrPython(RUTA_RESUMEN_PY, ['--informe', malasSumas, '--salida', join(dir, 'no2.md')]);
    assert.notEqual(rSuma.status, 0);
    assert.match(rSuma.stderr, /suman/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los archivos del módulo respetan el límite de 5 MB', () => {
  for (const ruta of [RUTA_NUCLEO, RUTA_INFORME_PY, RUTA_RESUMEN_PY, RUTA_JSON, RUTA_MD]) {
    assert.ok(statSync(ruta).size <= 5 * 1024 * 1024, `${ruta} supera 5 MB`);
  }
});
