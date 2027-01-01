// Pruebas del análisis agregado de tourism=zoo y tourism=aquarium en Colombia.
// Todo lo sintético vive en scripts/recintos/ejemplo.osm o en JSON en memoria.
// No se necesita el PBF de Colombia, ni red, ni pyosmium para las pruebas puras.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const DIR = join(RAIZ, 'scripts', 'recintos');
const RUTA_NUCLEO = join(DIR, 'nucleo.py');
const RUTA_INFORME_PY = join(DIR, 'informe.py');
const RUTA_RESUMEN_PY = join(DIR, 'resumen.py');
const RUTA_JSON = join(DIR, 'informe.json');
const RUTA_MD = join(DIR, 'INFORME.md');
const RUTA_EJEMPLO = join(DIR, 'ejemplo.osm');
const SHA256 = /^[0-9a-f]{64}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const ID_OSM = /^[nwr]\d+$/;

function buscarPython() {
  const candidatos = [
    process.env.RECINTOS_PYTHON,
    process.env.QUYCA_PYTHON,
    join(homedir(), 'projects', 'quyca-tools', 'venv', 'bin', 'python'),
    'python3',
    'python',
  ].filter(Boolean);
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

let pythonConOsmiumCache;
function pythonConOsmium() {
  if (pythonConOsmiumCache !== undefined) return pythonConOsmiumCache;
  const candidatos = [
    process.env.RECINTOS_PYTHON,
    process.env.QUYCA_PYTHON,
    join(homedir(), 'projects', 'quyca-tools', 'venv', 'bin', 'python'),
    'python3',
  ].filter(Boolean);
  pythonConOsmiumCache = null;
  for (const c of candidatos) {
    const r = spawnSync(c, ['-c', 'import osmium'], { encoding: 'utf8' });
    if (r.status === 0) {
      pythonConOsmiumCache = c;
      break;
    }
  }
  return pythonConOsmiumCache;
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

function cuadrado(lon, lat, lado) {
  const d = lado / 2;
  return [
    [lon - d, lat - d],
    [lon + d, lat - d],
    [lon + d, lat + d],
    [lon - d, lat + d],
    [lon - d, lat - d],
  ];
}

function featuresSinteticas() {
  const features = [
    // 0: polígono grande sin subtipo que contiene 1, 2, 3 y 19.
    { tipo: 'way', tourism: 'zoo', subtipo: null, anillos: [cuadrado(-74.10, 4.60, 0.02)] },
    // 1: nodo con subtipo de recinto dentro del parque 0.
    { tipo: 'node', tourism: 'zoo', subtipo: 'enclosure', lat: 4.606, lon: -74.106 },
    // 2: aviario explícito, pequeño, dentro del parque 0 y contiene al nodo 3.
    { tipo: 'way', tourism: 'zoo', subtipo: 'aviary', anillos: [cuadrado(-74.105, 4.605, 0.0005)] },
    // 3: nodo dentro del aviario 2 y del parque 0.
    { tipo: 'node', tourism: 'zoo', subtipo: null, lat: 4.605, lon: -74.105 },
    // 4 y 5: dos nodos de acuario a unos 11 m, unidos a cualquier radio.
    { tipo: 'node', tourism: 'aquarium', subtipo: null, lat: 4.20, lon: -74.20 },
    { tipo: 'node', tourism: 'aquarium', subtipo: null, lat: 4.20, lon: -74.1999 },
    // 6 y 7: lejos entre sí, unidos solo por una relación explícita.
    { tipo: 'node', tourism: 'zoo', subtipo: null, lat: 4.50, lon: -73.50 },
    { tipo: 'way', tourism: 'zoo', subtipo: null, anillos: [cuadrado(-72.90, 4.40, 0.0005)] },
    // 8: polígono grande con subtipo explícito de parque.
    { tipo: 'way', tourism: 'zoo', subtipo: 'wildlife_park', anillos: [cuadrado(-73.00, 4.00, 0.02)] },
    // 9: nodo con subtipo explícito de parque.
    { tipo: 'node', tourism: 'zoo', subtipo: 'petting_zoo', lat: 3.00, lon: -72.00 },
    // 10: polígono pequeño con subtipo explícito de recinto.
    { tipo: 'way', tourism: 'zoo', subtipo: 'reptile', anillos: [cuadrado(-71.00, 2.00, 0.0005)] },
    // 11: polígono mediano aislado, sin evidencia de parque ni recinto.
    { tipo: 'way', tourism: 'zoo', subtipo: null, anillos: [cuadrado(-70.20, 1.50, 0.0025)] },
    // 12: polígono pequeño aislado.
    { tipo: 'way', tourism: 'zoo', subtipo: null, anillos: [cuadrado(-69.50, 1.20, 0.0005)] },
    // 13: nodo con subtipo desconocido, contado como otro.
    { tipo: 'node', tourism: 'zoo', subtipo: 'mixto_raro', lat: 1.00, lon: -69.00 },
    // 14: relación site de acuario sin polígono, con punto representativo.
    { tipo: 'relation', tourism: 'aquarium', subtipo: null, type: 'site', lat: 0.80, lon: -68.50 },
    // 15, 16 y 17: cadena de tres polígonos pequeños a 167 m entre vecinos.
    { tipo: 'way', tourism: 'zoo', subtipo: null, anillos: [cuadrado(-68.00, 1.00, 0.0005)] },
    { tipo: 'way', tourism: 'zoo', subtipo: null, anillos: [cuadrado(-67.9985, 1.00, 0.0005)] },
    { tipo: 'way', tourism: 'zoo', subtipo: null, anillos: [cuadrado(-67.997, 1.00, 0.0005)] },
    // 18: nodo suelto lejano.
    { tipo: 'node', tourism: 'zoo', subtipo: null, lat: 1.00, lon: -66.00 },
    // 19: nodo de acuario dentro del parque 0.
    { tipo: 'node', tourism: 'aquarium', subtipo: null, lat: 4.595, lon: -74.105 },
    // 20: vía sin nodos ni geometría utilizable.
    { tipo: 'way', tourism: 'zoo', subtipo: null },
  ];
  return { features, relaciones: [[6, 7]] };
}

function clavePermitida(clave, ruta) {
  const dinamicas = new Set([
    'informe.conteos.por_subtipo_zoo',
    'informe.conteos.por_subtipo_aquarium',
    'informe.relaciones.por_type',
    'informe.contencion.pares_por_tipo',
    'informe.geometria.area_sensibilidad_m2',
    'informe.grupos.por_radio',
    'informe.papel.por_radio',
    'informe.papel.clases_por_radio',
  ]);
  if (dinamicas.has(ruta)) return true;
  if (/^informe\.grupos\.por_radio\.[^.]+\.tamanos$/.test(ruta)) return true;
  return CLAVES_PERMITIDAS.has(clave);
}

const CLAVES_PERMITIDAS = new Set([
  'esquema', 'titulo', 'fuente', 'bron', 'url', 'autor', 'atribucion', 'licencia', 'licencia_url',
  'entrada', 'archivo', 'bytes', 'sha256', 'fecha_replicacion', 'generador', 'lectura',
  'metodo', 'seleccion', 'candidatos', 'etiquetas_leidas', 'etiquetas_estructura_relacion',
  'reglas_papel', 'roles', 'radios', 'radios_m', 'radio_m', 'radio_base_m', 'regla', 'contencion', 'area', 'privacidad',
  'no_inferencia', 'reproducibilidad', 'grupos_radios_m', 'clases', 'precedencia', 'punto_representativo',
  'conteos', 'total', 'por_tipo', 'node', 'way', 'relation', 'por_turismo', 'zoo', 'aquarium',
  'por_tipo_y_turismo', 'por_subtipo_zoo', 'por_subtipo_aquarium', 'por_clase_subtipo',
  'recinto', 'parque', 'otro', 'sin_subtipo', '(sin subtipo)',
  'geometria', 'con_poligono', 'sin_poligono_con_punto', 'sin_geometria', 'area_bandas',
  'sin_poligono', 'menos_1000', '1000_a_10000', '10000_a_100000', '100000_o_mas',
  'area_sensibilidad_m2',
  'pares_dirigidos', 'elementos_dentro_de_otro', 'elementos_que_contienen', 'elementos_en_ambos',
  'pares_por_tipo',
  'relaciones', 'candidatas_osm', 'por_type', 'relaciones_con_miembros_candidatos',
  'candidatos_miembro_de_relacion', 'relaciones_que_agrupan_varios_candidatos',
  'candidatos_agrupados_por_relacion',
  'grupos', 'por_radio', 'pares', 'pares_por_proximidad', 'pares_por_contencion',
  'pares_por_relacion_explicita', 'elementos_en_grupos', 'exceso', 'sitios_candidatos',
  'tamanos', 'nota',
  'papel', 'clases_por_radio', 'clases_por_turismo_base', 'parque_candidato', 'recinto_candidato',
  'indeterminado', 'recinto_explicito', 'parque_explicito', 'parque_por_contencion',
  'parque_por_tamano', 'poligono_solapado', 'recinto_por_contencion', 'recinto_por_grupo',
  'poligono_mediano', 'poligono_pequeno', 'punto_suelto',
  'limitaciones', '300', 'multipolygon', 'site', 'way_node', 'way_way', 'node_node',
  'relation_node', 'relation_way', 'relation_relation', 'node_way', 'way_relation', 'node_relation',
]);

const LISTAS_PERMITIDAS = new Set([
  'informe.metodo.etiquetas_leidas',
  'informe.metodo.etiquetas_estructura_relacion',
  'informe.metodo.reglas_papel.roles',
  'informe.metodo.grupos_radios_m',
  'informe.metodo.grupos.radios_m',
  'informe.grupos.radios_m',
  'informe.papel.roles',
  'informe.limitaciones',
]);

const CLAVES_PROHIBIDAS = new Set([
  'name', 'nombre', 'phone', 'telefono', 'teléfono', 'email', 'correo', 'website', 'web',
  'operator', 'operador', 'owner', 'propietario', 'opening_hours', 'species', 'species:wikidata',
  'species:wikipedia', 'addr', 'addr:street', 'addr:city', 'lat', 'lon', 'latitud', 'longitud',
  'coordenadas', 'osm', 'id', 'oid', 'wikidata', 'wikipedia',
]);

function revisarAgregado(valor, ruta = 'informe', hallados = []) {
  if (Array.isArray(valor)) {
    if (!LISTAS_PERMITIDAS.has(ruta)) {
      hallados.push(`${ruta}: lista no permitida`);
      return hallados;
    }
    for (const item of valor) {
      if (!['string', 'number'].includes(typeof item)) hallados.push(`${ruta}: elemento no textual`);
    }
    return hallados;
  }
  if (valor && typeof valor === 'object') {
    for (const [clave, hijo] of Object.entries(valor)) {
      if (CLAVES_PROHIBIDAS.has(clave)) hallados.push(`${ruta}.${clave}: clave prohibida`);
      if (!clavePermitida(clave, ruta)) hallados.push(`${ruta}.${clave}: clave no permitida`);
      revisarAgregado(hijo, `${ruta}.${clave}`, hallados);
    }
  } else if (typeof valor === 'string' && ID_OSM.test(valor)) {
    hallados.push(`${ruta}=${valor}: identificador OSM`);
  }
  return hallados;
}

function revisarPrivacidad(valor, ruta = '$', hallados = []) {
  if (Array.isArray(valor)) {
    valor.forEach((v, i) => revisarPrivacidad(v, `${ruta}[${i}]`, hallados));
  } else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      if (CLAVES_PROHIBIDAS.has(k)) hallados.push(`${ruta}.${k}`);
      revisarPrivacidad(v, `${ruta}.${k}`, hallados);
    }
  } else if (typeof valor === 'string' && ID_OSM.test(valor)) {
    hallados.push(`${ruta}=${valor}`);
  }
  return hallados;
}

test('el núcleo puro clasifica subtipos, bandas de área, polígonos y lista blanca', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['autoprueba']);
  assert.equal(r.status, 0, r.stderr);
  const d = JSON.parse(r.stdout);

  assert.deepEqual(d.subtipo, {
    enclosure: 'recinto',
    aviary: 'recinto',
    reptile: 'recinto',
    butterfly: 'recinto',
    wildlife_park: 'parque',
    petting_zoo: 'parque',
    raro: 'otro',
    none: 'sin_subtipo',
  });
  assert.deepEqual(d.bandas, {
    none: 'sin_poligono',
    cero: 'sin_poligono',
    menos_1000: 'menos_1000',
    borde_1000: '1000_a_10000',
    menos_10000: '1000_a_10000',
    borde_10000: '10000_a_100000',
    menos_100000: '10000_a_100000',
    borde_100000: '100000_o_mas',
  });
  assert.equal(d.poligono.centro_dentro, true);
  assert.equal(d.poligono.fuera, false);
  assert.equal(d.poligono.borde, true);
  assert.deepEqual(d.lista_blanca, { aquarium: null, tourism: 'zoo', zoo: 'Enclosure' });
  assert.deepEqual(d.etiquetas_permitidas, ['aquarium', 'tourism', 'zoo']);
  assert.ok(d.area_cuadrado_m2 > 1150000 && d.area_cuadrado_m2 < 1300000, `área fuera de rango: ${d.area_cuadrado_m2}`);
  assert.equal(d.candidato.subtipo, 'enclosure');
  assert.equal(d.candidato.tourism, 'zoo');
  assert.equal(d.no_candidato, null);
  assert.deepEqual(d.coser, [[1, 2, 3, 4, 1]]);
});

test('el centroide de área de un cuadrado de 5 m en longitud colombiana y de una copia desplazada coincide con su centro y el área es 25 m2', { skip: SIN_PYTHON }, () => {
  // Regresión del issue 169: con grados absolutos (lon -74) el centroide de un
  // anillo de 5 m se desviaba unos 50 m y un anillo degenerado daba cualquier punto.
  const r = correrPython(RUTA_NUCLEO, ['autoprueba']);
  assert.equal(r.status, 0, r.stderr);
  const d = JSON.parse(r.stdout).centroide;
  const [dx, dy] = d.desplazamiento;
  assert.ok(Math.abs(dx) > 1 && Math.abs(dy) > 1, 'la copia debe estar desplazada');
  assert.equal(d.lado_m, 5);
  assert.ok(d.error_5m_m < 0.001, `centroide del cuadrado de 5 m desviado ${d.error_5m_m} m`);
  assert.ok(d.error_copia_m < 0.001, `centroide de la copia desplazada desviado ${d.error_copia_m} m`);
  assert.ok(d.error_degenerado_m < 0.001, `centroide del anillo degenerado desviado ${d.error_degenerado_m} m`);
  assert.ok(Math.abs(d.area_5m_m2 - 25) < 1e-6, `área del cuadrado de 5 m: ${d.area_5m_m2}`);
  assert.equal(d.area_degenerado_m2, 0);
  // La copia conserva el ancho angular; en latitud distinta mide 5 m de alto y
  // 5 m * cos(latitud_copia) / cos(latitud_original) de ancho.
  const esperadaCopia = 25 * Math.cos(d.latitud_copia * Math.PI / 180) / Math.cos(d.latitud_original * Math.PI / 180);
  assert.ok(Math.abs(d.area_copia_m2 - esperadaCopia) < 1e-6, `área de la copia: ${d.area_copia_m2}, esperada ${esperadaCopia}`);
});

test('agregado sintético separa turismo, subtipos, geometría, contención, relaciones, grupos y papel', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_NUCLEO, ['fixture', '-'], { input: JSON.stringify(featuresSinteticas()) });
  assert.equal(r.status, 0, r.stderr);
  const a = JSON.parse(r.stdout);

  assert.equal(a.conteos.total, 21);
  assert.deepEqual(a.conteos.por_tipo, { node: 9, way: 11, relation: 1 });
  assert.deepEqual(a.conteos.por_turismo, { zoo: 17, aquarium: 4 });
  assert.deepEqual(a.conteos.por_tipo_y_turismo, {
    zoo: { node: 6, way: 11, relation: 0 },
    aquarium: { node: 3, way: 0, relation: 1 },
  });
  assert.deepEqual(a.conteos.por_subtipo_zoo, {
    '(sin subtipo)': 11,
    aviary: 1,
    enclosure: 1,
    otro: 1,
    petting_zoo: 1,
    reptile: 1,
    wildlife_park: 1,
  });
  assert.deepEqual(a.conteos.por_subtipo_aquarium, { '(sin subtipo)': 4 });
  assert.deepEqual(a.conteos.por_clase_subtipo, { recinto: 3, parque: 2, otro: 1, sin_subtipo: 15 });

  assert.equal(a.geometria.con_poligono, 10);
  assert.equal(a.geometria.sin_poligono_con_punto, 10);
  assert.equal(a.geometria.sin_geometria, 1);
  assert.deepEqual(a.geometria.area_bandas, {
    sin_poligono: 11,
    menos_1000: 0,
    '1000_a_10000': 7,
    '10000_a_100000': 1,
    '100000_o_mas': 2,
  });
  assert.deepEqual(a.geometria.area_sensibilidad_m2, {
    500: 0, 1000: 0, 2000: 0, 5000: 7, 10000: 7, 20000: 7,
    50000: 7, 100000: 8, 200000: 8, 500000: 8, 1000000: 8,
  });

  assert.deepEqual(a.contencion, {
    pares_dirigidos: 5,
    elementos_dentro_de_otro: 4,
    elementos_que_contienen: 2,
    elementos_en_ambos: 1,
    pares_por_tipo: { way_node: 4, way_way: 1 },
  });

  assert.deepEqual(a.relaciones, {
    candidatas_osm: 1,
    por_type: { site: 1 },
    relaciones_con_miembros_candidatos: 1,
    candidatos_miembro_de_relacion: 2,
    relaciones_que_agrupan_varios_candidatos: 1,
    candidatos_agrupados_por_relacion: 2,
  });

  assert.equal(a.grupos.radio_base_m, 250);
  assert.deepEqual(a.grupos.radios_m, [100, 250, 500]);
  const g100 = a.grupos.por_radio['100'];
  const g250 = a.grupos.por_radio['250'];
  const g500 = a.grupos.por_radio['500'];
  assert.deepEqual(
    { p: g100.pares, pr: g100.pares_por_proximidad, c: g100.pares_por_contencion, re: g100.pares_por_relacion_explicita, g: g100.grupos, e: g100.elementos_en_grupos, x: g100.exceso, s: g100.sitios_candidatos },
    { p: 7, pr: 2, c: 5, re: 1, g: 3, e: 9, x: 6, s: 15 },
  );
  assert.deepEqual(
    { p: g250.pares, pr: g250.pares_por_proximidad, c: g250.pares_por_contencion, re: g250.pares_por_relacion_explicita, g: g250.grupos, e: g250.elementos_en_grupos, x: g250.exceso, s: g250.sitios_candidatos },
    { p: 11, pr: 6, c: 5, re: 1, g: 4, e: 12, x: 8, s: 13 },
  );
  assert.deepEqual(
    { p: g500.pares, pr: g500.pares_por_proximidad, c: g500.pares_por_contencion, re: g500.pares_por_relacion_explicita, g: g500.grupos, e: g500.elementos_en_grupos, x: g500.exceso, s: g500.sitios_candidatos },
    { p: 12, pr: 7, c: 5, re: 1, g: 4, e: 12, x: 8, s: 13 },
  );
  assert.deepEqual(g100.tamanos, { 2: 2, 5: 1 });
  assert.deepEqual(g250.tamanos, { 2: 2, 3: 1, 5: 1 });
  assert.deepEqual(g500.tamanos, { 2: 2, 3: 1, 5: 1 });

  const roles250 = a.papel.por_radio['250'];
  assert.deepEqual(roles250, {
    recinto_explicito: 3,
    parque_explicito: 2,
    parque_por_contencion: 1,
    parque_por_tamano: 0,
    poligono_solapado: 0,
    recinto_por_contencion: 2,
    recinto_por_grupo: 7,
    poligono_mediano: 1,
    poligono_pequeno: 1,
    punto_suelto: 3,
    sin_geometria: 1,
  });
  const roles100 = a.papel.por_radio['100'];
  assert.equal(roles100.recinto_por_grupo, 4);
  assert.equal(roles100.poligono_pequeno, 4);
  assert.deepEqual(a.papel.por_radio['500'], roles250);
  assert.deepEqual(a.papel.clases_por_radio['250'], {
    parque_candidato: 3,
    recinto_candidato: 12,
    indeterminado: 5,
    sin_geometria: 1,
  });
  assert.deepEqual(a.papel.clases_por_radio['100'], {
    parque_candidato: 3,
    recinto_candidato: 9,
    indeterminado: 8,
    sin_geometria: 1,
  });
  assert.deepEqual(a.papel.clases_por_turismo_base, {
    zoo: { parque_candidato: 3, recinto_candidato: 9, indeterminado: 4, sin_geometria: 1 },
    aquarium: { parque_candidato: 0, recinto_candidato: 3, indeterminado: 1, sin_geometria: 0 },
  });

  for (const radio of ['100', '250', '500']) {
    const roles = a.papel.por_radio[radio];
    assert.equal(Object.values(roles).reduce((x, y) => x + y, 0), a.conteos.total);
    const clases = a.papel.clases_por_radio[radio];
    assert.equal(Object.values(clases).reduce((x, y) => x + y, 0), a.conteos.total);
    const g = a.grupos.por_radio[radio];
    assert.equal(g.exceso, g.elementos_en_grupos - g.grupos);
    assert.equal(g.sitios_candidatos, a.conteos.total - g.elementos_en_grupos + g.grupos);
  }
  assert.equal(Object.values(a.conteos.por_tipo).reduce((x, y) => x + y, 0), a.conteos.total);
  assert.equal(Object.values(a.conteos.por_turismo).reduce((x, y) => x + y, 0), a.conteos.total);
  assert.equal(Object.values(a.conteos.por_clase_subtipo).reduce((x, y) => x + y, 0), a.conteos.total);
  assert.equal(Object.values(a.geometria.area_bandas).reduce((x, y) => x + y, 0), a.conteos.total);
  assert.deepEqual(revisarPrivacidad(a), []);
});

test('el método declara lista blanca, reglas y licencia ODbL sin leer el PBF', { skip: SIN_PYTHON }, () => {
  const r = correrPython(RUTA_INFORME_PY, ['--metodo', '--pbf', '/ruta/que/no/existe.osm.pbf']);
  assert.equal(r.status, 0, r.stderr);
  const d = JSON.parse(r.stdout);
  assert.equal(d.esquema, 1);
  assert.deepEqual(d.metodo.etiquetas_leidas, ['tourism', 'zoo', 'aquarium']);
  assert.deepEqual(d.metodo.etiquetas_estructura_relacion, ['type']);
  assert.deepEqual(d.metodo.grupos.radios_m, [100, 250, 500]);
  assert.equal(d.metodo.grupos.radio_base_m, 250);
  assert.match(d.metodo.privacidad, /no se leen ni escriben nombres/i);
  assert.match(d.metodo.privacidad, /species/i);
  assert.match(d.metodo.no_inferencia, /especies/i);
  assert.match(d.metodo.no_inferencia, /horarios/i);
  assert.equal(d.fuente.licencia, 'ODbL 1.0');
  assert.equal(d.fuente.licencia_url, 'https://www.openstreetmap.org/copyright');
  assert.match(d.fuente.atribucion, /OpenStreetMap contributors/);
  assert.ok(d.metodo.reglas_papel.roles.includes('parque_por_contencion'));
  assert.ok(d.metodo.reglas_papel.roles.includes('recinto_por_grupo'));
});

test('el informe agregado comprometido tiene metadatos, ODbL, sumas coherentes y solo agregados', () => {
  assert.ok(existsSync(RUTA_JSON), 'falta scripts/recintos/informe.json');
  const texto = readFileSync(RUTA_JSON, 'utf8');
  const inf = JSON.parse(texto);
  assert.deepEqual(revisarAgregado(inf), []);
  assert.deepEqual(revisarPrivacidad(inf), []);

  assert.equal(inf.esquema, 1);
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
  assert.ok(!texto.includes('-74.'), 'el informe no debe incluir coordenadas');

  const c = inf.conteos;
  assert.equal(c.total, 104);
  assert.deepEqual(c.por_tipo, { node: 35, way: 63, relation: 6 });
  assert.deepEqual(c.por_turismo, { zoo: 77, aquarium: 27 });
  assert.deepEqual(c.por_tipo_y_turismo, {
    zoo: { node: 11, way: 61, relation: 5 },
    aquarium: { node: 24, way: 2, relation: 1 },
  });
  assert.deepEqual(c.por_subtipo_zoo, {
    '(sin subtipo)': 57,
    aviary: 2,
    butterfly: 1,
    enclosure: 4,
    petting_zoo: 4,
    reptile: 1,
    wildlife_park: 8,
  });
  assert.deepEqual(c.por_subtipo_aquarium, { '(sin subtipo)': 27 });
  assert.deepEqual(c.por_clase_subtipo, { recinto: 8, parque: 12, otro: 0, sin_subtipo: 84 });
  assert.equal(Object.values(c.por_tipo).reduce((x, y) => x + y, 0), c.total);
  assert.equal(Object.values(c.por_turismo).reduce((x, y) => x + y, 0), c.total);
  assert.equal(Object.values(c.por_clase_subtipo).reduce((x, y) => x + y, 0), c.total);
  assert.equal(Object.values(c.por_subtipo_zoo).reduce((x, y) => x + y, 0), c.por_turismo.zoo);
  assert.equal(Object.values(c.por_subtipo_aquarium).reduce((x, y) => x + y, 0), c.por_turismo.aquarium);

  const g = inf.geometria;
  assert.equal(g.con_poligono + g.sin_poligono_con_punto + g.sin_geometria, c.total);
  assert.equal(g.con_poligono, 68);
  assert.equal(g.sin_poligono_con_punto, 36);
  assert.equal(g.sin_geometria, 0);
  assert.deepEqual(g.area_bandas, {
    sin_poligono: 36,
    menos_1000: 36,
    '1000_a_10000': 12,
    '10000_a_100000': 16,
    '100000_o_mas': 4,
  });
  assert.equal(Object.values(g.area_bandas).reduce((x, y) => x + y, 0), c.total);
  assert.equal(g.area_bandas.sin_poligono, g.sin_poligono_con_punto + g.sin_geometria);

  const ct = inf.contencion;
  assert.equal(ct.pares_dirigidos, 8);
  assert.equal(ct.elementos_dentro_de_otro, 8);
  assert.equal(ct.elementos_que_contienen, 4);
  assert.equal(ct.elementos_en_ambos, 0);
  assert.deepEqual(ct.pares_por_tipo, { way_node: 2, way_way: 6 });
  assert.equal(Object.values(ct.pares_por_tipo).reduce((x, y) => x + y, 0), ct.pares_dirigidos);

  const rel = inf.relaciones;
  assert.equal(rel.candidatas_osm, 6);
  assert.deepEqual(rel.por_type, { multipolygon: 5, site: 1 });
  assert.equal(Object.values(rel.por_type).reduce((x, y) => x + y, 0), rel.candidatas_osm);
  assert.equal(rel.relaciones_que_agrupan_varios_candidatos, 0);
  assert.equal(rel.candidatos_agrupados_por_relacion, 0);

  assert.deepEqual(inf.grupos.radios_m, [100, 250, 500]);
  assert.equal(inf.grupos.radio_base_m, 250);
  let anterior = -1;
  for (const radio of ['100', '250', '500']) {
    const gr = inf.grupos.por_radio[radio];
    assert.equal(gr.radio_m, Number(radio));
    assert.equal(gr.exceso, gr.elementos_en_grupos - gr.grupos);
    assert.equal(gr.sitios_candidatos, c.total - gr.elementos_en_grupos + gr.grupos);
    assert.ok(gr.elementos_en_grupos >= anterior, 'los elementos agrupados no pueden disminuir al ampliar el radio');
    anterior = gr.elementos_en_grupos;
    assert.equal(Object.values(gr.tamanos).reduce((x, y) => x + y, 0), gr.grupos);
    for (const [tamano, cuenta] of Object.entries(gr.tamanos)) {
      assert.ok(Number(tamano) >= 2);
      assert.equal(gr.elementos_en_grupos >= Number(tamano) * cuenta, true);
    }
    const roles = inf.papel.por_radio[radio];
    assert.equal(Object.values(roles).reduce((x, y) => x + y, 0), c.total);
    const clases = inf.papel.clases_por_radio[radio];
    assert.equal(Object.values(clases).reduce((x, y) => x + y, 0), c.total);
    assert.equal(clases.sin_geometria, roles.sin_geometria);
  }
  assert.equal(inf.papel.roles.length, 11);
  assert.deepEqual(inf.papel.clases_por_radio['250'], {
    parque_candidato: 18,
    recinto_candidato: 49,
    indeterminado: 37,
    sin_geometria: 0,
  });
  assert.deepEqual(inf.papel.clases_por_radio['100'], {
    parque_candidato: 18,
    recinto_candidato: 43,
    indeterminado: 43,
    sin_geometria: 0,
  });
  assert.deepEqual(inf.papel.clases_por_radio['500'], {
    parque_candidato: 18,
    recinto_candidato: 54,
    indeterminado: 32,
    sin_geometria: 0,
  });
  assert.deepEqual(inf.papel.por_radio['250'], {
    recinto_explicito: 8,
    parque_explicito: 12,
    parque_por_contencion: 3,
    parque_por_tamano: 3,
    poligono_solapado: 0,
    recinto_por_contencion: 2,
    recinto_por_grupo: 39,
    poligono_mediano: 7,
    poligono_pequeno: 7,
    punto_suelto: 23,
    sin_geometria: 0,
  });
  assert.deepEqual(inf.papel.clases_por_turismo_base, {
    zoo: { parque_candidato: 18, recinto_candidato: 43, indeterminado: 16, sin_geometria: 0 },
    aquarium: { parque_candidato: 0, recinto_candidato: 6, indeterminado: 21, sin_geometria: 0 },
  });
  for (const [radio, esperado] of Object.entries({
    100: { grupos: 9, elementos_en_grupos: 46, exceso: 37, sitios_candidatos: 67 },
    250: { grupos: 11, elementos_en_grupos: 54, exceso: 43, sitios_candidatos: 61 },
    500: { grupos: 12, elementos_en_grupos: 59, exceso: 47, sitios_candidatos: 57 },
  })) {
    const gr = inf.grupos.por_radio[radio];
    assert.equal(gr.grupos, esperado.grupos);
    assert.equal(gr.elementos_en_grupos, esperado.elementos_en_grupos);
    assert.equal(gr.exceso, esperado.exceso);
    assert.equal(gr.sitios_candidatos, esperado.sitios_candidatos);
  }
  assert.match(inf.grupos.nota, /no dirigidos/);
  assert.ok(inf.papel.clases_por_turismo_base.zoo);
  assert.ok(inf.papel.clases_por_turismo_base.aquarium);
  assert.ok(Array.isArray(inf.limitaciones) && inf.limitaciones.length >= 8);
  assert.equal(inf.metodo.privacidad.includes('teléfonos'), true);
  assert.equal(inf.metodo.no_inferencia.includes('especies'), true);
});

test('el informe legible cita fuente, fecha, SHA, ODbL y atribución sin raya larga ni contactos', () => {
  assert.ok(existsSync(RUTA_MD), 'falta scripts/recintos/INFORME.md');
  const md = readFileSync(RUTA_MD, 'utf8');
  const inf = JSON.parse(readFileSync(RUTA_JSON, 'utf8'));
  assert.match(md, /^# /m);
  assert.ok(md.includes(inf.entrada.sha256));
  assert.ok(md.includes(inf.entrada.fecha_replicacion));
  assert.ok(md.includes(inf.fuente.url));
  assert.ok(md.includes('ODbL 1.0'));
  assert.ok(md.includes('© OpenStreetMap contributors'));
  assert.ok(md.includes('no se redistribuye una base de elementos'));
  assert.match(md, /no se inventan especies/i);
  assert.ok(!md.includes('\u2014'), 'no debe contener raya larga');
  assert.doesNotMatch(md, /[\w.+-]+@[\w-]+\.[\w.-]+/, 'correo electrónico');
  assert.doesNotMatch(md, /\b[36]\d{9}\b/, 'teléfono colombiano');
  assert.ok(!md.includes(['', 'Users', ''].join('/')), 'no debe incluir rutas locales');
  assert.ok(!md.includes('-74.'), 'no debe incluir coordenadas');
  assert.match(md, /node --test test\/recintos\.test\.mjs/);
});

test('resumen.py regenera INFORME.md idéntico y rechaza licencia o sumas inválidas', { skip: SIN_PYTHON }, () => {
  assert.ok(existsSync(RUTA_JSON) && existsSync(RUTA_MD));
  const dir = mkdtempSync(join(tmpdir(), 'recintos-resumen-'));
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
    copia.conteos.total += 1;
    writeFileSync(malasSumas, JSON.stringify(copia));
    const rSuma = correrPython(RUTA_RESUMEN_PY, ['--informe', malasSumas, '--salida', join(dir, 'no2.md')]);
    assert.notEqual(rSuma.status, 0);
    assert.match(rSuma.stderr, /suman/);

    const malSha = join(dir, 'mal-sha.json');
    const copiaSha = structuredClone(inf);
    copiaSha.entrada.sha256 = 'no-es-sha';
    writeFileSync(malSha, JSON.stringify(copiaSha));
    const rSha = correrPython(RUTA_RESUMEN_PY, ['--informe', malSha, '--salida', join(dir, 'no3.md')]);
    assert.notEqual(rSha.status, 0);
    assert.match(rSha.stderr, /SHA/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los archivos del módulo respetan el límite de 5 MB y no hay cachés de Python', () => {
  for (const ruta of [RUTA_NUCLEO, RUTA_INFORME_PY, RUTA_RESUMEN_PY, RUTA_JSON, RUTA_MD, RUTA_EJEMPLO]) {
    assert.ok(existsSync(ruta), `falta ${ruta}`);
    assert.ok(statSync(ruta).size <= 5 * 1024 * 1024, `${ruta} supera 5 MB`);
  }
  assert.ok(!existsSync(join(DIR, '__pycache__')), 'no debe haber __pycache__');
});

test('informe.py lee ejemplo.osm sintético con pyosmium y no filtra nombres ni contactos', (t) => {
  const python = pythonConOsmium();
  if (!python) return t.skip('pyosmium no disponible en este Python');
  assert.ok(existsSync(RUTA_EJEMPLO), 'falta scripts/recintos/ejemplo.osm');
  const dir = mkdtempSync(join(tmpdir(), 'recintos-ejemplo-'));
  try {
    const salida = join(dir, 'informe.json');
    const r = spawnSync(python, ['-B', RUTA_INFORME_PY, '--pbf', RUTA_EJEMPLO, '--salida', salida, '--fecha', '2027-01-01T00:00:00Z'], {
      encoding: 'utf8',
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    });
    assert.equal(r.status, 0, r.stderr);
    const texto = readFileSync(salida, 'utf8');
    const doc = JSON.parse(texto);
    const fixture = JSON.parse(correrPython(RUTA_NUCLEO, ['fixture', '-'], { input: JSON.stringify(featuresSinteticas()) }).stdout);
    for (const seccion of ['conteos', 'geometria', 'contencion', 'relaciones', 'grupos', 'papel']) {
      assert.deepEqual(doc[seccion], fixture[seccion], `la sección ${seccion} debe coincidir con el fixture`);
    }
    assert.equal(doc.entrada.archivo, 'ejemplo.osm');
    assert.match(doc.entrada.sha256, SHA256);
    assert.equal(doc.fuente.licencia, 'ODbL 1.0');
    assert.ok(!texto.includes('Parque Ficticio'));
    assert.ok(!texto.includes('Zoo Falso'));
    assert.ok(!texto.includes('falso@example.invalid'));
    assert.ok(!texto.includes('3001234567'));
    assert.ok(!texto.includes('https://example.invalid'));
    assert.ok(!texto.includes('n1000'));
    assert.ok(!texto.includes('w2000'));
    assert.ok(!texto.includes('r300'));
    assert.deepEqual(revisarPrivacidad(doc), []);
    assert.deepEqual(revisarAgregado(doc), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('error claro si el archivo indicado no existe', { skip: SIN_PYTHON }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'recintos-error-'));
  try {
    const r = correrPython(RUTA_INFORME_PY, ['--pbf', '/ruta/que/no/existe.osm.pbf', '--salida', join(dir, 'no.json')]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /no existe|no se puede leer/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
