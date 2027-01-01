// Pruebas del conteo agregado de equipamientos de salud desde OpenStreetMap
// (ODbL 1.0). Todo es sintético: no se consulta la red ni se exige el PBF de
// Colombia. El lector XML usa solo la biblioteca estándar de Python.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(RAIZ, 'scripts/salud/informe.py');
const NUCLEO = join(RAIZ, 'scripts/salud/nucleo.py');
const EJEMPLO = join(RAIZ, 'scripts/salud/ejemplo.osm');
const INFORME = join(RAIZ, 'scripts/salud/informe.json');
const LEEME = join(RAIZ, 'scripts/salud/LEEME.md');
const CARPETA = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'quyca-salud-'));

after(() => {
  rmSync(CARPETA, { recursive: true, force: true });
});

function encontrarPython() {
  const candidatos = [
    process.env.SALUD_PYTHON,
    process.env.PYTHON,
    join(process.env.HOME || '', 'projects', 'quyca-tools', 'venv', 'bin', 'python'),
    'python3',
    'python',
  ].filter(Boolean);
  for (const ejecutable of candidatos) {
    if (ejecutable.includes('/') && !existsSync(ejecutable)) continue;
    const prueba = spawnSync(ejecutable, ['--version'], { encoding: 'utf8' });
    if (!prueba.error && prueba.status === 0) return ejecutable;
  }
  return null;
}

const PYTHON = encontrarPython();
const SIN_PYTHON = PYTHON ? false : 'no hay Python disponible para las pruebas';

function correr(script, args) {
  const r = spawnSync(PYTHON, [script, ...args], { cwd: RAIZ, encoding: 'utf8' });
  assert.equal(r.status, 0, `fallo ${script}: ${r.stderr || r.stdout}`);
  return r;
}

let informeCache = null;
function informeEjemplo() {
  if (!informeCache) {
    const salida = join(CARPETA, 'ejemplo.json');
    correr(SCRIPT, ['--osm', EJEMPLO, '--salida', salida]);
    informeCache = JSON.parse(readFileSync(salida, 'utf8'));
  }
  return informeCache;
}

function claves(valor, halladas = new Set()) {
  if (Array.isArray(valor)) {
    for (const v of valor) claves(v, halladas);
  } else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      halladas.add(k);
      claves(v, halladas);
    }
  }
  return halladas;
}

const PROHIBIDAS = [
  'name', 'brand', 'direccion', 'address', 'telefono', 'phone',
  'correo', 'email', 'contact', 'contacto', 'website', 'web', 'operator',
  'opening_hours', 'horario', 'lat', 'lon', 'latitud', 'longitud',
  'coordenadas', 'id', 'osm', 'osm_id', 'elemento_id', 'refs', 'nodos',
  'miembros', 'estado_apertura', 'abierta', 'cerrada', 'disponible',
  'urgencias', 'consejo',
];

test('metadatos: fuente institucional, fecha del PBF, SHA256, ODbL y atribución', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const texto = readFileSync(join(CARPETA, 'ejemplo.json'), 'utf8');
  assert.equal(informe.esquema, 1);
  assert.equal(informe.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.match(informe.fuente.nombre, /OpenStreetMap/);
  assert.equal(informe.fuente.autor_institucional, 'OpenStreetMap contributors');
  assert.equal(informe.fuente.licencia, 'ODbL 1.0');
  assert.equal(informe.fuente.licencia_url, 'https://www.openstreetmap.org/copyright');
  assert.match(informe.fuente.atribucion, /OpenStreetMap contributors/);
  assert.match(informe.fuente.atribucion, /ODbL 1\.0/);
  assert.match(informe.fuente.licencia_comprobada, /ODbL 1\.0/);
  assert.equal(informe.fuente.fecha, '2027-01-01T00:00:00Z');
  assert.equal(informe.entrada.archivo, 'ejemplo.osm');
  assert.equal(informe.entrada.bytes, statSync(EJEMPLO).size);
  assert.equal(informe.entrada.sha256, createHash('sha256').update(readFileSync(EJEMPLO)).digest('hex'));
  assert.equal(informe.entrada.fecha_pbf, '2027-01-01T00:00:00Z');
  assert.equal(informe.entrada.generador, 'ejemplo-salud');
  assert.equal(informe.entrada.lectura, 'local, solo lectura');

  assert.ok(Array.isArray(informe.limitaciones) && informe.limitaciones.length >= 10);
  const limitaciones = informe.limitaciones.join(' ');
  assert.match(limitaciones, /No se emite ningún estado de apertura/);
  assert.match(limitaciones, /No se emite ningún estado de apertura, disponibilidad ni consejo sanitario/);
  assert.match(limitaciones, /ODbL 1\.0/);
  assert.match(limitaciones, /No se leen ni publican nombres, contactos/);
  assert.match(limitaciones, /una sola vez aunque tenga amenity y healthcare/);
  assert.match(limitaciones, /no se fusionan ni se detectan por proximidad/);
  assert.match(limitaciones, /No se consultan fuentes externas/);
  // Nada de rutas absolutas del equipo en la salida.
  assert.doesNotMatch(texto, /\/(?:Users|home|tmp|private|var|opt|etc)\//);
});

test('conteo único: categorías, solapamiento de claves y conflictos explícitos', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const c = informe.conteos;

  // 25 nodos, vías y relaciones seleccionados; 19 clasificados y 6 conflictos.
  assert.equal(c.elementos, 25);
  assert.equal(c.clasificados, 19);
  assert.equal(c.conflictos_entre_claves, 6);
  assert.deepEqual(c.por_categoria, {
    hospital: 4, clinic: 5, doctors: 3, pharmacy: 3, health_post: 4,
  });
  assert.deepEqual(c.por_tipo, { nodo: 20, via: 3, relacion: 2 });
  assert.equal(Object.values(c.por_tipo).reduce((a, b) => a + b, 0), c.elementos);
  assert.equal(Object.values(c.por_categoria).reduce((a, b) => a + b, 0) + c.conflictos_entre_claves, c.elementos);

  // La suma bruta por clave supera el total; el solapamiento se informa aparte.
  assert.equal(c.por_clave.amenity.total, 21);
  assert.equal(c.por_clave.healthcare.total, 17);
  assert.equal(c.por_clave.amenity.total + c.por_clave.healthcare.total, 38);
  assert.equal(c.cobertura_claves.con_amenity, 21);
  assert.equal(c.cobertura_claves.con_healthcare, 17);
  assert.equal(c.cobertura_claves.solo_amenity, 8);
  assert.equal(c.cobertura_claves.solo_healthcare, 4);
  assert.equal(c.cobertura_claves.ambas_claves, 13);
  assert.equal(c.cobertura_claves.solapamiento_misma_categoria, 7);
  assert.equal(c.cobertura_claves.conflicto_categorias, 6);
  assert.equal(c.cobertura_claves.ambas_claves,
    c.cobertura_claves.solapamiento_misma_categoria + c.cobertura_claves.conflicto_categorias);
  assert.equal(c.cobertura_claves.con_amenity + c.cobertura_claves.con_healthcare,
    c.elementos + c.cobertura_claves.ambas_claves);
  assert.equal(c.elementos + c.cobertura_claves.ambas_claves, 38);
  assert.match(c.por_clave.nota, /No son elementos únicos/);

  assert.deepEqual(c.por_clave.amenity.por_categoria, {
    hospital: 4, clinic: 7, doctors: 3, pharmacy: 4, health_post: 3,
  });
  assert.deepEqual(c.por_clave.healthcare.por_categoria, {
    hospital: 6, clinic: 3, doctors: 3, pharmacy: 2, health_post: 3,
  });
  assert.equal(Object.values(c.por_clave.amenity.por_categoria).reduce((a, b) => a + b, 0), 21);
  assert.equal(Object.values(c.por_clave.healthcare.por_categoria).reduce((a, b) => a + b, 0), 17);

  assert.deepEqual(informe.categorias.hospital, {
    total: 4,
    por_tipo: { nodo: 3, via: 1, relacion: 0 },
    con_coordenadas: 4,
    sin_coordenadas: 0,
    con_amenity: 3,
    con_healthcare: 3,
    solapamiento_misma_categoria: 2,
  });
  assert.deepEqual(informe.categorias.clinic, {
    total: 5,
    por_tipo: { nodo: 3, via: 1, relacion: 1 },
    con_coordenadas: 2,
    sin_coordenadas: 3,
    con_amenity: 5,
    con_healthcare: 2,
    solapamiento_misma_categoria: 2,
  });
  assert.deepEqual(informe.categorias.doctors, {
    total: 3,
    por_tipo: { nodo: 3, via: 0, relacion: 0 },
    con_coordenadas: 3,
    sin_coordenadas: 0,
    con_amenity: 2,
    con_healthcare: 2,
    solapamiento_misma_categoria: 1,
  });
  assert.deepEqual(informe.categorias.pharmacy, {
    total: 3,
    por_tipo: { nodo: 3, via: 0, relacion: 0 },
    con_coordenadas: 3,
    sin_coordenadas: 0,
    con_amenity: 2,
    con_healthcare: 2,
    solapamiento_misma_categoria: 1,
  });
  assert.deepEqual(informe.categorias.health_post, {
    total: 4,
    por_tipo: { nodo: 3, via: 0, relacion: 1 },
    con_coordenadas: 3,
    sin_coordenadas: 1,
    con_amenity: 3,
    con_healthcare: 2,
    solapamiento_misma_categoria: 1,
  });

  // Cada fila de categoría cuadra con sus claves y su solapamiento.
  for (const [nombre, fila] of Object.entries(informe.categorias)) {
    assert.equal(fila.por_tipo.nodo + fila.por_tipo.via + fila.por_tipo.relacion, fila.total, nombre);
    assert.equal(fila.con_coordenadas + fila.sin_coordenadas, fila.total, nombre);
    assert.equal(fila.con_amenity + fila.con_healthcare, fila.total + fila.solapamiento_misma_categoria, nombre);
    assert.equal(fila.total, c.por_categoria[nombre], nombre);
  }

  // Conflictos agregados por par de categorías, sin identificar elementos.
  assert.equal(informe.conflictos.total, 6);
  assert.deepEqual(informe.conflictos.por_par, [
    { amenity: 'clinic', healthcare: 'health_post', elementos: 1 },
    { amenity: 'clinic', healthcare: 'hospital', elementos: 1 },
    { amenity: 'doctors', healthcare: 'hospital', elementos: 1 },
    { amenity: 'hospital', healthcare: 'clinic', elementos: 1 },
    { amenity: 'pharmacy', healthcare: 'doctors', elementos: 1 },
    { amenity: 'pharmacy', healthcare: 'hospital', elementos: 1 },
  ]);
  assert.equal(informe.conflictos.por_par.reduce((a, x) => a + x.elementos, 0), informe.conflictos.total);
  assert.match(informe.conflictos.nota, /no se suma a ninguna categoría/);
});

test('selección literal, alias healthcare=doctor y exclusiones explícitas', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const metodo = informe.metodo;
  assert.deepEqual(metodo.seleccion.claves, ['amenity', 'healthcare']);
  assert.deepEqual(metodo.seleccion.valores_amenity,
    ['hospital', 'clinic', 'doctors', 'pharmacy', 'health_post']);
  assert.deepEqual(metodo.seleccion.valores_healthcare,
    ['hospital', 'clinic', 'doctors', 'pharmacy', 'health_post']);
  assert.deepEqual(metodo.seleccion.alias_healthcare, { doctor: 'doctors' });
  assert.deepEqual(metodo.etiquetas_leidas, ['amenity', 'healthcare']);
  assert.deepEqual(metodo.categorias, ['hospital', 'clinic', 'doctors', 'pharmacy', 'health_post']);
  assert.match(metodo.conteo_unico, /una sola vez aunque tenga amenity y healthcare/);
  assert.match(metodo.solapamiento, /no se suma dos veces al total/);
  assert.match(metodo.conflictos, /no se suma a ninguna categoría/);
  assert.match(metodo.por_clave, /no son elementos únicos/);
  assert.match(metodo.privacidad, /solo se consultan localmente amenity y healthcare/);
  assert.match(metodo.estado, /no se emite estado de apertura/);
  assert.match(metodo.estado, /consejo sanitario/);

  // doctors incluye healthcare=doctor; dentists, shop=pharmacy, valores
  // compuestos y farmacia en español quedan fuera.
  assert.equal(informe.categorias.doctors.total, 3);
  assert.equal(informe.categorias.doctors.solapamiento_misma_categoria, 1);
  assert.equal(informe.conteos.por_tipo.nodo, 20);
  // health_post no duplica el conflicto clinic+health_post.
  assert.equal(informe.categorias.health_post.total, 4);
  assert.equal(informe.conflictos.por_par.find((x) => x.amenity === 'clinic' && x.healthcare === 'health_post').elementos, 1);
});

test('geometría agregada y privacidad: sin nombres, contactos, identificadores ni ubicaciones', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const c = informe.conteos;
  assert.equal(c.con_coordenadas, 21);
  assert.equal(c.sin_coordenadas, 4);
  assert.equal(c.porcentaje_con_coordenadas, 84);
  assert.equal(c.con_coordenadas + c.sin_coordenadas, c.elementos);

  const texto = readFileSync(join(CARPETA, 'ejemplo.json'), 'utf8');
  for (const prohibido of [
    'Hospital Secreto Uno', 'Farmacia Secreta', 'Consultorio Secreto',
    'Odontologia Secreta', 'Drogueria Secreta', 'Hospital Secreto Via',
    'Clinica Sin Nodos', 'Clinica Secreta Relacion', 'Clinica Sin Ubicacion',
    'Calle Falsa', 'no-leer', 'no-leer@ejemplo.invalid',
    '4.60971', '-74.08175', '4.60000', '-75.00100',
  ]) {
    assert.ok(!texto.includes(prohibido), `no debe aparecer ${prohibido}`);
  }
  assert.ok(!texto.includes('4.60971'));
  assert.ok(!texto.includes('-74.08175'));

  const todas = claves(informe);
  for (const prohibida of PROHIBIDAS) {
    assert.ok(!todas.has(prohibida), prohibida);
  }
  // Solo agregados: no hay listas de elementos ni fichas por centro.
  for (const lista of ['elementos', 'centros', 'fichas', 'registros', 'establecimientos']) {
    assert.equal(Array.isArray(informe[lista]), false, lista);
  }
  assert.equal(typeof informe.categorias, 'object');
  assert.equal(Array.isArray(informe.categorias), false);
  assert.equal(Array.isArray(informe.conflictos.por_par), true);
  for (const fila of informe.conflictos.por_par) {
    assert.deepEqual(Object.keys(fila).sort(), ['amenity', 'elementos', 'healthcare']);
  }
});

test('prueba reproducible sin PBF, método sin datos y determinismo', { skip: SIN_PYTHON }, () => {
  // --metodo no lee ningún archivo: se prueba con un PBF inexistente.
  const rMetodo = correr(SCRIPT, ['--metodo', '--pbf', join(CARPETA, 'no-existe.pbf')]);
  const metodo = JSON.parse(rMetodo.stdout);
  assert.equal(metodo.esquema, 1);
  assert.equal(metodo.fuente.licencia, 'ODbL 1.0');
  assert.equal(metodo.fuente.autor_institucional, 'OpenStreetMap contributors');
  assert.deepEqual(metodo.metodo.seleccion.claves, ['amenity', 'healthcare']);

  // Dos ejecuciones sobre el mismo XML dan bytes idénticos.
  const a = join(CARPETA, 'repetida-a.json');
  const b = join(CARPETA, 'repetida-b.json');
  correr(SCRIPT, ['--osm', EJEMPLO, '--salida', a]);
  correr(SCRIPT, ['--osm', EJEMPLO, '--salida', b]);
  const textoA = readFileSync(a, 'utf8');
  assert.equal(textoA, readFileSync(b, 'utf8'));
  assert.ok(statSync(a).size < 5_000_000);

  // Autoprueba del núcleo puro, sin osmium ni archivos externos.
  const auto = JSON.parse(correr(NUCLEO, ['autoprueba']).stdout);
  assert.deepEqual(auto.categorias, ['hospital', 'clinic', 'doctors', 'pharmacy', 'health_post']);
  assert.deepEqual(auto.alias_healthcare, { doctor: 'doctors' });
  assert.equal(auto.normalizacion.doctor, 'doctors');
  assert.equal(auto.normalizacion.doctors, 'doctors');
  assert.equal(auto.normalizacion.hospital, 'hospital');
  assert.equal(auto.normalizacion.farmacia, null);
  assert.equal(auto.normalizacion.compuesto, null);
  assert.equal(auto.normalizacion.vacio, null);
  const agregado = auto.agregado;
  assert.equal(agregado.conteos.elementos, 11);
  assert.equal(agregado.conteos.clasificados, 8);
  assert.equal(agregado.conteos.conflictos_entre_claves, 3);
  assert.deepEqual(agregado.conteos.por_categoria, {
    hospital: 3, clinic: 0, doctors: 2, pharmacy: 1, health_post: 2,
  });
  assert.equal(agregado.conteos.cobertura_claves.solapamiento_misma_categoria, 3);
  assert.equal(agregado.conteos.cobertura_claves.conflicto_categorias, 3);
  assert.equal(agregado.conteos.cobertura_claves.con_amenity, 10);
  assert.equal(agregado.conteos.cobertura_claves.con_healthcare, 7);
  assert.equal(agregado.conteos.cobertura_claves.con_amenity + agregado.conteos.cobertura_claves.con_healthcare,
    agregado.conteos.elementos + agregado.conteos.cobertura_claves.ambas_claves);
  assert.equal(agregado.conflictos.total, 3);
  assert.deepEqual(agregado.conflictos.por_par.map((x) => `${x.amenity}|${x.healthcare}`).sort(),
    ['clinic|health_post', 'clinic|hospital', 'pharmacy|hospital']);
});

test('informe registrado: cifras, fuente, privacidad y coherencia se validan sin Python', () => {
  const texto = readFileSync(INFORME, 'utf8');
  const informe = JSON.parse(texto);

  assert.equal(informe.esquema, 1);
  assert.equal(informe.fuente.licencia, 'ODbL 1.0');
  assert.equal(informe.fuente.autor_institucional, 'OpenStreetMap contributors');
  assert.equal(informe.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.match(informe.fuente.atribucion, /OpenStreetMap contributors/);
  assert.match(informe.fuente.atribucion, /ODbL 1\.0/);
  assert.match(informe.fuente.licencia_comprobada, /ODbL 1\.0/);
  assert.equal(informe.entrada.archivo, 'co.osm.pbf');
  assert.equal(informe.entrada.bytes, 336672140);
  assert.equal(informe.entrada.sha256,
    '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f');
  assert.equal(informe.entrada.fecha_pbf, '2026-12-30T21:21:26Z');
  assert.equal(informe.fuente.fecha, '2026-12-30T21:21:26Z');
  assert.equal(informe.entrada.generador, 'osmium/1.16.0');
  assert.equal(informe.entrada.lectura, 'local, solo lectura');

  const c = informe.conteos;
  assert.equal(c.elementos, 8665);
  assert.equal(c.clasificados, 8656);
  assert.equal(c.conflictos_entre_claves, 9);
  assert.deepEqual(c.por_categoria, {
    hospital: 2228, clinic: 1189, doctors: 908, pharmacy: 4329, health_post: 2,
  });
  assert.deepEqual(c.por_tipo, { nodo: 6059, via: 2528, relacion: 78 });
  assert.equal(Object.values(c.por_tipo).reduce((a, b) => a + b, 0), c.elementos);
  assert.equal(Object.values(c.por_categoria).reduce((a, b) => a + b, 0), c.clasificados);
  assert.equal(c.clasificados + c.conflictos_entre_claves, c.elementos);
  assert.equal(c.con_coordenadas, 8587);
  assert.equal(c.sin_coordenadas, 78);
  assert.equal(c.con_coordenadas + c.sin_coordenadas, c.elementos);
  assert.equal(c.porcentaje_con_coordenadas, 99.1);

  assert.equal(c.cobertura_claves.con_amenity, 8567);
  assert.equal(c.cobertura_claves.con_healthcare, 5073);
  assert.equal(c.cobertura_claves.solo_amenity, 3592);
  assert.equal(c.cobertura_claves.solo_healthcare, 98);
  assert.equal(c.cobertura_claves.ambas_claves, 4975);
  assert.equal(c.cobertura_claves.solapamiento_misma_categoria, 4966);
  assert.equal(c.cobertura_claves.conflicto_categorias, 9);
  assert.equal(c.cobertura_claves.ambas_claves,
    c.cobertura_claves.solapamiento_misma_categoria + c.cobertura_claves.conflicto_categorias);
  assert.equal(c.cobertura_claves.con_amenity + c.cobertura_claves.con_healthcare,
    c.elementos + c.cobertura_claves.ambas_claves);
  assert.equal(c.cobertura_claves.solo_amenity + c.cobertura_claves.solo_healthcare
    + c.cobertura_claves.ambas_claves, c.elementos);
  assert.equal(c.por_clave.amenity.total, 8567);
  assert.equal(c.por_clave.healthcare.total, 5073);
  assert.deepEqual(c.por_clave.amenity.por_categoria, {
    hospital: 2201, clinic: 1164, doctors: 879, pharmacy: 4321, health_post: 2,
  });
  assert.deepEqual(c.por_clave.healthcare.por_categoria, {
    hospital: 1308, clinic: 775, doctors: 371, pharmacy: 2618, health_post: 1,
  });
  assert.equal(Object.values(c.por_clave.amenity.por_categoria).reduce((a, b) => a + b, 0), 8567);
  assert.equal(Object.values(c.por_clave.healthcare.por_categoria).reduce((a, b) => a + b, 0), 5073);
  assert.match(c.por_clave.nota, /No son elementos únicos/);

  const esperadas = {
    hospital: {
      total: 2228, por_tipo: { nodo: 1018, via: 1148, relacion: 62 },
      con_coordenadas: 2166, sin_coordenadas: 62,
      con_amenity: 2200, con_healthcare: 1301, solapamiento_misma_categoria: 1273,
    },
    clinic: {
      total: 1189, por_tipo: { nodo: 580, via: 596, relacion: 13 },
      con_coordenadas: 1176, sin_coordenadas: 13,
      con_amenity: 1158, con_healthcare: 774, solapamiento_misma_categoria: 743,
    },
    doctors: {
      total: 908, por_tipo: { nodo: 781, via: 125, relacion: 2 },
      con_coordenadas: 906, sin_coordenadas: 2,
      con_amenity: 878, con_healthcare: 371, solapamiento_misma_categoria: 341,
    },
    pharmacy: {
      total: 4329, por_tipo: { nodo: 3675, via: 653, relacion: 1 },
      con_coordenadas: 4328, sin_coordenadas: 1,
      con_amenity: 4320, con_healthcare: 2618, solapamiento_misma_categoria: 2609,
    },
    health_post: {
      total: 2, por_tipo: { nodo: 2, via: 0, relacion: 0 },
      con_coordenadas: 2, sin_coordenadas: 0,
      con_amenity: 2, con_healthcare: 0, solapamiento_misma_categoria: 0,
    },
  };
  for (const [nombre, esperada] of Object.entries(esperadas)) {
    assert.deepEqual(informe.categorias[nombre], esperada, nombre);
    const fila = informe.categorias[nombre];
    assert.equal(fila.por_tipo.nodo + fila.por_tipo.via + fila.por_tipo.relacion, fila.total, nombre);
    assert.equal(fila.con_coordenadas + fila.sin_coordenadas, fila.total, nombre);
    assert.equal(fila.con_amenity + fila.con_healthcare,
      fila.total + fila.solapamiento_misma_categoria, nombre);
    assert.equal(fila.total, c.por_categoria[nombre], nombre);
  }

  assert.equal(informe.conflictos.total, 9);
  assert.deepEqual(informe.conflictos.por_par, [
    { amenity: 'clinic', healthcare: 'hospital', elementos: 5 },
    { amenity: 'clinic', healthcare: 'health_post', elementos: 1 },
    { amenity: 'doctors', healthcare: 'hospital', elementos: 1 },
    { amenity: 'hospital', healthcare: 'clinic', elementos: 1 },
    { amenity: 'pharmacy', healthcare: 'hospital', elementos: 1 },
  ]);
  assert.equal(informe.conflictos.por_par.reduce((a, x) => a + x.elementos, 0), 9);
  assert.match(informe.conflictos.nota, /no se suma a ninguna categoría/);

  // Sin datos personales, contactos, identificadores ni ubicaciones individuales.
  assert.doesNotMatch(texto, /\/(?:Users|home|tmp|private|var|opt|etc)\//);
  assert.doesNotMatch(texto, /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  assert.doesNotMatch(texto, /-7[0-9]\.\d{2,}/);
  const todas = claves(informe);
  for (const prohibida of PROHIBIDAS) {
    assert.ok(!todas.has(prohibida), prohibida);
  }
  for (const lista of ['elementos', 'centros', 'fichas', 'registros', 'establecimientos']) {
    assert.equal(Array.isArray(informe[lista]), false, lista);
  }
  assert.ok(informe.limitaciones.length >= 10);
  const limitaciones = informe.limitaciones.join(' ');
  assert.match(limitaciones, /No se emite ningún estado de apertura/);
  assert.match(limitaciones, /No se consultan fuentes externas/);
  assert.match(limitaciones, /una sola vez aunque tenga amenity y healthcare/);
  assert.match(limitaciones, /ODbL 1\.0/);
  assert.ok(statSync(INFORME).size < 5_000_000);

  // El LEEME documenta fuente, SHA, licencia y las mismas cifras principales.
  const leeme = readFileSync(LEEME, 'utf8');
  assert.match(leeme, /download\.geofabrik\.de\/south-america\/colombia\.html/);
  assert.match(leeme, /OpenStreetMap contributors/);
  assert.match(leeme, /ODbL 1\.0/);
  assert.match(leeme, /2026-12-30T21:21:26Z/);
  assert.match(leeme, /053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f/);
  assert.match(leeme, /8\.665/);
  assert.ok(!leeme.includes('\u2014'));
});
