import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const RAIZ = process.cwd();
const RUTA_NUCLEO = join(RAIZ, 'scripts/cultura/nucleo.py');
const RUTA_SCRIPT = join(RAIZ, 'scripts/cultura/informe.py');
const RUTA_RESUMEN = join(RAIZ, 'scripts/cultura/resumen.py');
const RUTA_INFORME = join(RAIZ, 'scripts/cultura/informe.json');
const RUTA_RESUMEN_MD = join(RAIZ, 'scripts/cultura/INFORME.md');
const RUTA_PBF = join(homedir(), 'projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf');

const CAMPOS_MC = [
  'tipo_lugar', 'divipola', 'departamento', 'municipio',
  'nombre_del_lugar', 'latitud', 'longitud', 'fuente',
];
const COLUMNAS_FIXTURE = ['divipola', 'latitud', 'nombre_del_lugar'];
const FILAS_FIXTURE = [
  {
    tipo_lugar: 'Biblioteca', divipola: '05001', departamento: 'Antioquia', municipio: 'Medellín',
    nombre_del_lugar: 'Biblioteca Ñ', latitud: 6.25, longitud: -75.56, fuente: 'SIISE',
    descripci_n: 'excluida',
  },
  {
    tipo_lugar: 'Casa de Cultura', divipola: '11001', departamento: 'Bogotá, D. C.', municipio: 'Bogotá',
    nombre_del_lugar: 'Casa de la Cultura', latitud: null, longitud: null, fuente: '',
  },
  {
    tipo_lugar: 'Espacio para las Artes Escénicas', divipola: '11001', departamento: 'Bogotá, D. C.',
    municipio: 'Bogotá', nombre_del_lugar: 'Teatro Colón', latitud: 4.61, longitud: -74.07,
    fuente: 'ARCHIVO CENTRALIZADO TEATRO',
  },
];
const SHA256 = /^[0-9a-f]{64}$/;
// Cadenas armadas para que la prueba no repita literales de la consulta retirada.
const RUTA_METADATOS_COMPLETA = ['', 'api', 'views', ''].join('/');
const NOMBRE_CONSTANTE_META_VIEJA = ['URL', 'META'].join('_');
const FUNCION_META_VIEJA = ['obtener', 'metadatos'].join('_');

function leerInforme() {
  return JSON.parse(readFileSync(RUTA_INFORME, 'utf8'));
}

function python() {
  const candidatos = [
    process.env.CULTURA_PYTHON,
    join(homedir(), 'projects/quyca-tools/venv/bin/python'),
    'python3',
  ].filter(Boolean);
  for (const c of candidatos) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      return c;
    } catch {
      // prueba el siguiente intérprete
    }
  }
  throw new Error('No hay un Python 3 utilizable para las pruebas de cultura');
}

function wilson(k, n, z = 1.96) {
  const p = k / n;
  const den = 1 + (z * z) / n;
  const centro = (p + (z * z) / (2 * n)) / den;
  const mitad = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [Math.max(0, centro - mitad), Math.min(1, centro + mitad)];
}

// Misma forma canónica que nucleo.texto_canonico: solo los campos pedidos,
// nulos como cadena vacía, claves en orden alfabético, JSON compacto y filas
// ordenadas por puntos de código.
function lineaCanonica(fila, campos) {
  const obj = {};
  for (const c of [...campos].sort()) obj[c] = fila[c] ?? '';
  return JSON.stringify(obj);
}

function textoCanonico(filas, campos) {
  return filas.map((f) => lineaCanonica(f, campos)).sort().join('\n');
}

function sha256Texto(texto) {
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}

async function sha256Archivo(ruta) {
  const h = createHash('sha256');
  for await (const bloque of createReadStream(ruta)) h.update(bloque);
  return h.digest('hex');
}

function sinContactos(texto) {
  const limpio = texto.replace(/\b[0-9a-f]{64}\b/g, '');
  assert.doesNotMatch(limpio, /[\w.+-]+@[\w-]+\.[\w.-]+/, 'correo electrónico');
  assert.doesNotMatch(limpio, /\b[36]\d{9}\b/, 'número de teléfono colombiano');
  for (const clave of ['contactEmail', 'contactName', 'rowsUpdatedBy', 'tableAuthor', 'owner', 'descripci_n', 'direcci_n_f_sica']) {
    assert.ok(!texto.includes(clave), `campo o clave prohibida: ${clave}`);
  }
}

test('el núcleo puro de cultura pasa sus autopruebas sin dependencias externas', () => {
  assert.ok(existsSync(RUTA_NUCLEO), 'falta scripts/cultura/nucleo.py');
  const salida = execFileSync(python(), [RUTA_NUCLEO, 'autoprueba'], { encoding: 'utf8' });
  const r = JSON.parse(salida);

  assert.ok(Math.abs(r.distancia_grado_lat_m - 111195) < 1500, 'distancia de un grado de latitud');
  assert.ok(Math.abs(r.distancia_bogota_cali_m - 302700) < 15000, 'distancia Bogotá a Cali');

  const [wb, wa] = wilson(50, 100);
  assert.ok(Math.abs(r.wilson_50_100.bajo - wb) < 0.002);
  assert.ok(Math.abs(r.wilson_50_100.alto - wa) < 0.002);
  assert.equal(r.wilson_0_100.bajo, 0);
  assert.ok(r.wilson_0_100.alto > 0 && r.wilson_0_100.alto < 0.05);
  assert.ok(r.wilson_100_100.bajo > 0.95 && r.wilson_100_100.alto <= 1);
  assert.ok(r.fpc_reduce_margen === true);

  assert.equal(r.clusters.grupos, 2);
  assert.equal(r.clusters.filas_en_grupos, 4);
  assert.equal(r.clusters.exceso, 2);
  assert.equal(r.clusters.tamano_maximo, 3);

  assert.equal(r.casa_cultura.positivos_ok, true);
  assert.equal(r.casa_cultura.negativos_ok, true);

  assert.equal(r.muestra.igual_semilla, true);
  assert.equal(r.muestra.distinta_semilla, true);
  assert.equal(r.muestra.todas_en_rango, true);
  assert.equal(r.muestra.tamano, 100);

  assert.equal(r.cuantiles.p50, 3);
  assert.equal(r.cuantiles.p90, 9);
});

test('la forma canónica de las columnas seleccionadas da el mismo SHA256 desde Python y desde Node', () => {
  const r = JSON.parse(execFileSync(python(), [RUTA_NUCLEO, 'autoprueba'], { encoding: 'utf8' }));
  const esperadoTexto = textoCanonico(FILAS_FIXTURE, COLUMNAS_FIXTURE);
  const esperadoSha = sha256Texto(esperadoTexto);
  assert.equal(r.sha256.texto_canonico, esperadoTexto, 'texto canónico idéntico en ambos lenguajes');
  assert.equal(r.sha256.columnas, esperadoSha);
  assert.match(r.sha256.columnas, SHA256);
  assert.equal(r.sha256.independiente_del_orden, true, 'el orden de la API no cambia el hash');
  assert.equal(r.sha256.solo_campos_pedidos, !r.sha256.texto_canonico.includes('excluida'));
});

test('la sede municipal prefiere el nombre exacto antes que la contención de palabras', () => {
  const r = JSON.parse(execFileSync(python(), [RUTA_NUCLEO, 'autoprueba'], { encoding: 'utf8' }));
  const s = r.sedes;
  assert.equal(s.exacto_gana_sobre_aproximado, true);
  assert.equal(s.exacto_elegido_ambiguo, true);
  assert.equal(s.exacto_candidatas, 2);
  assert.equal(s.aproximadas_cercanas, 1);
  assert.equal(s.sin_exactos_aproximado, true);
  assert.equal(s.nombre_exacto_lejos_del_centro, true);
  assert.equal(s.sin_candidatos, true);
  assert.equal(s.nombre_vacio, true);
  assert.equal(s.sin_prioridad_elige_cercano, true);
  assert.equal(s.con_prioridad_ambigua, true);
});

test('el estado y la distancia de un lugar prioritario dependen solo del mismo tipo en ambas fuentes', () => {
  const r = JSON.parse(execFileSync(python(), [RUTA_NUCLEO, 'autoprueba'], { encoding: 'utf8' }));
  const p = r.prioritarios;
  assert.equal(p.ambos, 'en_mincultura_y_openstreetmap');
  assert.equal(p.solo_min_otro_tipo_osm, 'solo_en_mincultura');
  assert.equal(p.solo_osm, 'solo_en_openstreetmap');
  assert.equal(p.ninguno, 'sin_registro_en_las_dos_fuentes');
  assert.equal(p.distancia_nula_sin_mismo_tipo, true);
  assert.equal(p.distancia_m, 1112);
});

test('el script reproducible declara las fuentes, licencias, salvaguardas y la caché sin contactos', () => {
  assert.ok(existsSync(RUTA_SCRIPT), 'falta scripts/cultura/informe.py');
  const codigo = readFileSync(RUTA_SCRIPT, 'utf8');
  assert.match(codigo, /te39-v28f/);
  assert.match(codigo, /CC_40_BY_SA/);
  assert.match(codigo, /ODbL/);
  assert.match(codigo, /\$select/);
  assert.match(codigo, /descripci_n|direcci_n_f_sica/);
  assert.match(codigo, /--pbf/);
  assert.match(codigo, /--salida/);
  assert.match(codigo, /--cache/);
  assert.match(codigo, /--offline/);
  assert.match(codigo, /--consultado/);
  assert.match(codigo, /--solo-entradas/);
  assert.match(codigo, /semilla/i);
  assert.match(codigo, /sha256/);
});

test('no se puede obtener el documento completo de metadatos y la licencia histórica es manual con fecha', () => {
  const dir = join(RAIZ, 'scripts/cultura');
  const archivos = readdirSync(dir).filter((n) => !n.startsWith('.'));
  assert.ok(archivos.includes('informe.py'));
  for (const nombre of archivos) {
    const contenido = readFileSync(join(dir, nombre), 'utf8');
    assert.ok(!contenido.includes(RUTA_METADATOS_COMPLETA), `${nombre} no debe contener la ruta de metadatos completa`);
    assert.ok(!contenido.includes(NOMBRE_CONSTANTE_META_VIEJA), `${nombre} no debe contener la constante de metadatos`);
    assert.ok(!contenido.includes(FUNCION_META_VIEJA), `${nombre} no debe contener ${FUNCION_META_VIEJA}`);
  }
  const codigo = readFileSync(RUTA_SCRIPT, 'utf8');
  assert.match(codigo, /determinaci[oó]n manual/i);
  assert.match(codigo, /FECHA_DETERMINACION_MIN\s*=\s*'2027-01-01'/);
  assert.match(codigo, /consulta_metadatos_completa'\s*:\s*False/);

  const r = leerInforme();
  const mc = r.fuentes.mincultura;
  assert.equal(mc.licencia_determinacion, 'manual');
  assert.equal(mc.licencia_fecha_determinacion, '2027-01-01');
  assert.match(mc.licencia_origen_determinacion, /lista blanca hist[oó]rica/i);
  assert.equal(r.metodo.licencias.consulta_metadatos_completa, false);
  assert.match(r.metodo.licencias.metadatos, /determinaci[oó]n manual/i);
  assert.ok(r.limitaciones.some((x) => /determinaci[oó]n manual/i.test(x)));
});

test('en modo en línea no se pide el documento completo de metadatos ni se sale a la red real', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cultura-186-metadatos-'));
  try {
    const arnes = join(dir, 'arnes.py');
    writeFileSync(arnes, [
      'import io',
      "import json",
      "import runpy",
      "import sys",
      "import urllib.request",
      "pedidas = []",
      "class Respuesta(io.BytesIO):",
      "    def __enter__(self):",
      "        return self",
      "    def __exit__(self, *args):",
      "        self.close()",
      "def falsa_urlopen(req, timeout=None):",
      "    url = req.full_url if hasattr(req, 'full_url') else str(req)",
      "    pedidas.append(url)",
      `    if '${RUTA_METADATOS_COMPLETA}' in url:`,
      "        raise AssertionError('consulta completa de metadatos: ' + url)",
      "    if 'resource/te39-v28f.json' in url:",
      "        if '$select=' not in url:",
      "            raise AssertionError('consulta sin selección explícita: ' + url)",
      "        return Respuesta(json.dumps([]).encode('utf-8'))",
      "    if url == 'https://www.openstreetmap.org/copyright':",
      "        return Respuesta(b'Open Database License (ODbL)')",
      "    raise AssertionError('URL no esperada: ' + url)",
      "urllib.request.urlopen = falsa_urlopen",
      "script, cache = sys.argv[1], sys.argv[2]",
      "sys.argv = ['informe.py', '--cache', cache, '--solo-entradas', '--consultado', '2027-01-01']",
      "try:",
      "    runpy.run_path(script, run_name='__main__')",
      "except SystemExit as exc:",
      "    if exc.code not in (0, None):",
      "        raise",
      "print(json.dumps({'pedidas': pedidas}))",
    ].join('\n'), 'utf8');
    const salida = execFileSync(python(), [arnes, RUTA_SCRIPT, join(dir, 'cache')], { encoding: 'utf8' });
    const lineas = salida.trim().split('\n');
    const fin = JSON.parse(lineas[lineas.length - 1]);
    assert.ok(fin.pedidas.length > 0, 'debe consultar las filas con selección explícita');
    assert.ok(fin.pedidas.some((u) => u.includes('resource/te39-v28f.json?$select=')));
    for (const url of fin.pedidas) {
      assert.ok(!url.includes(RUTA_METADATOS_COMPLETA), `no debe pedir metadatos completos: ${url}`);
    }
    const meta = JSON.parse(readFileSync(join(dir, 'cache', 'mincultura-te39-v28f.meta.json'), 'utf8'));
    assert.equal(meta.determinacion, 'manual');
    assert.equal(meta.fecha_determinacion, '2027-01-01');
    assert.equal(meta.fecha_consulta, '2027-01-01');
    sinContactos(JSON.stringify(meta));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('modo offline: la caché temporal reproduce las entradas con el mismo SHA256 y sin red', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cultura-186-test-'));
  try {
    const filas = FILAS_FIXTURE.map((f) => Object.fromEntries(CAMPOS_MC.map((c) => [c, f[c] ?? null])));
    const esperado = sha256Texto(textoCanonico(filas, CAMPOS_MC));
    writeFileSync(join(dir, 'mincultura-te39-v28f.json'), JSON.stringify({
      esquema: 1,
      dataset: 'te39-v28f',
      fecha_consulta: '2026-12-31',
      campos: CAMPOS_MC,
      url_consulta: 'https://www.datos.gov.co/resource/te39-v28f.json?$select=tipo_lugar',
      sha256_columnas_seleccionadas: esperado,
      filas,
    }), 'utf8');
    writeFileSync(join(dir, 'mincultura-te39-v28f.meta.json'), JSON.stringify({
      titulo: 'Fixture de prueba',
      autor: 'Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C.',
      atribucion: 'Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C.',
      licencia: 'CC BY-SA 4.0',
      licencia_id: 'CC_40_BY_SA',
      licencia_nombre_api: 'Creative Commons Attribution | Share Alike 4.0 International',
      licencia_comprobada: true,
      fecha_actualizacion_datos: '2026-12-30',
      rows_updated_at: 0,
      attribution_link: '',
      fecha_consulta: '2026-12-31',
      determinacion: 'manual',
      fecha_determinacion: '2026-12-31',
      origen_determinacion: 'lista blanca histórica verificada en el informe existente o la caché',
    }), 'utf8');
    writeFileSync(join(dir, 'osm-licencia.json'), JSON.stringify({
      odbl_confirmado: true,
      fecha_verificacion: '2026-12-31',
      url: 'https://www.openstreetmap.org/copyright',
    }), 'utf8');

    const salida = JSON.parse(execFileSync(python(), [RUTA_SCRIPT, '--offline', '--cache', dir, '--solo-entradas'], { encoding: 'utf8' }));
    assert.equal(salida.modo, 'offline');
    assert.equal(salida.fecha_consulta, '2026-12-31');
    assert.equal(salida.filas, filas.length);
    assert.deepEqual(salida.campos, CAMPOS_MC);
    assert.equal(salida.sha256_columnas_seleccionadas, esperado);
    assert.equal(salida.licencia_mincultura.id, 'CC_40_BY_SA');
    assert.equal(salida.licencia_mincultura.comprobada, true);
    assert.equal(salida.licencia_mincultura.determinacion, 'manual');
    assert.equal(salida.licencia_mincultura.fecha_determinacion, '2026-12-31');
    assert.equal(salida.licencia_osm.odbl_confirmado, true);
    assert.equal(salida.licencia_osm.verificacion, 'cache');
    assert.equal(salida.licencia_osm.fecha_verificacion, '2026-12-31');
    sinContactos(JSON.stringify(salida));

    // La caché solo guarda las columnas seleccionadas: nada de descripción ni contactos.
    const textoCache = readFileSync(join(dir, 'mincultura-te39-v28f.json'), 'utf8')
      + readFileSync(join(dir, 'mincultura-te39-v28f.meta.json'), 'utf8');
    assert.ok(!textoCache.includes('excluida'));
    for (const clave of ['contactEmail', 'contactName', 'rowsUpdatedBy', 'tableAuthor', 'owner']) {
      assert.ok(!textoCache.includes(clave), `la caché no debe contener ${clave}`);
    }

    // Sin caché: falla con un mensaje claro en vez de consultar la red.
    const vacia = join(dir, 'vacia');
    const sinCache = spawnSync(python(), [RUTA_SCRIPT, '--offline', '--cache', vacia, '--solo-entradas'], { encoding: 'utf8' });
    assert.notEqual(sinCache.status, 0);
    assert.match(sinCache.stderr, /caché/);

    // Caché corrupta: el SHA256 guardado no corresponde a las filas.
    const corrupta = mkdtempSync(join(dir, 'corrupta-'));
    const doc = JSON.parse(readFileSync(join(dir, 'mincultura-te39-v28f.json'), 'utf8'));
    doc.filas[0].nombre_del_lugar = 'Biblioteca cambiada';
    writeFileSync(join(corrupta, 'mincultura-te39-v28f.json'), JSON.stringify(doc), 'utf8');
    for (const nombre of ['mincultura-te39-v28f.meta.json', 'osm-licencia.json']) {
      writeFileSync(join(corrupta, nombre), readFileSync(join(dir, nombre)));
    }
    const corrupto = spawnSync(python(), [RUTA_SCRIPT, '--offline', '--cache', corrupta, '--solo-entradas'], { encoding: 'utf8' });
    assert.notEqual(corrupto.status, 0);
    assert.match(corrupto.stderr, /SHA256/);

    // Metadatos completos con contactos: la lista blanca los rechaza.
    const conContacto = mkdtempSync(join(dir, 'metadatos-completos-'));
    const metaContacto = JSON.parse(readFileSync(join(dir, 'mincultura-te39-v28f.meta.json'), 'utf8'));
    metaContacto.contactEmail = 'persona@example.org';
    writeFileSync(join(conContacto, 'mincultura-te39-v28f.meta.json'), JSON.stringify(metaContacto), 'utf8');
    for (const nombre of ['mincultura-te39-v28f.json', 'osm-licencia.json']) {
      writeFileSync(join(conContacto, nombre), readFileSync(join(dir, nombre)));
    }
    const rechazado = spawnSync(python(), [RUTA_SCRIPT, '--offline', '--cache', conContacto, '--solo-entradas'], { encoding: 'utf8' });
    assert.notEqual(rechazado.status, 0);
    assert.match(rechazado.stderr, /claves no permitidas/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el informe separa las fuentes y documenta autor, fecha, URL, licencia y atribución', () => {
  assert.ok(existsSync(RUTA_INFORME), 'falta scripts/cultura/informe.json');
  assert.ok(statSync(RUTA_INFORME).size < 5_000_000, 'el informe supera 5 MB');
  const texto = readFileSync(RUTA_INFORME, 'utf8');
  assert.doesNotMatch(texto, /\u2014/, 'no se permite raya larga');
  sinContactos(texto);
  const r = JSON.parse(texto);

  const mc = r.fuentes.mincultura;
  assert.equal(mc.url, 'https://www.datos.gov.co/d/te39-v28f');
  assert.match(mc.autor, /Ministerio de las Culturas/);
  assert.equal(mc.fecha_consulta, '2027-01-01');
  assert.equal(mc.licencia, 'CC BY-SA 4.0');
  assert.equal(mc.licencia_id, 'CC_40_BY_SA');
  assert.equal(mc.licencia_comprobada, true);
  assert.equal(mc.licencia_determinacion, 'manual');
  assert.equal(mc.licencia_fecha_determinacion, '2027-01-01');
  assert.ok(mc.atribucion.length > 20);

  const osm = r.fuentes.osm;
  assert.match(osm.autor, /OpenStreetMap contributors/);
  assert.equal(osm.licencia, 'ODbL 1.0');
  assert.equal(osm.licencia_comprobada, true);
  assert.match(osm.fecha, /2026-12-30/);
  assert.ok(osm.atribucion.includes('OpenStreetMap'));

  assert.match(r.metodo.licencias.separacion, /separad/i);
  assert.match(r.metodo.licencias.comparacion, /memoria/i);
  assert.equal(r.metodo.licencias.base_fusionada_publicada, false);
  assert.equal(r.metodo.tolerancias.duplicado_m, 50);
  assert.equal(r.metodo.tolerancias.cerca_sede_m, 250);
  assert.equal(r.metodo.tolerancias.coincidencia_m, 150);
  assert.equal(r.metodo.n_muestra, 100);
});

test('reproducibilidad: fechas de consulta y ejecución, SHA256 de las columnas seleccionadas y del PBF', async (t) => {
  const r = leerInforme();
  assert.match(r.fecha_consulta, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(r.fecha_ejecucion, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(r.fecha_ejecucion >= r.fecha_consulta, 'la ejecución no puede ser anterior a la consulta');
  assert.equal(r.fuentes.mincultura.fecha_consulta, r.fecha_consulta);
  assert.equal(r.fuentes.osm.sha256, r.entradas.pbf.sha256);

  const min = r.entradas.mincultura;
  assert.deepEqual(min.campos, CAMPOS_MC, 'solo las columnas seleccionadas');
  assert.equal(min.filas, r.mincultura.total + r.mincultura.sin_coordenadas);
  assert.match(min.sha256_columnas_seleccionadas, SHA256);
  assert.match(min.url_consulta, /te39-v28f\.json\?\$select=tipo_lugar,divipola,departamento,municipio,nombre_del_lugar,latitud,longitud,fuente/);
  assert.ok(!min.url_consulta.includes('$offset'));
  assert.match(min.fecha_consulta, /^\d{4}-\d{2}-\d{2}$/);

  const pbf = r.entradas.pbf;
  assert.match(pbf.sha256, SHA256);
  assert.equal(pbf.archivo, 'co.osm.pbf');
  assert.equal(pbf.bytes, 336672140);
  assert.equal(pbf.timestamp_osmosis, r.fuentes.osm.fecha);
  assert.equal(r.fuentes.osm.sha256, pbf.sha256);

  assert.match(r.metodo.reproducibilidad.offline, /--offline/);

  if (existsSync(RUTA_PBF)) {
    const medido = await sha256Archivo(RUTA_PBF);
    assert.equal(medido, pbf.sha256, 'SHA256 del PBF local');
    assert.equal(statSync(RUTA_PBF).size, pbf.bytes);
  } else {
    t.skip('sin co.osm.pbf local: SHA256 del PBF comprobado solo por formato');
  }
});

test('conteos de MinCultura: tipos, departamentos y sumas consistentes', () => {
  const r = leerInforme();
  const mc = r.mincultura;
  assert.equal(mc.total, 2846);
  assert.deepEqual(mc.por_tipo, {
    Biblioteca: 1568,
    'Casa de Cultura': 818,
    'Sala de Cine': 267,
    'Espacio para las Artes Escénicas': 193,
  });
  const deptos = Object.entries(mc.por_departamento);
  assert.equal(deptos.length, 33);
  let suma = 0;
  for (const [depto, v] of deptos) {
    assert.ok(depto.length > 0);
    let subtotal = 0;
    for (const tipo of Object.keys(mc.por_tipo)) {
      assert.ok(Number.isInteger(v[tipo]) && v[tipo] >= 0, `${depto} ${tipo}`);
      subtotal += v[tipo];
    }
    assert.equal(v.total, subtotal, `total de ${depto}`);
    suma += v.total;
  }
  assert.equal(suma, mc.total);
  assert.equal(mc.por_departamento['Bogotá, D. C.'].total, 131);
  assert.equal(mc.sin_coordenadas, 0);
  assert.equal(mc.salas_de_cine_con_nombre_generico, 267);
});

test('conteos de OpenStreetMap y comparación nacional sin mezclar registros', () => {
  const r = leerInforme();
  const osm = r.osm.por_tipo;
  assert.equal(osm.biblioteca, 682);
  assert.equal(osm.teatro, 396);
  assert.equal(osm.cine, 173);
  assert.equal(osm.centro_cultural, 188);
  assert.equal(osm.casa_cultura_por_nombre, 285);
  assert.equal(r.osm.relaciones_resueltas, 29);
  assert.equal(r.osm.sin_coordenadas, 0);

  const comp = r.comparacion;
  assert.ok(!('filas' in comp) && !('registros' in comp), 'la comparación no publica registros fusionados');
  assert.ok(!JSON.stringify(comp).includes('"latitud"'), 'sin coordenadas crudas');
  for (const tipo of Object.keys(r.mincultura.por_tipo)) {
    const c = comp.por_tipo[tipo];
    assert.ok(c, `comparación para ${tipo}`);
    assert.equal(c.mincultura, r.mincultura.por_tipo[tipo]);
    let prev = 0;
    for (const radio of ['50', '100', '250', '500', '1000']) {
      assert.ok(Number.isInteger(c[`mismo_tipo_${radio}m`]));
      assert.ok(c[`mismo_tipo_${radio}m`] >= prev, `${tipo} radio ${radio}`);
      assert.ok(c[`mismo_tipo_${radio}m`] <= c.mincultura);
      prev = c[`mismo_tipo_${radio}m`];
    }
    assert.ok(c.coincidencia_nombre_150m <= c.mismo_tipo_150m);
    assert.ok(c.mediana_distancia_m > 0);
  }
  const cl = comp.clasificacion;
  assert.equal(
    cl.sospecha_centro_municipal + cl.referencia_osm + cl.punto_compartido + cl.resto,
    r.mincultura.total,
  );
  assert.ok(cl.sospecha_centro_municipal > 0);
  assert.ok(cl.referencia_osm > 0);
  assert.ok(comp.duplicados.grupos_50m > 0);
  assert.equal(comp.duplicados.cerca_sede_250m.grupos > 0, true);
  assert.equal(comp.referencia_bibliotecas_pnleob.bibliotecas_publicas, 1568);
  assert.equal(comp.referencia_bibliotecas_pnleob.coincide, true);
});

test('sedes municipales: nombre exacto primero, incertidumbre contada y suma consistente', () => {
  const r = leerInforme();
  const s = r.metodo.sedes;
  assert.equal(s.municipios, 1108);
  assert.equal(s.exactas + s.aproximadas, s.emparejadas);
  assert.equal(s.emparejadas + s.sin_sede, s.municipios);
  assert.ok(s.exactas > 0 && s.aproximadas >= 0);
  assert.ok(s.ambiguas >= 0 && s.ambiguas <= s.emparejadas);
  assert.ok(Number.isInteger(s.divipolas_con_varios_nombres));
  assert.ok(Number.isInteger(s.cambian_sin_prioridad) && s.cambian_sin_prioridad <= s.emparejadas);
  assert.equal(s.sede_dentro_1km + s.sede_entre_1km_y_5km + s.sede_mas_de_5km, s.emparejadas);
  assert.ok(s.distancia_centro_maxima_m > 0 && s.distancia_centro_maxima_m <= 50000);
  assert.equal(s.cambian_sin_prioridad, 2);
  assert.equal(s.exactas, 1045);
  assert.equal(s.aproximadas, 32);
  assert.equal(s.ambiguas, 9);
  assert.match(r.metodo.sede_municipal, /nombre exacto/);
  assert.match(r.metodo.sede_municipal, /deduce|deducción/i);
  assert.ok(r.limitaciones.some((x) => /sede municipal/i.test(x) && /cabecera|deduce|deducción/i.test(x)));
});

test('duplicados: puntos exactos, tolerancia de 50 m y clasificación', () => {
  const r = leerInforme();
  const d = r.mincultura.duplicados;
  assert.equal(d.grupos_exactos, 1);
  assert.equal(d.filas_exactas, 2);
  assert.equal(d.grupos_50m, 277);
  assert.equal(d.filas_en_grupos_50m, 601);
  assert.equal(d.exceso_50m, 324);
  assert.equal(d.tamano_maximo_50m, 9);
  assert.equal(d.grupos_25m >= 250, true);
  assert.equal(d.grupos_100m >= 350, true);
  assert.ok(d.diametro_mediano_m > 0 && d.diametro_mediano_m < 50);
});

test('muestra de 100 lugares: tamaño, determinismo, errores e intervalos de Wilson', () => {
  const r = leerInforme();
  const m = r.muestra;
  assert.equal(m.n, 100);
  assert.equal(m.poblacion, 2846);
  assert.equal(m.semilla, 1862027);
  assert.equal(m.filas.length, 100);
  const permitidos = new Set([
    'sospecha_centro_municipal',
    'coincidencia_corroborada',
    'punto_compartido',
    'cerca_mismo_tipo',
    'lejos_mismo_tipo',
    'sin_referencia',
  ]);
  const conteo = {};
  const deptosValidos = new Set(Object.keys(r.mincultura.por_departamento));
  const tiposValidos = new Set(Object.keys(r.mincultura.por_tipo));
  for (const f of m.filas) {
    assert.ok(permitidos.has(f.estado), `estado inválido ${f.estado}`);
    assert.ok(deptosValidos.has(f.departamento), `departamento inválido ${f.departamento}`);
    assert.ok(tiposValidos.has(f.tipo_lugar), `tipo inválido ${f.tipo_lugar}`);
    assert.equal(typeof f.distancia_m, 'number');
    assert.ok(f.distancia_m >= 0 || f.distancia_m === -1);
    for (const prohibido of ['nombre', 'nombre_del_lugar', 'latitud', 'longitud', 'coordenadas', 'id_osm', 'id_mincultura']) {
      assert.ok(!(prohibido in f), `la muestra no publica ${prohibido}`);
    }
    conteo[f.estado] = (conteo[f.estado] ?? 0) + 1;
  }
  assert.equal(Object.values(conteo).reduce((a, b) => a + b, 0), 100);
  for (const [estado, v] of Object.entries(m.errores)) {
    assert.ok(Number.isInteger(v.k) && v.k >= 0 && v.k <= 100, estado);
    assert.equal(v.k, conteo[estado] ?? 0, `conteo de ${estado}`);
    assert.ok(Math.abs(v.p - v.k / 100) < 1e-9);
    const [bajo, alto] = wilson(v.k, 100);
    assert.ok(Math.abs(v.ic95[0] - bajo) < 0.002, `ic bajo ${estado}`);
    assert.ok(Math.abs(v.ic95[1] - alto) < 0.002, `ic alto ${estado}`);
    assert.ok(v.margen_pp >= 0 && v.margen_pp <= 50);
    assert.ok(v.margen_fpc_pp <= v.margen_pp + 1e-9, `FPC en ${estado}`);
  }
  assert.ok(m.errores.sospecha_centro_municipal.margen_pp > 0);
  assert.ok(m.desplazamiento_m.mediana > 0);
  assert.ok(m.desplazamiento_m.p90 >= m.desplazamiento_m.mediana);
});

test('los seis lugares prioritarios aparecen con estado según el mismo tipo en ambas fuentes', () => {
  const r = leerInforme();
  const p = r.comparacion.prioritarios;
  assert.equal(p.length, 6);
  const nombres = p.map(x => x.nombre);
  assert.ok(nombres.includes('Biblioteca Virgilio Barco'));
  assert.ok(nombres.includes('Biblioteca España'));
  assert.ok(nombres.includes('Teatro Colón'));
  assert.ok(nombres.includes('Teatro Heredia'));
  assert.ok(nombres.includes('Teatro Jorge Eliécer Gaitán'));
  assert.ok(nombres.includes('Cinemateca de Bogotá'));
  for (const x of p) {
    for (const k of ['en_mincultura', 'en_osm', 'en_osm_mismo_tipo', 'en_mincultura_mismo_tipo', 'en_osm_otro_tipo', 'en_mincultura_otro_tipo']) {
      assert.equal(typeof x[k], 'boolean', `${x.nombre} ${k}`);
    }
    assert.ok(x.estado.length > 0);
    assert.equal(x.en_mincultura_mismo_tipo, x.registros_mincultura_mismo_tipo > 0);
    assert.equal(x.en_osm_mismo_tipo, x.registros_osm_mismo_tipo > 0);
    assert.equal(x.en_osm_otro_tipo, x.en_osm && !x.en_osm_mismo_tipo);
    assert.equal(x.en_mincultura_otro_tipo, x.en_mincultura && !x.en_mincultura_mismo_tipo);
    const estadoEsperado = nucleoEstado(x.en_mincultura_mismo_tipo, x.en_osm_mismo_tipo);
    assert.equal(x.estado, estadoEsperado, x.nombre);
    assert.equal(x.distancia_m !== null, x.en_mincultura_mismo_tipo && x.en_osm_mismo_tipo, `distancia de ${x.nombre}`);
  }
  const virgilio = p.find(x => x.nombre === 'Biblioteca Virgilio Barco');
  assert.equal(virgilio.en_mincultura_mismo_tipo, true);
  assert.equal(virgilio.en_osm_mismo_tipo, true);
  assert.equal(virgilio.estado, 'en_mincultura_y_openstreetmap');
  assert.ok(virgilio.distancia_m > 0);
});

function nucleoEstado(hayMc, hayOsmTipo) {
  if (hayMc && hayOsmTipo) return 'en_mincultura_y_openstreetmap';
  if (hayOsmTipo) return 'solo_en_openstreetmap';
  if (hayMc) return 'solo_en_mincultura';
  return 'sin_registro_en_las_dos_fuentes';
}

test('el resumen legible en español reproduce el informe, sin doble punto ni rutas locales, y se regenera igual', () => {
  assert.ok(existsSync(RUTA_RESUMEN_MD), 'falta scripts/cultura/INFORME.md');
  const texto = readFileSync(RUTA_RESUMEN_MD, 'utf8');
  assert.ok(statSync(RUTA_RESUMEN_MD).size < 5_000_000);
  assert.doesNotMatch(texto, /\u2014/, 'no se permite raya larga');
  assert.doesNotMatch(texto, /\.\./, 'no se permiten dos puntos seguidos');
  assert.doesNotMatch(texto, /\/(?:Users|home|tmp|var|opt)\//, 'sin rutas locales del equipo');
  sinContactos(texto);
  const r = leerInforme();
  assert.match(texto, /MinCultura frente a OpenStreetMap/);
  assert.match(texto, /CC BY-SA 4\.0/);
  assert.match(texto, /ODbL 1\.0/);
  assert.match(texto, /277 grupos, 601 filas/);
  assert.ok(texto.includes(`| sospecha_centro_municipal | ${r.comparacion.clasificacion.sospecha_centro_municipal} |`));
  assert.match(texto, /Muestra de 100 lugares/);
  assert.match(texto, /Conteos por departamento/);
  assert.doesNotMatch(texto, /Aantallen/i);

  // Fechas y SHA256 de las entradas, visibles en el resumen.
  assert.match(texto, new RegExp(`Fecha de consulta de MinCultura: ${r.fecha_consulta} \\(hora de Colombia\\)`));
  assert.ok(texto.includes(r.fecha_ejecucion));
  assert.ok(texto.includes(r.entradas.mincultura.sha256_columnas_seleccionadas));
  assert.ok(texto.includes(r.entradas.pbf.sha256));
  const s = r.metodo.sedes;
  assert.match(texto, new RegExp(`${s.exactas} por nombre exacto, ${s.aproximadas} aproximados`));
  assert.match(texto, /267 de 267 registros se llaman genéricamente/);

  // Comando portable, con resumen.py, modo offline y dependencias.
  const bloque = texto.slice(texto.indexOf('## Reproducir'));
  assert.match(bloque, /python3 scripts\/cultura\/informe\.py --pbf [^\n]*--salida scripts\/cultura\/informe\.json/);
  assert.match(bloque, /python3 scripts\/cultura\/resumen\.py/);
  assert.match(bloque, /--offline/);
  assert.match(bloque, /--solo-entradas/);
  assert.match(bloque, /pip install osmium/);
  assert.match(bloque, /node --test test\/cultura\.test\.mjs/);
  assert.match(bloque, new RegExp(`pyosmium .*${r.entorno.osmium}`));
  assert.doesNotMatch(bloque, /~/);

  // La tabla de prioritarios y el hallazgo salen de los datos, no de texto fijo.
  for (const x of r.comparacion.prioritarios) {
    assert.ok(texto.includes(`| ${x.nombre} |`), x.nombre);
  }
  const ambos = r.comparacion.prioritarios.filter(x => x.estado === 'en_mincultura_y_openstreetmap').map(x => x.nombre);
  assert.ok(texto.includes(`aparecen en las dos fuentes: ${ambos.join(', ')}`));

  // Regenerar el resumen desde el informe da exactamente el mismo archivo.
  const dir = mkdtempSync(join(tmpdir(), 'cultura-186-resumen-'));
  try {
    const salida = join(dir, 'INFORME.md');
    execFileSync(python(), [RUTA_RESUMEN, '--informe', RUTA_INFORME, '--salida', salida], { encoding: 'utf8' });
    assert.equal(readFileSync(salida, 'utf8'), texto, 'INFORME.md no está regenerado desde informe.json');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
