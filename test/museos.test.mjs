// Pruebas sin red y sin PBF obligatorio para los agregados de museos.
// MinCultura te39-v28f (CC BY-SA 4.0) y OpenStreetMap (ODbL 1.0) se comprueban
// por separado; solo se publican conteos y nunca nombres, coordenadas ni sitios
// arqueológicos. La ficha de fuente y licencia es la histórica del 2027-01-01:
// no se consulta el documento de metadatos ni se abre ninguna conexión.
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
const RUTA_SCRIPT = join(RAIZ, 'scripts/museos/museos.py');
const RUTA_RESUMEN = join(RAIZ, 'scripts/museos/resumen.py');
const RUTA_MC = join(RAIZ, 'scripts/museos/mincultura-museos.json');
const RUTA_OSM = join(RAIZ, 'scripts/museos/osm-museos.json');
const RUTA_INFORME = join(RAIZ, 'scripts/museos/informe.json');
const RUTA_MD = join(RAIZ, 'scripts/museos/INFORME.md');
const RUTA_EJEMPLO = join(RAIZ, 'scripts/museos/ejemplo.osm');
const RUTA_PBF = join(homedir(), 'projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf');

const CAMPOS_FILA = ['departamento', 'municipio', 'tipo_lugar', 'museos'];
const CATEGORIA = 'Museo / Entidad Museal';
const FECHA_FICHA = '2027-01-01';
const SHA256 = /^[0-9a-f]{64}$/;

// Envoltura que carga museos.py como módulo con urllib y socket prohibidos y
// devuelve en stderr los intentos de conexión; así se prueba el modo sin red.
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
  'spec = importlib.util.spec_from_file_location("museos_bajo_prueba", ruta)',
  'mod = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(mod)',
  'sys.argv = [ruta] + sys.argv[2:]',
  'try:',
  '    mod.main()',
  'except SystemExit as exc:',
  '    if exc.code not in (None, 0):',
  '        print(exc.code if isinstance(exc.code, str) else "exit %r" % (exc.code,), file=sys.stderr)',
  '        sys.exit(exc.code if isinstance(exc.code, int) else 1)',
  'finally:',
  '    print("INTENTOS=" + json.dumps(intentos), file=sys.stderr)',
  '',
].join('\n');

// Doble estricto de la lista de etiquetas: rechaza iterar y leer cualquier valor
// que no sea de selección. Si museos.py iterara etiquetas o pidiera otro valor,
// clasificar_etiquetas fallaría.
const ENVOLVENTE_DOBLE_ETIQUETAS = [
  'import importlib.util, json, sys',
  'ruta = sys.argv[1]',
  'spec = importlib.util.spec_from_file_location("museos_bajo_prueba", ruta)',
  'mod = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(mod)',
  '',
  'class EtiquetasDobles:',
  '    def __init__(self, presentes, valores):',
  '        self.presentes = set(presentes)',
  '        self.valores = dict(valores)',
  '        self.comprobadas = []',
  '    def __contains__(self, k):',
  '        self.comprobadas.append(k)',
  '        return k in self.presentes',
  '    def __iter__(self):',
  '        raise AssertionError("iteracion de etiquetas prohibida")',
  '    def __len__(self):',
  '        raise AssertionError("longitud de etiquetas prohibida")',
  '    def __getitem__(self, k):',
  '        return self.get(k)',
  '    def get(self, k, por_defecto=None):',
  '        if k not in mod.ETIQUETAS_SELECCION:',
  '            raise AssertionError("valor de etiqueta no permitido: " + k)',
  '        return self.valores.get(k, por_defecto)',
  '',
  'def rechaza(llamada):',
  '    try:',
  '        llamada()',
  '    except AssertionError:',
  '        return True',
  '    return False',
  '',
  'resultado = {}',
  '# El doble es estricto por sí mismo: iterar, medir y leer valores ajenos fallan.',
  'd = EtiquetasDobles(["tourism", "name", "contact:phone", "addr:housename"], {"tourism": "museum"})',
  'resultado["doble_rechaza_iteracion"] = rechaza(lambda: iter(d)) and rechaza(lambda: len(d)) and rechaza(lambda: list(d))',
  'resultado["doble_rechaza_valores"] = all(rechaza(lambda k=k: d.get(k)) for k in ("name", "contact:phone", "museum", "opening_hours")) and rechaza(lambda: d["name"])',
  'd.comprobadas = []',
  'r = mod.clasificar_etiquetas(d)',
  'resultado["museo_tourism"] = r == {"turismo": True, "amenity": False, "claves": ["tourism", "name"]}',
  'resultado["solo_lista_fija_comprobada"] = d.comprobadas == list(mod.CLAVES_VIGILADAS)',
  'a = EtiquetasDobles(["amenity", "addr:city", "email", "contact:person"], {"amenity": "museum"})',
  'ra = mod.clasificar_etiquetas(a)',
  'resultado["museo_amenity"] = ra == {"turismo": False, "amenity": True, "claves": ["amenity", "addr:city"]} and a.comprobadas == list(mod.CLAVES_VIGILADAS)',
  'n = EtiquetasDobles(["tourism", "name"], {"tourism": "attraction"})',
  'resultado["no_museo_devuelve_none"] = mod.clasificar_etiquetas(n) is None and n.comprobadas == []',
  'v = EtiquetasDobles(["tourism"], {"tourism": ""})',
  'resultado["valor_vacio_no_es_museo"] = mod.clasificar_etiquetas(v) is None',
  'print(json.dumps(resultado, sort_keys=True))',
  '',
].join('\n');

function python() {
  const candidatos = [
    process.env.MUSEOS_PYTHON,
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
  return null;
}

function leerJson(ruta) {
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

function hashFilas(filas) {
  const orden = [...filas].sort((a, b) => {
    for (const campo of ['departamento', 'municipio', 'tipo_lugar']) {
      if (a[campo] < b[campo]) return -1;
      if (a[campo] > b[campo]) return 1;
    }
    return 0;
  });
  const canon = orden.map((f) => ({
    departamento: f.departamento,
    municipio: f.municipio,
    museos: f.museos,
    tipo_lugar: f.tipo_lugar,
  }));
  return createHash('sha256').update(JSON.stringify(canon), 'utf8').digest('hex');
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

function sinDatosSensibles(texto, ruta) {
  assert.doesNotMatch(texto, /\u2014/, `raya larga en ${ruta}`);
  assert.doesNotMatch(texto, /[\w.+-]+@[\w-]+\.[\w.-]+/, `correo en ${ruta}`);
  assert.doesNotMatch(texto, /\b[36]\d{9}\b/, `teléfono en ${ruta}`);
  for (const clave of ['descripci_n', 'direcci_n_f_sica', 'contactEmail', 'contactName',
    'rowsUpdatedBy', 'rowsUpdatedAt', 'tableAuthor', 'licenseId', 'owner', 'nombre_del_lugar',
    'latitud', 'longitud', 'coordenadas']) {
    assert.ok(!texto.includes(`"${clave}"`), `clave prohibida ${clave} en ${ruta}`);
  }
}

function sinRutasLocales(texto) {
  assert.doesNotMatch(texto, /\/(?:Users|home|tmp|var|opt)\//, 'ruta local del equipo');
}

function tieneOsmium(ejecutable) {
  if (!ejecutable) return false;
  const prueba = spawnSync(ejecutable, ['-c', 'import osmium'], { encoding: 'utf8' });
  return prueba.status === 0;
}

function ejecutarSinRed(py, args) {
  const dir = mkdtempSync(join(tmpdir(), 'museos-red-'));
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

test('el núcleo puro de museos pasa sus autopruebas sin red ni PBF', () => {
  const py = python();
  assert.ok(py, 'no hay Python disponible');
  assert.ok(existsSync(RUTA_SCRIPT), 'falta scripts/museos/museos.py');
  const salida = JSON.parse(execFileSync(py, ['-B', RUTA_SCRIPT, '--autoprueba'], { encoding: 'utf8' }));
  assert.equal(salida.consulta_agregada, true);
  assert.equal(salida.solo_columnas_permitidas, true);
  assert.equal(salida.rechaza_columnas_prohibidas, true);
  assert.equal(salida.rechaza_sitio_arqueologico, true);
  assert.equal(salida.suma_agregados, true);
  assert.equal(salida.conteo_faltantes, true);
  assert.equal(salida.comparacion_simple, true);
  // Correcciones del issue 171: ficha histórica sin metadatos, sin nombres y sin red.
  assert.equal(salida.sin_descarga_de_metadatos, true);
  assert.equal(salida.rechaza_ficha_sin_licencia, true);
  assert.equal(salida.sin_nombres, true);
  assert.equal(salida.sin_red_rechaza_conexion, true);
  // Reparación offline del issue 171: presencia por lista fija, sin iterar etiquetas.
  assert.equal(salida.solo_claves_vigiladas, true);
  const ficha = salida.ficha_historica;
  assert.equal(ficha.licencia, 'CC BY-SA 4.0');
  assert.equal(ficha.licencia_id, 'CC_40_BY_SA');
  assert.equal(ficha.licencia_comprobada, true);
  assert.equal(ficha.licencia_comprobada_fecha, FECHA_FICHA);
  assert.equal(ficha.fecha_actualizacion_datos, FECHA_FICHA);
  assert.match(ficha.atribucion, /Ministerio de las Culturas/);
  assert.equal(ficha.fuente, 'https://www.datos.gov.co/d/te39-v28f');
  assert.ok(!Object.keys(ficha).some((k) => /meta|contact|owner|author|rows|email/i.test(k)), 'la ficha no trae campos de catálogo');

  const consulta = decodeURIComponent(salida.url_consulta);
  assert.match(consulta, /\$select=departamento,municipio,tipo_lugar,count\(\*\) as museos/);
  assert.match(consulta, /\$where=tipo_lugar='Museo \/ Entidad Museal'/);
  assert.match(consulta, /\$group=departamento,municipio,tipo_lugar/);
  for (const prohibido of ['latitud', 'longitud', 'coordenadas', 'nombre_del_lugar',
    'divipola', 'descripci_n', 'direcci_n_f_sica', 'direcci_n', 'Sitio Arqueol', 'fuente']) {
    assert.ok(!consulta.includes(prohibido), `la consulta no debe pedir ${prohibido}`);
  }
});

test('el script declara la consulta agregada, las licencias y las opciones reproducibles', () => {
  assert.ok(existsSync(RUTA_SCRIPT), 'falta scripts/museos/museos.py');
  const codigo = readFileSync(RUTA_SCRIPT, 'utf8');
  assert.match(codigo, /te39-v28f/);
  assert.match(codigo, /CC_40_BY_SA/);
  assert.match(codigo, /ODbL/);
  assert.match(codigo, /\$select/);
  assert.match(codigo, /\$group/);
  assert.match(codigo, /\$where/);
  assert.match(codigo, /--pbf/);
  assert.match(codigo, /--salida/);
  assert.match(codigo, /--autoprueba/);
  assert.match(codigo, /--solo-osm/);
  assert.match(codigo, /--solo-mincultura/);
  assert.match(codigo, /--usar-mincultura/);
  assert.match(codigo, /--usar-osm/);
  assert.match(codigo, /--sin-red/);
  assert.match(codigo, /--fecha-consulta/);
  assert.match(codigo, /sha256/i);
  // Ni metadatos de Socrata ni nombres de OSM: no existe la descarga ni la lectura de valores.
  assert.doesNotMatch(codigo, /URL_META|api\/views|rowsUpdatedAt|licenseId|obtener_metadatos|pedir_metadatos/);
  assert.doesNotMatch(codigo, /tags\.get\('name'|'nombre'|\.get\('nombre'|nombre_repetido|grupos_nombre|\['duplicados'\]|'duplicados':/);
  const valoresLeidos = [...codigo.matchAll(/tags\.get\('([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(valoresLeidos)].sort(), ['amenity', 'tourism'], 'solo se leen los valores de selección');
  // Presencia por lista fija: ninguna iteración de la lista de etiquetas.
  assert.match(codigo, /for k in CLAVES_VIGILADAS if k in tags/);
  assert.doesNotMatch(codigo, /for\s+\w+\s+in\s+(?:o\.)?tags\b|tags\.(?:items|keys|values)\(\)/, 'no se itera la lista de etiquetas');
  // Sin red por defecto: una sola salida a la red (pedir_json) y ninguna comprobación en línea fuera de --solo-mincultura.
  assert.match(codigo, /RED_PERMITIDA = False/);
  assert.doesNotMatch(codigo, /verificar_licencia_osm|URL_OSM_COPYRIGHT|pedir_texto/, 'ninguna consulta en línea fuera del agregado de --solo-mincultura');
  assert.equal((codigo.match(/urlopen\(/g) || []).length, 1, 'una sola salida a la red');
  assert.equal((codigo.match(/obtener_mincultura\(/g) || []).length, 2, 'obtener_mincultura solo se llama desde --solo-mincultura');
  assert.match(codigo, /FECHA_FICHA = '2027-01-01'/);
});

test('doble de etiquetas: la clasificación no itera ni lee valores fuera de tourism/amenity', () => {
  const py = python();
  assert.ok(py, 'no hay Python disponible');
  const dir = mkdtempSync(join(tmpdir(), 'museos-doble-'));
  try {
    const envolvente = join(dir, 'doble_etiquetas.py');
    writeFileSync(envolvente, ENVOLVENTE_DOBLE_ETIQUETAS);
    const r = spawnSync(py, ['-B', envolvente, RUTA_SCRIPT], { cwd: RAIZ, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const salida = JSON.parse(r.stdout);
    assert.deepEqual(Object.keys(salida).sort(), [
      'doble_rechaza_iteracion', 'doble_rechaza_valores', 'museo_amenity', 'museo_tourism',
      'no_museo_devuelve_none', 'solo_lista_fija_comprobada', 'valor_vacio_no_es_museo',
    ]);
    // El doble es estricto (iterar y leer otros valores fallan) y museos.py no lo activa.
    for (const [k, v] of Object.entries(salida)) assert.equal(v, true, k);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('MinCultura: 909 registros agregados, 323 filas y 32 departamentos sin campos prohibidos', () => {
  assert.ok(existsSync(RUTA_MC), 'falta scripts/museos/mincultura-museos.json');
  assert.ok(statSync(RUTA_MC).size < 5_000_000, 'el agregado supera 5 MB');
  const texto = readFileSync(RUTA_MC, 'utf8');
  sinDatosSensibles(texto, RUTA_MC);
  const r = JSON.parse(texto);

  assert.equal(r.dataset, 'te39-v28f');
  assert.equal(r.fuente, 'https://www.datos.gov.co/d/te39-v28f');
  assert.match(r.autor_institucional, /Ministerio de las Culturas/);
  assert.match(r.atribucion, /MinCultura/);
  assert.equal(r.licencia, 'CC BY-SA 4.0');
  assert.equal(r.licencia_id, 'CC_40_BY_SA');
  assert.equal(r.licencia_comprobada, true);
  assert.equal(r.categoria, CATEGORIA);
  assert.equal(r.fecha_consulta, FECHA_FICHA);
  assert.match(r.fecha_actualizacion_datos, /^2027-01-0[12]$/);
  assert.match(r.filtro_servidor, /tipo_lugar='Museo \/ Entidad Museal'/);
  assert.match(r.url_consulta, /te39-v28f\.json\?\$select=departamento,municipio,tipo_lugar,count/);
  assert.ok(!decodeURIComponent(r.url_consulta).includes('latitud'));
  assert.ok(!decodeURIComponent(r.url_consulta).includes('nombre_del_lugar'));
  assert.equal(r.total, 909);
  assert.equal(r.filas, 323);
  assert.equal(r.departamentos, 32);
  assert.equal(r.departamentos_con_registro, 31);
  assert.equal(r.sin_regionalizar, 1);
  assert.ok(Array.isArray(r.limitaciones) && r.limitaciones.length >= 4);

  assert.equal(r.por_departamento_municipio.length, 323);
  const vistos = new Set();
  let suma = 0;
  for (const f of r.por_departamento_municipio) {
    assert.deepEqual(Object.keys(f).sort(), [...CAMPOS_FILA].sort(), 'solo campos permitidos');
    assert.equal(typeof f.departamento, 'string');
    assert.ok(f.departamento.length > 0);
    assert.equal(typeof f.municipio, 'string');
    assert.ok(f.municipio.length > 0);
    assert.equal(f.tipo_lugar, CATEGORIA);
    assert.ok(Number.isInteger(f.museos) && f.museos > 0);
    const clave = `${f.departamento}\u0000${f.municipio}`;
    assert.ok(!vistos.has(clave), `fila repetida ${clave}`);
    vistos.add(clave);
    suma += f.museos;
  }
  assert.equal(suma, 909);
  assert.equal(r.sha256_filas, hashFilas(r.por_departamento_municipio));

  const deptos = new Map(r.por_departamento.map((d) => [d.departamento, d.museos]));
  assert.equal(deptos.size, 32);
  assert.equal(deptos.get('Antioquia'), 128);
  assert.equal(deptos.get('Bogotá, D. C.'), 106);
  assert.equal(deptos.get('Valle del Cauca'), 67);
  assert.equal(deptos.get('Por regionalizar'), 1);
  let sumaDeptos = 0;
  for (const d of r.por_departamento) {
    assert.deepEqual(Object.keys(d).sort(), ['departamento', 'museos']);
    assert.ok(Number.isInteger(d.museos) && d.museos > 0);
    sumaDeptos += d.museos;
  }
  assert.equal(sumaDeptos, 909);
  const bogota = r.por_departamento_municipio.find((f) => f.departamento === 'Antioquia' && f.municipio === 'Medellín');
  assert.equal(bogota.museos, 44);
  assert.ok(!r.por_departamento_municipio.some((f) => f.tipo_lugar === 'Sitio Arqueológico'));
});

test('OpenStreetMap: 394 elementos, conteos por tipo y faltantes coherentes sin analizar nombres', () => {
  assert.ok(existsSync(RUTA_OSM), 'falta scripts/museos/osm-museos.json');
  assert.ok(statSync(RUTA_OSM).size < 5_000_000, 'el agregado supera 5 MB');
  const texto = readFileSync(RUTA_OSM, 'utf8');
  sinDatosSensibles(texto, RUTA_OSM);
  const r = JSON.parse(texto);

  assert.equal(r.fuente, 'https://www.openstreetmap.org');
  assert.match(r.autor, /OpenStreetMap contributors/);
  assert.match(r.atribucion, /OpenStreetMap/);
  assert.equal(r.licencia, 'ODbL 1.0');
  assert.equal(r.licencia_comprobada, true);
  assert.equal(r.licencia_comprobada_fecha, FECHA_FICHA);
  assert.match(r.licencia_comprobada_origen, /historico del 2027-01-01/);
  assert.equal(r.fecha_pbf, '2026-12-30T21:21:26Z');
  assert.equal(r.archivo, 'co.osm.pbf');
  assert.equal(r.bytes, 336672140);
  assert.match(r.sha256, SHA256);
  assert.ok(Array.isArray(r.limitaciones) && r.limitaciones.length >= 3);

  assert.equal(r.total_elementos, 394);
  assert.deepEqual(r.por_tipo_elemento, { nodo: 216, via: 157, relacion: 21 });
  assert.equal(r.por_tipo_elemento.nodo + r.por_tipo_elemento.via + r.por_tipo_elemento.relacion, 394);
  assert.equal(r.por_etiqueta['tourism=museum'], 393);
  assert.equal(r.por_etiqueta['amenity=museum'], 1);

  const f = r.faltantes;
  assert.equal(f.sin_nombre, 31);
  assert.equal(f.con_nombre, 363);
  assert.equal(f.sin_nombre + f.con_nombre, 394);
  assert.equal(f.sin_tipo_museo, 314);
  assert.equal(f.con_tipo_museo, 80);
  assert.equal(f.sin_tipo_museo + f.con_tipo_museo, 394);
  assert.equal(f.sin_direccion, 307);
  assert.equal(f.sin_sitio_web, 351);
  assert.equal(f.sin_etiqueta_horario, 321);
  assert.equal(f.con_etiqueta_horario, 73);
  assert.equal(f.sin_etiqueta_horario + f.con_etiqueta_horario, 394);
  assert.equal(f.sin_accesibilidad, 377);
  assert.equal(f.sin_identificador_externo, 348);
  assert.equal(f.sin_operador, 339);
  assert.equal(f.sin_tarifa, 332);
  assert.equal(f.sin_addr_state, 393);
  assert.equal(f.con_addr_state, 1);
  assert.equal(f.sin_addr_state + f.con_addr_state, 394);
  for (const v of Object.values(f)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 394);
  assert.equal(r.geometria.nodos_sin_ubicacion, 0);
  assert.equal(r.geometria.ways_relations_verificados, false);

  // Aserciones de privacidad en lugar del análisis de nombres repetidos.
  assert.equal(r.duplicados, undefined, 'no se publica análisis de nombres repetidos');
  assert.equal(r.privacidad.nombres_leidos, false);
  assert.deepEqual(r.privacidad.valores_leidos_para_seleccion, ['tourism', 'amenity']);
  assert.equal(r.privacidad.otros_valores_leidos, false);
  assert.equal(r.privacidad.solo_presencia_de_claves, true);
  assert.equal(r.privacidad.coordenadas_cargadas, false);
  assert.equal(r.privacidad.duplicados_por_nombre_medidos, false);
  assert.ok(!texto.includes('"name"'), 'solo se cuenta la presencia de la clave name, nunca su valor');

  // Ningún nombre, identificador de elemento ni coordenada en el archivo OSM.
  const claves = clavesEn(r);
  for (const prohibida of ['nombre_del_lugar', 'name', 'lat', 'lon', 'latitud', 'longitud', 'coordenadas', 'duplicados']) {
    assert.ok(!claves.some((k) => k.endsWith(`.${prohibida}`)), `clave ${prohibida} en OSM`);
  }
  assert.ok(!texto.includes('Museo del Oro'));
});

test('informe: fuentes separadas, comparación nacional admisible y límites explícitos', () => {
  assert.ok(existsSync(RUTA_INFORME), 'falta scripts/museos/informe.json');
  assert.ok(statSync(RUTA_INFORME).size < 5_000_000);
  const texto = readFileSync(RUTA_INFORME, 'utf8');
  sinDatosSensibles(texto, RUTA_INFORME);
  sinRutasLocales(texto);
  const r = JSON.parse(texto);

  assert.match(r.titulo, /Museos/);
  assert.match(r.fecha_ejecucion, /^2027-01-0[12]$/);
  assert.equal(r.fecha_consulta, FECHA_FICHA);

  const mc = r.fuentes.mincultura;
  assert.equal(mc.url, 'https://www.datos.gov.co/d/te39-v28f');
  assert.match(mc.autor_institucional, /Ministerio de las Culturas/);
  assert.equal(mc.licencia, 'CC BY-SA 4.0');
  assert.equal(mc.licencia_id, 'CC_40_BY_SA');
  assert.equal(mc.licencia_comprobada, true);
  assert.equal(mc.licencia_comprobada_fecha, FECHA_FICHA);
  assert.match(mc.licencia_origen, /ficha historica del 2027-01-01.*sin consulta de metadatos/);
  assert.equal(mc.fecha_consulta, FECHA_FICHA);
  assert.ok(mc.atribucion.length > 20);

  const osm = r.fuentes.osm;
  assert.equal(osm.url, 'https://www.openstreetmap.org');
  assert.match(osm.autor, /OpenStreetMap contributors/);
  assert.equal(osm.licencia, 'ODbL 1.0');
  assert.equal(osm.licencia_comprobada, true);
  assert.equal(osm.licencia_comprobada_fecha, FECHA_FICHA);
  assert.equal(osm.fecha, '2026-12-30T21:21:26Z');
  assert.equal(osm.sha256, r.entradas.pbf.sha256);

  assert.equal(r.mincultura.total, 909);
  assert.equal(r.mincultura.filas, 323);
  assert.equal(r.mincultura.departamentos, 32);
  assert.equal(r.osm.total_elementos, 394);
  assert.equal(r.comparacion.mincultura_total, 909);
  assert.equal(r.comparacion.osm_total, 394);
  assert.equal(r.comparacion.diferencia, 515);
  assert.ok(Math.abs(r.comparacion.razon - 909 / 394) < 0.01);
  assert.equal(r.comparacion.comparable, false);
  assert.equal(r.comparacion.por_departamento_posible, false);
  assert.match(r.comparacion.motivo_sin_departamentos_osm, /^Solo 1 de 394 elementos OSM tiene addr:state/);
  assert.match(r.comparacion.motivo_sin_departamentos_osm, new RegExp(`^Solo ${r.osm.faltantes.con_addr_state} de ${r.osm.total_elementos} `));
  assert.equal(r.osm.referencia_overpass.museos, 385);
  assert.equal(r.osm.referencia_overpass.fecha, FECHA_FICHA);

  assert.match(r.metodo.licencias.separacion, /separad/i);
  assert.match(r.metodo.licencias.comparacion, /memoria/i);
  assert.equal(r.metodo.licencias.base_fusionada_publicada, false);
  assert.match(r.metodo.licencias.mincultura_comprobada, /licencia_id.*atribucion institucional/);
  assert.match(r.metodo.licencias.osm_comprobada, /historico del 2027-01-01/);
  // Regenerado sin red desde los agregados existentes; sin metadatos ni nombres.
  assert.equal(r.metodo.red.sin_red, true);
  assert.equal(r.metodo.red.metadatos_descargados, false);
  assert.match(r.metodo.red.consulta_metadatos, /No se consulta el documento de metadatos/);
  assert.equal(r.entradas.mincultura.origen, 'agregado existente mincultura-museos.json, sin red');
  assert.equal(r.entradas.pbf.origen, 'agregado existente osm-museos.json, sin PBF ni red');
  const pv = r.metodo.privacidad;
  for (const k of ['coordenadas_descargadas', 'nombres_descargados', 'nombres_osm_leidos', 'otros_valores_osm_leidos',
    'duplicados_por_nombre_medidos', 'sitios_arqueologicos_descargados', 'metadatos_descargados',
    'metadatos_personales_guardados', 'apertura_inferida', 'obras_o_imagenes']) {
    assert.equal(pv[k], false, k);
  }
  assert.deepEqual(pv.valores_etiquetas_osm_leidos, ['tourism', 'amenity']);
  assert.ok(r.metodo.osm.claves_vigiladas.includes('name') && r.metodo.osm.claves_vigiladas.includes('addr:state'));
  assert.ok(!r.metodo.osm.claves_vigiladas.some((c) => /contact:phone|contact:email|email|phone/.test(c)), 'claves de contacto fuera de la vigilancia');
  assert.equal(r.osm.duplicados, undefined);
  assert.deepEqual(r.osm.privacidad, leerJson(RUTA_OSM).privacidad);
  assert.match(r.metodo.osm.nombres, /no se miden duplicados por nombre/);
  assert.equal(r.metodo.mincultura.paginado, false);
  assert.ok(r.entradas.mincultura.campos.includes('departamento'));
  assert.ok(r.entradas.mincultura.campos.includes('municipio'));
  assert.ok(r.entradas.mincultura.campos.includes('tipo_lugar'));
  assert.ok(!r.entradas.mincultura.campos.some((c) => /latitud|longitud|nombre|divipola|fuente/.test(c)));
  assert.equal(r.entradas.mincultura.sha256_filas, hashFilas(leerJson(RUTA_MC).por_departamento_municipio));

  const lim = r.limitaciones.join(' ');
  assert.match(lim, /no son comparables|no comparable/i);
  assert.match(lim, /duplicad/i);
  assert.match(lim, /no se miden duplicados por nombre/);
  assert.match(lim, /no se leen nombres/i);
  assert.match(lim, /metadatos/);
  assert.match(lim, /385/);
  assert.match(lim, /api|Overpass|OpenStreetMap/i);
  assert.match(lim, /apertura|horario/i);
  assert.match(lim, /obra|arte|imagen/i);
  assert.match(lim, /Por regionalizar/);
  assert.match(lim, /addr:state/);
  assert.match(lim, /coordenadas|nombres/i);
});

test('extractor OSM: lee un ejemplo sintético sin red, sin PBF y sin leer valores de etiquetas', (t) => {
  const py = python();
  if (!tieneOsmium(py)) return t.skip('pyosmium no disponible en este Python');
  assert.ok(existsSync(RUTA_EJEMPLO), 'falta scripts/museos/ejemplo.osm');
  const dir = mkdtempSync(join(tmpdir(), 'museos-osm-'));
  try {
    const salida = join(dir, 'osm.json');
    const r1 = ejecutarSinRed(py, ['--solo-osm', '--pbf', RUTA_EJEMPLO, '--salida', salida]);
    assert.equal(r1.status, 0, r1.stderr);
    assert.deepEqual(r1.intentos, [], 'el extractor no debe intentar conexiones');
    const texto = readFileSync(salida, 'utf8');
    const doc = JSON.parse(texto);
    assert.equal(doc.licencia, 'ODbL 1.0');
    assert.equal(doc.fuente, 'https://www.openstreetmap.org');
    assert.equal(doc.total_elementos, 4);
    assert.deepEqual(doc.por_tipo_elemento, { nodo: 2, via: 1, relacion: 1 });
    assert.equal(doc.por_etiqueta['tourism=museum'], 3);
    assert.equal(doc.por_etiqueta['amenity=museum'], 1);
    assert.equal(doc.faltantes.sin_nombre, 1);
    assert.equal(doc.faltantes.con_nombre, 3);
    assert.equal(doc.faltantes.sin_tipo_museo, 3);
    assert.equal(doc.faltantes.con_tipo_museo, 1);
    assert.equal(doc.faltantes.sin_direccion, 2);
    assert.equal(doc.faltantes.sin_sitio_web, 3);
    assert.equal(doc.faltantes.sin_etiqueta_horario, 2);
    assert.equal(doc.faltantes.con_etiqueta_horario, 2);
    assert.equal(doc.faltantes.sin_accesibilidad, 3);
    assert.equal(doc.faltantes.sin_identificador_externo, 3);
    assert.equal(doc.faltantes.sin_operador, 3);
    assert.equal(doc.faltantes.sin_tarifa, 2);
    assert.equal(doc.faltantes.sin_addr_state, 4);
    assert.equal(doc.faltantes.con_addr_state, 0);
    assert.equal(doc.duplicados, undefined, 'el ejemplo no se analiza por nombres');
    assert.equal(doc.privacidad.nombres_leidos, false);
    assert.equal(doc.privacidad.duplicados_por_nombre_medidos, false);
    for (const prohibido of ['Museo Ficticio', 'Ficticio', 'Alfa', 'Beta', 'Calle Falsa', 'Ciudad Prueba',
      'example.invalid', 'Fundacion', 'Mo-Fr', 'Tu-Su', 'Q1', 'Hotel', 'Prueba"', 'name"', 'lat"', 'lon"']) {
      assert.ok(!texto.includes(prohibido), `el ejemplo no debe publicar ${prohibido}`);
    }

    // Variante que solo cambia valores de etiquetas que no son de selección: la salida es identica.
    const original = readFileSync(RUTA_EJEMPLO, 'utf8');
    let cambiadas = 0;
    const xml = original.replace(/<tag k="([^"]+)" v="([^"]*)"\/>/g, (m, k) => (
      k === 'tourism' || k === 'amenity' ? m : `<tag k="${k}" v="CENTINela${cambiadas++}"/>`
    ));
    assert.ok(cambiadas >= 10, 'la variante debe cambiar varios valores');
    const variante = join(dir, 'variante.osm');
    writeFileSync(variante, xml);
    const salida2 = join(dir, 'osm2.json');
    const r2 = ejecutarSinRed(py, ['--solo-osm', '--pbf', variante, '--salida', salida2]);
    assert.equal(r2.status, 0, r2.stderr);
    assert.deepEqual(r2.intentos, []);
    const texto2 = readFileSync(salida2, 'utf8');
    assert.ok(!texto2.includes('CENTINela'), 'ningún valor de etiqueta puede llegar a la salida');
    const sinEntrada = (s) => {
      const d = JSON.parse(s);
      delete d.archivo;
      delete d.bytes;
      delete d.sha256;
      return d;
    };
    assert.deepEqual(sinEntrada(texto2), sinEntrada(texto), 'los valores de etiqueta no deben afectar la salida');

    const tercera = join(dir, 'osm3.json');
    const r3 = ejecutarSinRed(py, ['--solo-osm', '--pbf', RUTA_EJEMPLO, '--salida', tercera]);
    assert.equal(r3.status, 0, r3.stderr);
    assert.equal(readFileSync(tercera, 'utf8'), texto, 'la salida debe ser determinista');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('modo estándar sin red: regenera el informe desde los agregados existentes sin conexiones ni PBF', () => {
  const py = python();
  assert.ok(py, 'no hay Python disponible');
  const dir = mkdtempSync(join(tmpdir(), 'museos-informe-'));
  try {
    const salida = join(dir, 'informe.json');
    // Modo estándar, sin --sin-red, con urllib y socket prohibidos.
    const r = ejecutarSinRed(py, ['--usar-mincultura', RUTA_MC, '--usar-osm', RUTA_OSM, '--salida', salida]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.intentos, [], 'ninguna conexión');
    const regenerado = JSON.parse(readFileSync(salida, 'utf8'));
    assert.equal(regenerado.metodo.red.sin_red, true);
    assert.equal(regenerado.mincultura.total, 909);
    assert.equal(regenerado.osm.total_elementos, 394);
    const publicado = leerJson(RUTA_INFORME);
    delete regenerado.fecha_ejecucion;
    delete publicado.fecha_ejecucion;
    assert.deepEqual(regenerado, publicado, 'informe.json debe salir de los agregados existentes');

    // --sin-red sigue aceptándose por compatibilidad y da exactamente lo mismo.
    const salidaCompat = join(dir, 'informe-compat.json');
    const compat = ejecutarSinRed(py, ['--sin-red', '--usar-mincultura', RUTA_MC, '--usar-osm', RUTA_OSM, '--salida', salidaCompat]);
    assert.equal(compat.status, 0, compat.stderr);
    assert.deepEqual(compat.intentos, []);
    const textoCompat = JSON.parse(readFileSync(salidaCompat, 'utf8'));
    delete textoCompat.fecha_ejecucion;
    assert.deepEqual(textoCompat, regenerado, '--sin-red no cambia nada');

    const abreviado = ejecutarSinRed(py, ['--solo-m', '--salida', join(dir, 'abreviado.json')]);
    assert.deepEqual(abreviado.intentos, []);
    assert.equal(abreviado.status, 2);
    // Solo --solo-mincultura intenta la red, y solo con el agregado explícito.
    const enLinea = ejecutarSinRed(py, ['--solo-mincultura', '--salida', join(dir, 'mc.json')]);
    assert.notEqual(enLinea.status, 0);
    assert.ok(enLinea.stderr.includes('conexion prohibida'), enLinea.stderr);
    assert.equal(enLinea.intentos.length, 1, 'solo --solo-mincultura intenta una conexión: ' + JSON.stringify(enLinea.intentos));
    assert.match(enLinea.intentos[0], /^https:\/\/www\.datos\.gov\.co\/resource\/te39-v28f\.json\?\$select=departamento,municipio,tipo_lugar,/);
    assert.ok(!existsSync(join(dir, 'mc.json')), 'la consulta bloqueada no escribe salida');

    // Rechazos sin red: la consulta en línea combinada, un agregado ausente, otra
    // licencia, totales alterados y un agregado OSM hecho con análisis de nombres.
    const falla = (args, esperado) => {
      const x = ejecutarSinRed(py, args);
      assert.notEqual(x.status, 0, JSON.stringify(args));
      assert.ok(x.stderr.includes(esperado), `se esperaba "${esperado}" en: ${x.stderr}`);
      assert.deepEqual(x.intentos, []);
    };
    falla(['--solo-mincultura', '--sin-red', '--salida', join(dir, 'mc.json')], 'no se combina');
    falla(['--solo-mincultura', '--usar-mincultura', RUTA_MC, '--salida', join(dir, 'mc.json')], 'no se combina');
    falla(['--usar-mincultura', join(dir, 'noexiste.json'), '--usar-osm', RUTA_OSM, '--salida', join(dir, 'i.json')],
      'agregado de MinCultura existente');
    const otraLicencia = leerJson(RUTA_MC);
    otraLicencia.licencia_id = 'OTRA';
    const rutaLicencia = join(dir, 'otra-licencia.json');
    writeFileSync(rutaLicencia, JSON.stringify(otraLicencia));
    falla(['--usar-mincultura', rutaLicencia, '--usar-osm', RUTA_OSM, '--salida', join(dir, 'i.json')],
      'no es la esperada');
    const tocado = leerJson(RUTA_MC);
    tocado.por_departamento_municipio[0].museos += 1;
    const rutaTocado = join(dir, 'tocado.json');
    writeFileSync(rutaTocado, JSON.stringify(tocado));
    falla(['--usar-mincultura', rutaTocado, '--usar-osm', RUTA_OSM, '--salida', join(dir, 'i.json')],
      'no cuadra');
    const osmViejo = leerJson(RUTA_OSM);
    osmViejo.duplicados = { grupos_nombre_repetido: 21, elementos_con_nombre_repetido: 55 };
    const rutaOsmViejo = join(dir, 'osm-viejo.json');
    writeFileSync(rutaOsmViejo, JSON.stringify(osmViejo));
    falla(['--usar-mincultura', RUTA_MC, '--usar-osm', rutaOsmViejo, '--salida', join(dir, 'i.json')],
      'leia nombres');

    // Sin --usar-mincultura, el modo estándar revalida el agregado por defecto del repositorio.
    const defecto = ejecutarSinRed(py, ['--usar-osm', RUTA_OSM, '--salida', join(dir, 'defecto.json')]);
    assert.equal(defecto.status, 0, defecto.stderr);
    assert.deepEqual(defecto.intentos, []);
    const informeDefecto = JSON.parse(readFileSync(join(dir, 'defecto.json'), 'utf8'));
    assert.equal(informeDefecto.metodo.red.sin_red, true);
    assert.equal(informeDefecto.entradas.mincultura.origen, 'agregado existente mincultura-museos.json, sin red');

    // Con un PBF (ejemplo sintético) en vez de --usar-osm: sigue sin red y escribe el agregado OSM junto al informe.
    if (tieneOsmium(py)) {
      const dirPbf = join(dir, 'pbf');
      const pbf = ejecutarSinRed(py, ['--pbf', RUTA_EJEMPLO, '--usar-mincultura', RUTA_MC, '--salida', join(dirPbf, 'informe.json')]);
      assert.equal(pbf.status, 0, pbf.stderr);
      assert.deepEqual(pbf.intentos, []);
      const informePbf = leerJson(join(dirPbf, 'informe.json'));
      assert.equal(informePbf.metodo.red.sin_red, true);
      assert.equal(informePbf.mincultura.total, 909);
      assert.equal(informePbf.osm.total_elementos, 4);
      assert.equal(informePbf.entradas.pbf.origen, 'PBF local ejemplo.osm con pyosmium locations=False');
      assert.equal(leerJson(join(dirPbf, 'osm-museos.json')).total_elementos, 4);
      assert.match(readFileSync(join(dirPbf, 'osm-museos.json'), 'utf8'), /"licencia_comprobada_origen":"registro historico del 2027-01-01; esta ejecucion no abre conexiones"/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resumen en español: reproduce las cifras, fuentes y límites y se regenera igual', () => {
  const py = python();
  assert.ok(py, 'no hay Python disponible');
  assert.ok(existsSync(RUTA_RESUMEN), 'falta scripts/museos/resumen.py');
  assert.ok(existsSync(RUTA_MD), 'falta scripts/museos/INFORME.md');
  const texto = readFileSync(RUTA_MD, 'utf8');
  assert.ok(statSync(RUTA_MD).size < 5_000_000);
  assert.doesNotMatch(texto, /\u2014/, 'no se permite raya larga');
  assert.doesNotMatch(texto, /\.\./, 'no se permiten dos puntos seguidos');
  sinDatosSensibles(texto, RUTA_MD);
  sinRutasLocales(texto);

  const r = leerJson(RUTA_INFORME);
  assert.match(texto, /MinCultura frente a OpenStreetMap/);
  assert.match(texto, /CC BY-SA 4\.0/);
  assert.match(texto, /ODbL 1\.0/);
  assert.ok(texto.includes('909'));
  assert.ok(texto.includes('394'));
  assert.ok(texto.includes('515'));
  assert.ok(texto.includes('323'));
  assert.ok(texto.includes('385'));
  assert.match(texto, /Por regionalizar/);
  assert.match(texto, /sin nombre|Sin nombre/i);
  assert.match(texto, /no son comparables/i);
  assert.match(texto, /apertura/i);
  assert.match(texto, /obras|arte/i);
  assert.match(texto, /addr:state/);
  assert.match(texto, /Solo 1 de 394 elementos OSM tiene `addr:state`/);
  assert.match(texto, /\| Sin departamento \(`addr:state`\) \| 393 \| 1 \|/);
  // Privacidad y ficha histórica en lugar de metadatos y de nombres repetidos.
  assert.doesNotMatch(texto, /Nombres repetidos|grupos y \d+ elementos/);
  assert.match(texto, /no se leen nombres ni valores de etiquetas/);
  assert.match(texto, /no se miden duplicados por nombre/);
  assert.match(texto, /No se consulta el documento de metadatos/);
  assert.match(texto, /ficha historica del 2027-01-01/);
  assert.match(texto, /comprobada el 2027-01-01/);
  assert.ok(texto.includes(r.entradas.mincultura.sha256_filas));
  assert.ok(texto.includes(r.entradas.pbf.sha256));
  assert.match(texto, /Fecha de consulta de MinCultura: 2027-01-01/);

  const bloque = texto.slice(texto.indexOf('## Reproducir'));
  const codigo = bloque.slice(bloque.indexOf('```sh'), bloque.indexOf('```', bloque.indexOf('```sh') + 5));
  assert.match(codigo, /python3 scripts\/museos\/museos\.py --solo-osm --pbf co\.osm\.pbf --salida scripts\/museos\/osm-museos\.json/);
  // Modo estándar: sin --sin-red, porque ya es la forma sin red.
  assert.match(codigo, /python3 scripts\/museos\/museos\.py --usar-mincultura scripts\/museos\/mincultura-museos\.json --usar-osm scripts\/museos\/osm-museos\.json --salida scripts\/museos\/informe\.json/);
  assert.doesNotMatch(codigo, /--sin-red/, 'la reproducción usa el modo estándar, ya sin red');
  assert.match(codigo, /python3 scripts\/museos\/resumen\.py --salida scripts\/museos\/INFORME\.md/);
  assert.match(codigo, /node --test test\/museos\.test\.mjs/);
  assert.doesNotMatch(codigo, /--solo-mincultura|https?:\/\//, 'la reproducción es sin red');
  assert.match(bloque, /pip install osmium/);
  assert.match(bloque, /--solo-mincultura` es la unica consulta en linea/);
  assert.match(bloque, /modo estandar, que no abre conexiones/);
  assert.doesNotMatch(bloque, /~/);

  const dir = mkdtempSync(join(tmpdir(), 'museos-resumen-'));
  try {
    const salida = join(dir, 'INFORME.md');
    execFileSync(py, ['-B', RUTA_RESUMEN, '--salida', salida], { encoding: 'utf8', cwd: RAIZ });
    assert.equal(readFileSync(salida, 'utf8'), texto, 'INFORME.md no está regenerado desde los JSON');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function sha256Archivo(ruta) {
  const h = createHash('sha256');
  for await (const bloque of createReadStream(ruta)) h.update(bloque);
  return h.digest('hex');
}

test('reproducibilidad: SHA256 del PBF local si está presente, sin exigirlo', async (t) => {
  const r = leerJson(RUTA_INFORME);
  assert.match(r.entradas.pbf.sha256, SHA256);
  assert.equal(r.entradas.pbf.archivo, 'co.osm.pbf');
  assert.equal(r.entradas.pbf.bytes, 336672140);
  if (!existsSync(RUTA_PBF)) return t.skip('sin co.osm.pbf local: PBF no exigido por esta prueba');
  // Lectura en bloques para no cargar el PBF entero en memoria.
  assert.equal(await sha256Archivo(RUTA_PBF), r.entradas.pbf.sha256);
  assert.equal(statSync(RUTA_PBF).size, r.entradas.pbf.bytes);
});
