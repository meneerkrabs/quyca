// Pruebas del conteo agregado de supermercados y tiendas de conveniencia desde
// OpenStreetMap (ODbL 1.0). Todo es sintético: no se consulta la red ni se exige
// el PBF de Colombia. El lector XML usa solo la biblioteca estándar de Python.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(RAIZ, 'scripts/supermercados/informe.py');
const NUCLEO = join(RAIZ, 'scripts/supermercados/nucleo.py');
const EJEMPLO = join(RAIZ, 'scripts/supermercados/ejemplo.osm');
const INFORME = join(RAIZ, 'scripts/supermercados/informe.json');
const CARPETA = mkdtempSync(join(tmpdir(), 'quyca-supermercados-'));

after(() => {
  rmSync(CARPETA, { recursive: true, force: true });
});

function encontrarPython() {
  const candidatos = [process.env.SUPERMERCADOS_PYTHON, process.env.PYTHON, 'python3', 'python']
    .filter(Boolean);
  for (const ejecutable of candidatos) {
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

function claves(valor, ruta = '$', halladas = new Set()) {
  if (Array.isArray(valor)) {
    for (const v of valor) claves(v, `${ruta}[]`, halladas);
  } else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      halladas.add(k);
      claves(v, `${ruta}.${k}`, halladas);
    }
  }
  return halladas;
}

test('metadatos: fuente institucional, fecha del PBF, SHA256, ODbL y atribución', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const texto = readFileSync(join(CARPETA, 'ejemplo.json'), 'utf8');
  assert.equal(informe.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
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
  assert.equal(informe.entrada.generador, 'ejemplo-supermercados');
  assert.equal(informe.entrada.lectura, 'local, solo lectura');
  assert.ok(Array.isArray(informe.limitaciones) && informe.limitaciones.length >= 8);
  assert.ok(informe.limitaciones.some((l) => /no confirma que una tienda esté abierta/.test(l)));
  assert.ok(informe.limitaciones.some((l) => /ODbL 1\.0/.test(l)));
  // Nada de rutas absolutas del equipo en la salida.
  assert.doesNotMatch(texto, /\/(?:Users|home|tmp|private|var|opt|etc)\//);
});

test('conteo por formato literal de shop y catálogo explícito', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  assert.equal(informe.esquema, 1);
  assert.deepEqual(informe.conteos.por_formato, {
    supermarket: 35, convenience: 3, wholesale: 1, department_store: 1, general: 0,
  });
  assert.equal(informe.conteos.elementos, 40);
  assert.equal(informe.conteos.reconocidos, 37);
  assert.equal(informe.conteos.conflictos_nombre_marca, 1);
  assert.equal(informe.conteos.no_reconocidos, 2);
  assert.deepEqual(informe.conteos.por_grupo, { nacional: 23, regional: 11, historica: 3 });
  assert.equal(Object.keys(informe.cadenas).length, 26);
  assert.deepEqual(Object.keys(informe.cadenas_historicas).sort(), ['colsubsidio', 'justo_bueno']);
  assert.deepEqual(informe.metodo.seleccion.shop,
    ['supermarket', 'convenience', 'wholesale', 'department_store', 'general']);
  assert.deepEqual(informe.metodo.etiquetas_leidas,
    ['shop', 'name', 'brand', 'addr:street', 'addr:housenumber']);
  assert.equal(informe.metodo.catalogo.nacionales.length, 15);
  assert.equal(informe.metodo.catalogo.regionales.length, 11);
  assert.deepEqual(informe.metodo.catalogo.historicas, ['Justo & Bueno', 'Colsubsidio']);
  for (const nombre of ['Cañaveral', 'Mercamío', 'La Montaña', 'Zapatoca', 'Megatiendas',
    'La Vaquita', 'Euro', 'Mercacentro', 'Mercaldas', 'Más x Menos', 'La Quinta']) {
    assert.ok(informe.metodo.catalogo.regionales.includes(nombre), nombre);
  }
  for (const cadena of ['d1', 'ara', 'exito', 'olimpica', 'isimo', 'carulla', 'jumbo', 'metro']) {
    assert.ok(cadena in informe.cadenas, cadena);
  }
  // Los totales por cadena y grupo cuadran con los reconocidos.
  const sumaActivas = Object.values(informe.cadenas).reduce((a, c) => a + c.total, 0);
  const sumaHistoricas = Object.values(informe.cadenas_historicas).reduce((a, c) => a + c.total, 0);
  assert.equal(sumaActivas + sumaHistoricas, informe.conteos.reconocidos);
  const sumaFormatos = Object.values(informe.conteos.por_formato).reduce((a, b) => a + b, 0);
  assert.equal(sumaFormatos, informe.conteos.elementos);
  // Todas las cadenas publican los cinco formatos, también con cero.
  for (const fila of [...Object.values(informe.cadenas), ...Object.values(informe.cadenas_historicas)]) {
    assert.deepEqual(Object.keys(fila.por_formato),
      ['supermarket', 'convenience', 'wholesale', 'department_store', 'general']);
    assert.equal(Object.values(fila.por_formato).reduce((a, b) => a + b, 0), fila.total);
    assert.equal(fila.con_coordenadas + fila.sin_coordenadas, fila.total);
  }
});

test('reconocimiento solo por marca o nombre explícito; operador no cuenta', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const d1 = informe.cadenas.d1;
  assert.equal(d1.total, 3);
  assert.deepEqual(d1.por_formato, {
    supermarket: 2, convenience: 1, wholesale: 0, department_store: 0, general: 0,
  });
  assert.equal(d1.con_calle, 1);
  assert.equal(d1.con_numero, 1);
  // Ara: ARA, Tienda Ara, marca sin nombre, nombre con operador ajeno; el conflicto queda fuera.
  const ara = informe.cadenas.ara;
  assert.equal(ara.total, 5);
  assert.equal(ara.por_formato.supermarket, 5);
  assert.equal(ara.con_calle, 1);
  assert.equal(ara.con_numero, 1);
  // Éxito: nodo con name y almacén con department_store; el conflicto no suma.
  const exito = informe.cadenas.exito;
  assert.equal(exito.total, 2);
  assert.equal(exito.por_formato.supermarket, 1);
  assert.equal(exito.por_formato.department_store, 1);
  assert.equal(informe.cadenas.olimpica.total, 2);
  for (const cadena of ['isimo', 'carulla', 'jumbo', 'metro']) {
    assert.equal(informe.cadenas[cadena].total, 1, cadena);
  }
  for (const cadena of ['canaveral', 'mercamio', 'la_montana', 'zapatoca', 'megatiendas',
    'la_vaquita', 'euro', 'mercacentro', 'mercaldas', 'mas_x_menos', 'la_quinta']) {
    assert.equal(informe.cadenas[cadena].total, 1, cadena);
    assert.equal(informe.cadenas[cadena].grupo, 'regional');
  }
  for (const cadena of ['super_inter', 'surtimayorista', 'alkosto', 'pricesmart', 'surtimax']) {
    assert.equal(informe.cadenas[cadena].total, 1, cadena);
  }
  assert.equal(informe.cadenas.makro.total, 1);
  assert.equal(informe.cadenas.makro.por_formato.wholesale, 1);
  // Las tiendas no reconocidas no se atribuyen a ninguna cadena y no se nombran.
  const texto = JSON.stringify(informe);
  assert.ok(!texto.includes('Tienda El Roble'));
  assert.ok(!texto.includes('Frutería'));
  assert.ok(!texto.includes('Local sin nombre'));
  assert.equal(informe.conteos.conflictos_nombre_marca, 1);
  assert.equal(informe.conteos.no_reconocidos, 2);
});

test('cadenas históricas separadas de las cadenas actuales', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  assert.ok(!('justo_bueno' in informe.cadenas));
  assert.ok(!('colsubsidio' in informe.cadenas));
  const justo = informe.cadenas_historicas.justo_bueno;
  assert.equal(justo.nombre, 'Justo & Bueno');
  assert.equal(justo.grupo, 'historica');
  assert.equal(justo.total, 2);
  assert.equal(justo.por_formato.supermarket, 2);
  const colsubsidio = informe.cadenas_historicas.colsubsidio;
  assert.equal(colsubsidio.nombre, 'Colsubsidio');
  assert.equal(colsubsidio.total, 1);
  assert.equal(colsubsidio.por_formato.convenience, 1);
  assert.match(informe.metodo.cadenas_historicas, /Issue 174|issue 174/);
  assert.match(informe.metodo.cadenas_historicas, /no se interpreta como apertura ni cierre/);
  assert.equal(informe.metodo.estado.includes('no se emite estado de apertura o cierre'), true);
});

test('geometría agregada: nodos, vías y relaciones sin coordenadas inventadas', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  assert.equal(informe.conteos.con_coordenadas, 38);
  assert.equal(informe.conteos.sin_coordenadas, 2);
  assert.equal(informe.conteos.porcentaje_con_coordenadas, 95);
  assert.equal(informe.cadenas.ara.con_coordenadas, 4);
  assert.equal(informe.cadenas.ara.sin_coordenadas, 1);
  assert.equal(informe.cadenas.olimpica.con_coordenadas, 1);
  assert.equal(informe.cadenas.olimpica.sin_coordenadas, 1);
  assert.equal(informe.cadenas.makro.con_coordenadas, 1);
  assert.equal(informe.cadenas.makro.sin_coordenadas, 0);
  assert.equal(informe.cadenas.d1.con_coordenadas, 3);
  // No se publican coordenadas individuales ni identificadores de OSM.
  const texto = JSON.stringify(informe);
  for (const prohibido of ['4.60971', '-74.08175', '4.61003', '6.0005']) {
    assert.ok(!texto.includes(prohibido), prohibido);
  }
  const todas = claves(informe);
  for (const prohibida of ['lat', 'lon', 'osm', 'id', 'refs', 'nodos', 'miembros', 'coordenadas']) {
    assert.ok(!todas.has(prohibida), prohibida);
  }
});

test('candidatos a duplicado: misma cadena y radio de 50 m, sin cruzar marcas', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const dup = informe.candidatos_duplicados;
  assert.equal(dup.radio_m, 50);
  assert.equal(dup.grupos, 3);
  assert.equal(dup.elementos, 6);
  assert.equal(dup.exceso, 3);
  assert.equal(dup.pares, 3);
  assert.deepEqual(Object.keys(dup.por_cadena).sort(), ['ara', 'd1', 'justo_bueno']);
  for (const cadena of ['ara', 'd1', 'justo_bueno']) {
    assert.deepEqual(dup.por_cadena[cadena], { grupos: 1, elementos: 2, exceso: 1, pares: 1 }, cadena);
  }
  assert.equal(informe.metodo.duplicados.radio_m, 50);
  assert.match(informe.metodo.duplicados.limitacion, /no confirma duplicados reales/);
});

test('sin datos personales, contactos, direcciones ni estado de apertura por tienda', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const texto = readFileSync(join(CARPETA, 'ejemplo.json'), 'utf8');
  for (const prohibido of ['Tienda El Roble', 'Calle Falsa', 'Carrera Falsa', 'Calle Privada',
    'no-leer', 'Frutería', 'Local sin nombre']) {
    assert.ok(!texto.includes(prohibido), `no debe aparecer ${prohibido}`);
  }
  const todas = claves(informe);
  for (const prohibida of ['name', 'brand', 'direction', 'direccion', 'telefono', 'correo',
    'website', 'opening_hours', 'operator', 'contact:email', 'estado_apertura', 'abierta',
    'cerrada', 'horario', 'sucursales']) {
    assert.ok(!todas.has(prohibida), prohibida);
  }
  // Solo agregados: no hay listas de elementos o fichas por tienda.
  assert.equal(Array.isArray(informe.elementos), false);
  assert.equal(Array.isArray(informe.tiendas), false);
  assert.equal(Array.isArray(informe.sucursales), false);
});

test('prueba reproducible sin PBF, método sin datos y determinismo', { skip: SIN_PYTHON }, () => {
  // --metodo no lee ningún archivo: se prueba con un PBF inexistente.
  const rMetodo = correr(SCRIPT, ['--metodo', '--pbf', join(CARPETA, 'no-existe.pbf')]);
  const metodo = JSON.parse(rMetodo.stdout);
  assert.equal(metodo.fuente.licencia, 'ODbL 1.0');
  assert.equal(metodo.metodo.duplicados.radio_m, 50);
  assert.equal(metodo.esquema, 1);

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
  assert.deepEqual(auto.normalizacion, { exito: 'exito', justo: 'justo y bueno', mas: 'mas x menos' });
  assert.deepEqual(auto.clasificacion.d1, ['d1', false]);
  assert.deepEqual(auto.clasificacion.marca, ['ara', false]);
  assert.deepEqual(auto.clasificacion.conflicto, [null, true]);
  assert.deepEqual(auto.clasificacion.desconocido, [null, false]);
  assert.deepEqual(auto.clasificacion.regional, ['zapatoca', false]);
  assert.deepEqual(auto.clasificacion.historica, ['justo_bueno', false]);
  assert.ok(auto.alias > 40);
  assert.equal(auto.agregado.conteos.elementos, 4);
  assert.equal(auto.agregado.conteos.reconocidos, 3);
  assert.equal(auto.agregado.conteos.conflictos_nombre_marca, 1);
  assert.equal(auto.agregado.candidatos_duplicados.grupos, 1);
});

test('catálogo del ejemplo: alcance explícito y clave mercaldas', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const alcance = informe.metodo.catalogo_alcance;
  assert.ok(alcance);
  assert.deepEqual(alcance.categoria_adicional, ['Surtimax']);
  assert.match(alcance.categoria_adicional_nota, /issue 87/);
  assert.match(alcance.categoria_adicional_nota, /no en el issue 174/);
  assert.deepEqual(alcance.subformatos_explicitos,
    ['Ara Express', 'Carulla Express', 'Éxito Express', 'Éxito Vecino']);
  assert.match(alcance.nota, /no son variantes de escritura/);
  assert.match(alcance.nota, /ninguna entrada confirma que existan sucursales/);
  assert.ok('mercaldas' in informe.cadenas);
  assert.ok(!('mercadas' in informe.cadenas));
  assert.equal(informe.cadenas.mercaldas.total, 1);
  assert.match(informe.metodo.cadenas_historicas, /no confirma sucursales/);
  assert.match(informe.metodo.privacidad, /se consultan localmente shop, name y brand/);
});

test('informe registrado: cifras, catálogo y privacidad se validan sin Python', () => {
  const texto = readFileSync(INFORME, 'utf8');
  const informe = JSON.parse(texto);

  assert.equal(informe.esquema, 1);
  assert.equal(informe.fuente.licencia, 'ODbL 1.0');
  assert.equal(informe.fuente.autor_institucional, 'OpenStreetMap contributors');
  assert.equal(informe.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.match(informe.fuente.atribucion, /OpenStreetMap contributors/);
  assert.match(informe.fuente.atribucion, /ODbL 1\.0/);
  assert.equal(informe.entrada.archivo, 'co.osm.pbf');
  assert.equal(informe.entrada.bytes, 336672140);
  assert.equal(informe.entrada.sha256,
    '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f');
  assert.equal(informe.entrada.fecha_pbf, '2026-12-30T21:21:26Z');
  assert.equal(informe.entrada.generador, 'osmium/1.16.0');
  assert.equal(informe.entrada.lectura, 'local, solo lectura');

  const c = informe.conteos;
  assert.equal(c.elementos, 13828);
  assert.deepEqual(c.por_formato, {
    supermarket: 5658, convenience: 7001, wholesale: 141, department_store: 453, general: 575,
  });
  assert.equal(Object.values(c.por_formato).reduce((a, b) => a + b, 0), c.elementos);
  assert.equal(c.reconocidos, 2370);
  assert.deepEqual(c.por_grupo, { nacional: 2163, regional: 88, historica: 119 });
  assert.equal(c.por_grupo.nacional + c.por_grupo.regional + c.por_grupo.historica, c.reconocidos);
  assert.equal(c.conflictos_nombre_marca, 1);
  assert.equal(c.no_reconocidos, 11457);
  assert.equal(c.reconocidos + c.conflictos_nombre_marca + c.no_reconocidos, c.elementos);
  assert.equal(c.con_coordenadas, 13791);
  assert.equal(c.sin_coordenadas, 37);
  assert.equal(c.con_coordenadas + c.sin_coordenadas, c.elementos);
  assert.equal(c.porcentaje_con_coordenadas, 99.7);

  assert.equal(Object.keys(informe.cadenas).length, 26);
  assert.deepEqual(Object.keys(informe.cadenas_historicas).sort(), ['colsubsidio', 'justo_bueno']);
  const sumaActivas = Object.values(informe.cadenas).reduce((a, x) => a + x.total, 0);
  const sumaHistoricas = Object.values(informe.cadenas_historicas).reduce((a, x) => a + x.total, 0);
  assert.equal(sumaActivas + sumaHistoricas, c.reconocidos);
  for (const fila of [...Object.values(informe.cadenas), ...Object.values(informe.cadenas_historicas)]) {
    assert.deepEqual(Object.keys(fila.por_formato),
      ['supermarket', 'convenience', 'wholesale', 'department_store', 'general']);
    assert.equal(Object.values(fila.por_formato).reduce((a, b) => a + b, 0), fila.total);
    assert.equal(fila.con_coordenadas + fila.sin_coordenadas, fila.total);
  }

  // La clave corregida es mercaldas; mercadas no debe quedar en el informe.
  assert.ok('mercaldas' in informe.cadenas);
  assert.ok(!('mercadas' in informe.cadenas));
  assert.equal(informe.cadenas.mercaldas.nombre, 'Mercaldas');
  assert.equal(informe.cadenas.mercaldas.grupo, 'regional');
  assert.equal(informe.cadenas.mercaldas.total, 17);
  assert.ok(informe.metodo.catalogo.regionales.includes('Mercaldas'));
  assert.ok(!informe.metodo.catalogo.regionales.includes('Mercadas'));
  assert.ok(!('mercadas' in informe.candidatos_duplicados.por_cadena));
  assert.ok(!texto.includes('mercadas'));

  // Duplicados: totales coherentes con el desglose por cadena.
  const dup = informe.candidatos_duplicados;
  assert.equal(dup.radio_m, 50);
  assert.equal(dup.grupos, 60);
  assert.equal(dup.elementos, 121);
  assert.equal(dup.exceso, 61);
  assert.equal(dup.pares, 62);
  assert.equal(dup.exceso, dup.elementos - dup.grupos);
  const porCadena = Object.values(dup.por_cadena);
  assert.equal(porCadena.reduce((a, x) => a + x.grupos, 0), dup.grupos);
  assert.equal(porCadena.reduce((a, x) => a + x.elementos, 0), dup.elementos);
  assert.equal(porCadena.reduce((a, x) => a + x.exceso, 0), dup.exceso);
  assert.equal(porCadena.reduce((a, x) => a + x.pares, 0), dup.pares);

  // Catálogo: Surtimax es categoría adicional y Express/Vecino subformatos explícitos.
  const alcance = informe.metodo.catalogo_alcance;
  assert.ok(alcance);
  assert.deepEqual(alcance.categoria_adicional, ['Surtimax']);
  assert.match(alcance.categoria_adicional_nota, /issue 87/);
  assert.match(alcance.categoria_adicional_nota, /no en el issue 174/);
  assert.deepEqual(alcance.subformatos_explicitos,
    ['Ara Express', 'Carulla Express', 'Éxito Express', 'Éxito Vecino']);
  assert.match(alcance.nota, /no son variantes de escritura/);
  assert.match(alcance.nota, /ninguna entrada confirma que existan sucursales/);
  assert.match(informe.metodo.cadenas_historicas, /issue 174/);
  assert.match(informe.metodo.cadenas_historicas, /no se interpreta como apertura ni cierre/);
  assert.match(informe.metodo.cadenas_historicas, /no confirma sucursales/);
  assert.match(informe.metodo.privacidad, /se consultan localmente shop, name y brand/);
  assert.match(informe.metodo.privacidad, /No se publican nombres de tiendas independientes/);
  assert.ok(informe.limitaciones.some((l) => /Surtimax como categoría adicional/.test(l)));
  assert.ok(informe.limitaciones.some((l) => /No se publican nombres de tiendas independientes/.test(l)));
  assert.ok(informe.limitaciones.some((l) => /no confirma sucursales/.test(l)));

  // Solo agregados, sin datos personales, direcciones ni coordenadas individuales.
  for (const prohibido of ['Tienda El Roble', 'Calle Falsa', 'Carrera Falsa', 'Calle Privada',
    '4.60971', '-74.08175']) {
    assert.ok(!texto.includes(prohibido), prohibido);
  }
  assert.ok(!/\/(?:Users|home|tmp|private|var|opt|etc)\//.test(texto));
  const todas = claves(informe);
  for (const prohibida of ['lat', 'lon', 'osm', 'id', 'refs', 'nodos', 'miembros', 'coordenadas',
    'name', 'brand', 'direction', 'direccion', 'telefono', 'correo', 'website', 'opening_hours',
    'operator', 'contact:email', 'estado_apertura', 'abierta', 'cerrada', 'horario', 'sucursales']) {
    assert.ok(!todas.has(prohibida), prohibida);
  }
  assert.equal(Array.isArray(informe.elementos), false);
  assert.equal(Array.isArray(informe.tiendas), false);
  assert.equal(Array.isArray(informe.sucursales), false);
  assert.ok(statSync(INFORME).size < 5_000_000);
});
