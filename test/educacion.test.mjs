// Pruebas sin red y sin PBF obligatorio para los agregados de educacion.
// OpenStreetMap (ODbL 1.0) es la unica fuente. Solo se publican conteos
// agregados: nunca nombres, contactos, coordenadas, horarios, rutas, alumnado
// ni valores de etiquetas no reconocidos. Las pruebas no abren conexiones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const RUTA_NUCLEO = join(RAIZ, 'scripts/educacion/nucleo.py');
const RUTA_SCRIPT = join(RAIZ, 'scripts/educacion/informe.py');
const RUTA_INFORME = join(RAIZ, 'scripts/educacion/informe.json');
const RUTA_EJEMPLO = join(RAIZ, 'scripts/educacion/ejemplo.osm');
const RUTA_LEEME = join(RAIZ, 'scripts/educacion/LEEME.md');
const RUTA_PBF = join(homedir(), 'projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf');

const CATEGORIAS = ['school', 'kindergarten', 'college', 'university'];
const TIPOS = ['nodo', 'via', 'relacion'];
const SHA256 = /^[0-9a-f]{64}$/;
const FECHA_PBF = '2026-12-30T21:21:26Z';
const SHA_PBF = '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f';
const BYTES_PBF = 336672140;

// Envoltura que carga informe.py con urllib y socket prohibidos. Devuelve en
// stderr los intentos de conexion para comprobar el modo sin red.
const ENVOLVENTE_SIN_RED = [
  'import importlib.util, json, socket, sys, urllib.request',
  'intentos = []',
  'def prohibido(*a, **k):',
  '    intentos.append(str(getattr(a[0], "full_url", None) or (a[0] if a else "socket")))',
  '    raise RuntimeError("conexion prohibida: " + intentos[-1])',
  'urllib.request.urlopen = prohibido',
  'socket.create_connection = prohibido',
  'socket.getaddrinfo = prohibido',
  'ruta = sys.argv[1]',
  'spec = importlib.util.spec_from_file_location("educacion_bajo_prueba", ruta)',
  'mod = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(mod)',
  'sys.argv = [ruta] + sys.argv[2:]',
  'try:',
  '    mod.main()',
  'except SystemExit as exc:',
  '    if exc.code not in (None, 0):',
  '        print(exc.code if isinstance(exc.code, str) else "exit %r" % (exc.code,), file=sys.stderr)',
  '        sys.exit(1)',
  'finally:',
  '    print("INTENTOS=" + json.dumps(intentos), file=sys.stderr)',
  '',
].join('\n');

function python() {
  const candidatos = [
    process.env.EDUCACION_PYTHON,
    join(homedir(), 'projects/quyca-tools/venv/bin/python'),
    'python3',
  ].filter(Boolean);
  for (const c of candidatos) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      return c;
    } catch {
      // prueba el siguiente interprete
    }
  }
  return null;
}

function leerJson(ruta) {
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

function clavesEn(valor, ruta = '$', halladas = []) {
  if (Array.isArray(valor)) valor.forEach((v, i) => clavesEn(v, `${ruta}[${i}]`, halladas));
  else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      halladas.push(`${ruta}.${k}`);
      clavesEn(v, `${ruta}.${k}`, halladas);
    }
  }
  return halladas;
}

const CLAVES_PROHIBIDAS = [
  'name', 'nombre', 'nombre_del_lugar', 'lat', 'lon', 'latitud', 'longitud',
  'coordenadas', 'coordinates', 'contact', 'contacto', 'phone', 'telefono',
  'email', 'correo', 'website', 'web', 'addr', 'direccion', 'operator',
  'operador', 'opening_hours', 'horario', 'schedule', 'route', 'ruta', 'id',
  'osm_id', 'ref', 'alumno', 'alumnado', 'estudiante', 'student', 'matricula',
  'fecha_ejecucion',
];

function sinDatosSensibles(texto, ruta) {
  assert.doesNotMatch(texto, /\u2014/, `raya larga en ${ruta}`);
  assert.doesNotMatch(texto, /[\w.+-]+@[\w-]+\.[\w.-]+/, `correo en ${ruta}`);
  assert.doesNotMatch(texto, /\b[36]\d{9}\b/, `telefono en ${ruta}`);
  for (const clave of CLAVES_PROHIBIDAS) {
    assert.ok(!texto.includes(`"${clave}"`), `clave prohibida ${clave} en ${ruta}`);
  }
  assert.doesNotMatch(texto, /\b(DANE|terrnova|datos\.gov\.co|Socrata|MinCultura)\b/i,
    `fuente externa prohibida en ${ruta}`);
}

function sinRutasLocales(texto) {
  assert.doesNotMatch(texto, /\/(?:Users|home|tmp|var|opt)\//, 'ruta local del equipo');
}

function ejecutarSinRed(py, args) {
  const dir = mkdtempSync(join(tmpdir(), 'educacion-red-'));
  const envolvente = join(dir, 'sin_red.py');
  writeFileSync(envolvente, ENVOLVENTE_SIN_RED);
  try {
    const r = spawnSync(py, ['-B', envolvente, RUTA_SCRIPT, ...args], { cwd: RAIZ, encoding: 'utf8' });
    const linea = (r.stderr || '').split('\n').find((l) => l.startsWith('INTENTOS='));
    return { ...r, intentos: linea ? JSON.parse(linea.slice('INTENTOS='.length)) : null };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function comprobarAgregado(c, categorias) {
  assert.deepEqual(Object.keys(c.por_categoria).sort(), [...CATEGORIAS].sort());
  assert.deepEqual(Object.keys(c.por_tipo).sort(), [...TIPOS].sort());
  assert.equal(Object.values(c.por_categoria).reduce((a, b) => a + b, 0), c.elementos_educativos);
  assert.equal(Object.values(c.por_tipo).reduce((a, b) => a + b, 0), c.elementos_educativos);
  for (const t of TIPOS) assert.ok(Number.isInteger(c.por_tipo[t]) && c.por_tipo[t] >= 0);
  assert.equal(c.con_coordenadas + c.sin_coordenadas, c.elementos_educativos);
  assert.equal(c.con_building_school + c.sin_building_school, c.elementos_educativos);
  assert.equal(c.con_building_school, c.building_school.con_amenity_educativa);
  assert.equal(c.building_school.total,
    c.building_school.con_amenity_educativa + c.building_school.sin_amenity_educativa);
  assert.equal(Object.values(c.building_school.por_tipo).reduce((a, b) => a + b, 0),
    c.building_school.total);
  for (const cat of CATEGORIAS) {
    const f = categorias[cat];
    assert.deepEqual(Object.keys(f.por_tipo).sort(), [...TIPOS].sort());
    assert.equal(f.total, c.por_categoria[cat]);
    assert.equal(Object.values(f.por_tipo).reduce((a, b) => a + b, 0), f.total);
    assert.equal(f.con_coordenadas + f.sin_coordenadas, f.total);
    assert.equal(f.con_building_school + f.sin_building_school, f.total);
    assert.equal(typeof f.porcentaje_con_building_school, 'number');
  }
}

test('el nucleo puro de educacion pasa sus autopruebas sin red ni PBF', () => {
  const py = python();
  assert.ok(py, 'no hay Python disponible');
  assert.ok(existsSync(RUTA_NUCLEO), 'falta scripts/educacion/nucleo.py');
  const salida = JSON.parse(execFileSync(py, ['-B', RUTA_NUCLEO, 'autoprueba'], { encoding: 'utf8' }));
  assert.equal(salida.esquema, 1);
  assert.deepEqual(salida.categorias, CATEGORIAS);
  assert.deepEqual(salida.etiquetas_leidas, ['amenity', 'building']);
  assert.equal(salida.invariantes, true);
  assert.equal(salida.normalizacion.school, 'school');
  assert.equal(salida.normalizacion.kindergarten, 'kindergarten');
  assert.equal(salida.normalizacion.college, 'college');
  assert.equal(salida.normalizacion.university, 'university');
  assert.equal(salida.normalizacion.mayusculas, null);
  assert.equal(salida.normalizacion.compuesto, null);
  assert.equal(salida.normalizacion.ajeno, null);
  assert.equal(salida.normalizacion.vacio, null);
  assert.equal(salida.normalizacion.building_school, true);
  assert.equal(salida.normalizacion.building_otro, false);
  const claves = salida.clasificaciones.map((c) => c.resultado === null ? null : c.resultado.categoria);
  assert.deepEqual(claves, ['school', 'school', 'school', 'kindergarten', 'college', 'university',
    null, null, null, null, null, null, null]);
  comprobarAgregado(salida.agregado.conteos, salida.agregado.categorias);
  // El doble de una etiqueta compuesta no se copia: la salida solo tiene categorias fijas.
  sinDatosSensibles(JSON.stringify(salida), 'autoprueba');
});

test('el script declara fuente, licencia, opciones y solo lee amenity y building', () => {
  assert.ok(existsSync(RUTA_SCRIPT), 'falta scripts/educacion/informe.py');
  const codigo = readFileSync(RUTA_SCRIPT, 'utf8');
  assert.match(codigo, /https:\/\/download\.geofabrik\.de\/south-america\/colombia\.html/);
  assert.match(codigo, /OpenStreetMap contributors/);
  assert.match(codigo, /ODbL 1\.0/);
  assert.match(codigo, /© OpenStreetMap contributors, ODbL 1\.0/);
  assert.match(codigo, /licencia_comprobada/);
  assert.match(codigo, /osmosis_replication_timestamp/);
  assert.match(codigo, /--pbf/);
  assert.match(codigo, /--osm/);
  assert.match(codigo, /--salida/);
  assert.match(codigo, /--metodo/);
  assert.match(codigo, /--autoprueba/);
  assert.match(codigo, /sha256/i);
  assert.match(codigo, /locations=False/);
  // Sin red ni fuentes externas.
  assert.doesNotMatch(codigo, /\b(urllib|urlopen|requests|http\.client|socket)\b/);
  assert.doesNotMatch(codigo, /DANE|terrnova|datos\.gov\.co|Socrata|MinCultura/);
  assert.doesNotMatch(codigo, /datetime|time\.time|fecha_ejecucion/);
  // Solo se leen estas claves de las etiquetas de OpenStreetMap.
  const valoresLeidos = [...codigo.matchAll(/tags\.get\('([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(valoresLeidos)].sort(), ['amenity', 'building']);
  assert.doesNotMatch(codigo, /for\s+\w+\s+in\s+(?:o\.)?tags\b|tags\.(?:items|keys|values)\(\)/,
    'no se itera la lista de etiquetas');
  for (const prohibido of ['name', 'contact', 'phone', 'email', 'addr', 'opening_hours',
    'operator', 'route', 'student', 'alumno']) {
    assert.doesNotMatch(codigo, new RegExp(`tags\\.get\\('${prohibido}`), `clave prohibida ${prohibido}`);
  }
  // El lector XML solo guarda los valores de amenity y building; no los demas.
  const nucleo = readFileSync(RUTA_NUCLEO, 'utf8');
  assert.match(nucleo, /ETIQUETAS_LEIDAS = \('amenity', 'building'\)/);
  assert.doesNotMatch(nucleo, /\b(DANE|terrnova|urllib|socket|requests)\b/i);
  assert.doesNotMatch(nucleo, /\u2014/);
});

test('--metodo imprime fuente y metodo sin leer datos ni red', () => {
  const py = python();
  assert.ok(py, 'no hay Python disponible');
  const r = ejecutarSinRed(py, ['--metodo']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.intentos, []);
  const doc = JSON.parse(r.stdout);
  assert.equal(doc.fuente.licencia, 'ODbL 1.0');
  assert.equal(doc.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.equal(doc.fuente.autor_institucional, 'OpenStreetMap contributors');
  assert.match(doc.fuente.atribucion, /OpenStreetMap contributors/);
  assert.deepEqual(doc.metodo.categorias, CATEGORIAS);
  assert.deepEqual(doc.metodo.etiquetas_leidas, ['amenity', 'building']);
  assert.match(doc.metodo.seleccion.solapamiento, /mismo elemento/);
});

test('lector XML: ejemplo sintetico sin PBF, sin red y sin copiar valores de etiquetas', () => {
  const py = python();
  assert.ok(py, 'no hay Python disponible');
  assert.ok(existsSync(RUTA_EJEMPLO), 'falta scripts/educacion/ejemplo.osm');
  const dir = mkdtempSync(join(tmpdir(), 'educacion-xml-'));
  try {
    const salida = join(dir, 'informe.json');
    const r1 = ejecutarSinRed(py, ['--osm', RUTA_EJEMPLO, '--salida', salida]);
    assert.equal(r1.status, 0, r1.stderr);
    assert.deepEqual(r1.intentos, [], 'el lector no debe intentar conexiones');
    const texto = readFileSync(salida, 'utf8');
    const doc = JSON.parse(texto);
    sinRutasLocales(texto);
    assert.equal(doc.fuente.licencia, 'ODbL 1.0');
    assert.equal(doc.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
    assert.equal(doc.fuente.autor_institucional, 'OpenStreetMap contributors');
    assert.match(doc.fuente.atribucion, /OpenStreetMap contributors/);
    assert.equal(doc.entrada.fecha_pbf, '2027-01-01T00:00:00Z');
    assert.equal(doc.fuente.fecha, '2027-01-01T00:00:00Z');
    assert.match(doc.entrada.sha256, SHA256);
    assert.equal(doc.conteos.elementos_educativos, 6);
    assert.deepEqual(doc.conteos.por_categoria, {
      school: 2, kindergarten: 2, college: 0, university: 2,
    });
    assert.deepEqual(doc.conteos.por_tipo, { nodo: 3, via: 2, relacion: 1 });
    assert.equal(doc.conteos.con_coordenadas, 4);
    assert.equal(doc.conteos.sin_coordenadas, 2);
    assert.equal(doc.conteos.porcentaje_con_coordenadas, 66.7);
    assert.equal(doc.conteos.con_building_school, 1);
    assert.equal(doc.conteos.sin_building_school, 5);
    assert.equal(doc.conteos.porcentaje_con_building_school, 16.7);
    assert.deepEqual(doc.conteos.building_school, {
      total: 5,
      por_tipo: { nodo: 3, via: 1, relacion: 1 },
      con_amenity_educativa: 1,
      sin_amenity_educativa: 4,
    });
    comprobarAgregado(doc.conteos, doc.categorias);
    assert.equal(doc.categorias.school.por_tipo.nodo, 1);
    assert.equal(doc.categorias.school.por_tipo.via, 1);
    assert.equal(doc.categorias.kindergarten.con_building_school, 1);
    assert.equal(doc.categorias.university.con_coordenadas, 1);

    // Ningun valor textual, identificador ni coordenada del ejemplo llega a la salida.
    for (const prohibido of ['Escuela Ficticia', 'Ficticia', 'Alfa', 'Beta', 'Gamma', 'Delta',
      'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Mu', 'Calle Falsa',
      'Direccion Falsa', 'Fundacion Prueba', 'example.invalid', 'Mo-Fr', 'Tu-Su', '07:00',
      '15:00', '08:00', '16:00', 'SEDE-000', '300 000 0000', '300 000 0001', 'no-publicar',
      'lat', 'lon', '4.600000', '-74.080000']) {
      assert.ok(!texto.includes(prohibido), `el ejemplo no debe publicar ${prohibido}`);
    }
    assert.deepEqual(clavesEn(doc).filter((k) => /\.(lat|lon|name|ref|id|phone|email|addr)\b/.test(k)), []);

    // Variante que cambia todo valor que no sea de seleccion: la salida es identica.
    const original = readFileSync(RUTA_EJEMPLO, 'utf8');
    const permitidos = new Set(['school', 'kindergarten', 'college', 'university']);
    let cambiadas = 0;
    const xml = original.replace(/<tag k="([^"]+)" v="([^"]*)"\/>/g, (m, k, v) => {
      if (k === 'amenity' && permitidos.has(v)) return m;
      if (k === 'building' && v === 'school') return m;
      cambiadas += 1;
      return `<tag k="${k}" v="CENTINela${cambiadas}"/>`;
    });
    assert.ok(cambiadas >= 15, 'la variante debe cambiar varios valores');
    const variante = join(dir, 'variante.osm');
    writeFileSync(variante, xml);
    const salida2 = join(dir, 'informe2.json');
    const r2 = ejecutarSinRed(py, ['--osm', variante, '--salida', salida2]);
    assert.equal(r2.status, 0, r2.stderr);
    assert.deepEqual(r2.intentos, []);
    const texto2 = readFileSync(salida2, 'utf8');
    assert.ok(!texto2.includes('CENTINela'), 'ningun valor de etiqueta puede llegar a la salida');
    const sinEntrada = (s) => {
      const d = JSON.parse(s);
      delete d.entrada.archivo;
      delete d.entrada.bytes;
      delete d.entrada.sha256;
      return d;
    };
    assert.deepEqual(sinEntrada(texto2), sinEntrada(texto), 'los valores ajenos no afectan la salida');

    // Determinismo: dos ejecuciones con la misma entrada dan el mismo texto.
    const tercera = join(dir, 'informe3.json');
    const r3 = ejecutarSinRed(py, ['--osm', RUTA_EJEMPLO, '--salida', tercera]);
    assert.equal(r3.status, 0, r3.stderr);
    assert.deepEqual(r3.intentos, []);
    assert.equal(readFileSync(tercera, 'utf8'), texto, 'la salida debe ser determinista');

    // Un PBF o XML inexistente falla sin red y sin escribir salida.
    const falta = join(dir, 'no-existe.osm');
    const r4 = ejecutarSinRed(py, ['--osm', falta, '--salida', join(dir, 'x.json')]);
    assert.notEqual(r4.status, 0);
    assert.match(r4.stderr, /No existe el archivo de entrada/);
    assert.deepEqual(r4.intentos, []);
    assert.ok(!existsSync(join(dir, 'x.json')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('informe publicado: agregados nacionales coherentes, privacidad y fuente', () => {
  assert.ok(existsSync(RUTA_INFORME), 'falta scripts/educacion/informe.json');
  assert.ok(statSync(RUTA_INFORME).size < 5_000_000, 'el informe supera 5 MB');
  const texto = readFileSync(RUTA_INFORME, 'utf8');
  sinDatosSensibles(texto, RUTA_INFORME);
  sinRutasLocales(texto);
  const r = JSON.parse(texto);

  assert.match(r.titulo, /Equipamientos educativos/);
  assert.equal(r.esquema, 1);
  assert.equal(r.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.equal(r.fuente.autor_institucional, 'OpenStreetMap contributors');
  assert.match(r.fuente.atribucion, /© OpenStreetMap contributors, ODbL 1\.0/);
  assert.equal(r.fuente.licencia, 'ODbL 1.0');
  assert.match(r.fuente.licencia_comprobada, /ODbL 1\.0/);
  assert.equal(r.fuente.fecha, FECHA_PBF);
  assert.equal(r.entrada.archivo, 'co.osm.pbf');
  assert.equal(r.entrada.bytes, BYTES_PBF);
  assert.equal(r.entrada.sha256, SHA_PBF);
  assert.equal(r.entrada.fecha_pbf, FECHA_PBF);
  assert.equal(r.entrada.lectura, 'local, solo lectura');
  assert.equal(r.fecha_ejecucion, undefined, 'la salida no lleva fecha de ejecucion');
  assert.deepEqual(r.metodo.etiquetas_leidas, ['amenity', 'building']);
  assert.deepEqual(r.metodo.categorias, CATEGORIAS);
  assert.match(r.metodo.privacidad, /No se leen ni publican nombres/);

  const c = r.conteos;
  assert.equal(c.elementos_educativos, 38193);
  assert.deepEqual(c.por_categoria, {
    school: 35712, kindergarten: 694, college: 1024, university: 763,
  });
  assert.deepEqual(c.por_tipo, { nodo: 30037, via: 7855, relacion: 301 });
  assert.equal(c.con_coordenadas, 37892);
  assert.equal(c.sin_coordenadas, 301);
  assert.equal(c.porcentaje_con_coordenadas, 99.2);
  assert.equal(c.con_building_school, 201);
  assert.equal(c.sin_building_school, 37992);
  assert.equal(c.porcentaje_con_building_school, 0.5);
  assert.deepEqual(c.building_school, {
    total: 6949,
    por_tipo: { nodo: 35, via: 6769, relacion: 145 },
    con_amenity_educativa: 201,
    sin_amenity_educativa: 6748,
  });
  comprobarAgregado(c, r.categorias);
  assert.equal(r.categorias.school.total, 35712);
  assert.equal(r.categorias.school.con_building_school, 177);
  assert.equal(r.categorias.kindergarten.con_building_school, 8);
  assert.equal(r.categorias.college.con_building_school, 10);
  assert.equal(r.categorias.university.con_building_school, 6);
  assert.equal(177 + 8 + 10 + 6, c.con_building_school);

  // Solo claves fijas y numeros: sin nombres, contactos, coordenadas ni valores crudos.
  const claves = clavesEn(r);
  for (const prohibida of CLAVES_PROHIBIDAS) {
    assert.ok(!claves.some((k) => k.split('.').pop() === prohibida), `clave ${prohibida} en informe`);
  }
  assert.equal(r.privacidad, undefined, 'no se publica un bloque de privacidad con datos');
  assert.equal(r.duplicados, undefined, 'no se publica analisis de duplicados por nombre');

  const lim = r.limitaciones.join(' ');
  assert.ok(Array.isArray(r.limitaciones) && r.limitaciones.length >= 8);
  for (const tema of [/Geofabrik/, /ODbL 1\.0/, /duplicad/i, /coordenadas/i, /horario/i,
    /no se leen/i, /mismo elemento/i, /no confirma/i]) {
    assert.match(lim, tema);
  }
});

test('LEEME en espanol: cifras, fuente, SHA y reproduccion sin red', () => {
  assert.ok(existsSync(RUTA_LEEME), 'falta scripts/educacion/LEEME.md');
  const texto = readFileSync(RUTA_LEEME, 'utf8');
  assert.ok(statSync(RUTA_LEEME).size < 5_000_000);
  assert.doesNotMatch(texto, /\u2014/, 'no se permite raya larga');
  sinDatosSensibles(texto, RUTA_LEEME);
  sinRutasLocales(texto);
  const r = leerJson(RUTA_INFORME);
  assert.match(texto, /Geofabrik/);
  assert.match(texto, /ODbL 1\.0/);
  assert.match(texto, /OpenStreetMap contributors/);
  assert.ok(texto.includes(r.entrada.sha256));
  assert.ok(texto.includes('38193'));
  assert.ok(texto.includes('35712'));
  assert.ok(texto.includes('6949'));
  assert.ok(texto.includes('201'));
  assert.ok(texto.includes(FECHA_PBF));
  assert.match(texto, /node --test test\/educacion\.test\.mjs/);
  assert.match(texto, /scripts\/educacion\/informe\.py --pbf co\.osm\.pbf --salida scripts\/educacion\/informe\.json/);
  assert.doesNotMatch(texto, /https?:\/\/(?!download\.geofabrik\.de\/south-america\/colombia\.html|www\.openstreetmap\.org\/copyright)/,
    'solo se enlaza la fuente y la licencia');
});

async function sha256Archivo(ruta) {
  const h = createHash('sha256');
  for await (const bloque of createReadStream(ruta)) h.update(bloque);
  return h.digest('hex');
}

test('reproducibilidad: SHA256 del PBF local si esta presente, sin exigirlo', async (t) => {
  const r = leerJson(RUTA_INFORME);
  assert.match(r.entrada.sha256, SHA256);
  assert.equal(r.entrada.archivo, 'co.osm.pbf');
  assert.equal(r.entrada.bytes, BYTES_PBF);
  assert.equal(r.entrada.sha256, SHA_PBF);
  if (!existsSync(RUTA_PBF)) return t.skip('sin co.osm.pbf local: PBF no exigido por esta prueba');
  assert.equal(await sha256Archivo(RUTA_PBF), r.entrada.sha256);
  assert.equal(statSync(RUTA_PBF).size, r.entrada.bytes);
  const py = python();
  if (!py) return;
  const prueba = spawnSync(py, ['-c', 'import osmium'], { encoding: 'utf8' });
  if (prueba.status !== 0) return;
  const cabecera = spawnSync(py, ['-c',
    'import osmium, os; r=osmium.io.Reader(os.path.expanduser("~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf")); h=r.header(); print(h.get("osmosis_replication_timestamp") or h.get("timestamp") or ""); r.close()',
  ], { encoding: 'utf8' });
  assert.equal(cabecera.status, 0, cabecera.stderr);
  assert.equal(cabecera.stdout.trim(), r.entrada.fecha_pbf);
});
