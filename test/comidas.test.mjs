// Pruebas del conteo agregado de restaurantes, cafés, comida rápida y
// panaderías desde OpenStreetMap (ODbL 1.0). Todo es sintético: no se consulta
// la red ni se exige el PBF de Colombia. El lector XML usa solo la biblioteca
// estándar de Python.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(RAIZ, 'scripts/comidas/informe.py');
const NUCLEO = join(RAIZ, 'scripts/comidas/nucleo.py');
const EJEMPLO = join(RAIZ, 'scripts/comidas/ejemplo.osm');
const CARPETA = mkdtempSync(join(tmpdir(), 'quyca-comidas-'));

after(() => {
  rmSync(CARPETA, { recursive: true, force: true });
});

function encontrarPython() {
  const candidatos = [process.env.COMIDAS_PYTHON, process.env.PYTHON, 'python3', 'python']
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
  const r = spawnSync(PYTHON, [script, ...args], {
    cwd: RAIZ,
    encoding: 'utf8',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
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

test('metadatos: fuente institucional, fecha del PBF, SHA256, ODbL y atribución', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const texto = readFileSync(join(CARPETA, 'ejemplo.json'), 'utf8');
  assert.equal(informe.esquema, 1);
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
  assert.equal(informe.entrada.generador, 'ejemplo-comidas');
  assert.equal(informe.entrada.lectura, 'local, solo lectura');
  assert.ok(Array.isArray(informe.limitaciones) && informe.limitaciones.length >= 9);
  assert.ok(informe.limitaciones.some((l) => /no confirma que un lugar esté abierto/.test(l)));
  assert.ok(informe.limitaciones.some((l) => /ODbL 1\.0/.test(l)));
  assert.ok(informe.limitaciones.some((l) => /sucursal|filial|marca/.test(l)));
  // Nada de rutas absolutas del equipo en la salida.
  assert.doesNotMatch(texto, /\/(?:Users|home|tmp|private|var|opt|etc)\//);
});

test('conteo de las cuatro categorías, combinaciones y solapamiento', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  assert.deepEqual(informe.metodo.seleccion.amenity, ['restaurant', 'cafe', 'fast_food']);
  assert.deepEqual(informe.metodo.seleccion.shop, ['bakery']);
  assert.deepEqual(informe.metodo.etiquetas_leidas, ['amenity', 'shop', 'cuisine']);
  assert.deepEqual(informe.metodo.categorias, {
    restaurant: 'amenity=restaurant',
    cafe: 'amenity=cafe',
    fast_food: 'amenity=fast_food',
    bakery: 'shop=bakery',
  });
  assert.deepEqual(informe.conteos.por_categoria,
    { restaurant: 6, cafe: 3, fast_food: 3, bakery: 5 });
  assert.equal(informe.conteos.elementos, 14);
  assert.equal(informe.conteos.suma_categorias, 17);
  assert.equal(informe.conteos.elementos_en_solapamiento, 3);
  assert.equal(informe.conteos.elementos_una_categoria, 11);
  assert.deepEqual(informe.solapamiento.pares, {
    'restaurant+cafe': 0,
    'restaurant+fast_food': 0,
    'restaurant+bakery': 1,
    'cafe+fast_food': 0,
    'cafe+bakery': 1,
    'fast_food+bakery': 1,
  });
  assert.deepEqual(informe.combinaciones, [
    { categorias: ['restaurant'], elementos: 5 },
    { categorias: ['cafe'], elementos: 2 },
    { categorias: ['fast_food'], elementos: 2 },
    { categorias: ['bakery'], elementos: 2 },
    { categorias: ['restaurant', 'bakery'], elementos: 1 },
    { categorias: ['cafe', 'bakery'], elementos: 1 },
    { categorias: ['fast_food', 'bakery'], elementos: 1 },
  ]);
  assert.equal(informe.combinaciones.reduce((a, c) => a + c.elementos, 0), informe.conteos.elementos);
  assert.equal(informe.combinaciones.filter((c) => c.categorias.length > 1)
    .reduce((a, c) => a + c.elementos, 0), informe.conteos.elementos_en_solapamiento);
  // Valores de otras etiquetas quedan fuera del conteo.
  for (const categoria of ['bar', 'supermarket', 'pastry']) {
    assert.ok(!(categoria in informe.conteos.por_categoria), categoria);
  }
});

test('cobertura de cuisine global, por categoría y valores frecuentes', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const c = informe.cuisine;
  assert.equal(c.elementos_con_cuisine, 11);
  assert.equal(c.elementos_sin_cuisine, 3);
  assert.equal(c.porcentaje_con_cuisine, 78.6);
  assert.deepEqual(c.por_categoria.restaurant,
    { total: 6, con_cuisine: 5, sin_cuisine: 1, porcentaje_con_cuisine: 83.3 });
  assert.deepEqual(c.por_categoria.cafe,
    { total: 3, con_cuisine: 2, sin_cuisine: 1, porcentaje_con_cuisine: 66.7 });
  assert.deepEqual(c.por_categoria.fast_food,
    { total: 3, con_cuisine: 2, sin_cuisine: 1, porcentaje_con_cuisine: 66.7 });
  assert.deepEqual(c.por_categoria.bakery,
    { total: 5, con_cuisine: 5, sin_cuisine: 0, porcentaje_con_cuisine: 100 });
  assert.equal(c.valores_distintos, 12);
  assert.equal(c.etiquetas_con_varios_valores, 6);
  assert.equal(c.valores_frecuentes.length, 12);
  assert.deepEqual(c.valores_frecuentes[0], { valor: 'bakery', elementos: 3 });
  assert.deepEqual(c.valores_frecuentes.slice(1, 5).map((v) => v.valor),
    ['bread', 'colombian', 'fast food', 'regional']);
  const porValor = Object.fromEntries(c.valores_frecuentes.map((v) => [v.valor, v.elementos]));
  assert.equal(porValor.pizza, 1);
  assert.equal(porValor.ajiaco, 1);
  assert.equal(porValor['coffee shop'], 1);
  assert.equal(porValor.colombian, 2);
  assert.equal(c.valores_frecuentes.reduce((a, v) => a + v.elementos, 0), 18);
  assert.match(informe.metodo.cuisine, /literal/);
  assert.match(informe.metodo.cuisine, /punto y coma/);
});

test('geometría solo como agregado: nodos, vías y relaciones sin coordenadas inventadas', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  assert.deepEqual(informe.conteos.por_tipo, { node: 11, way: 2, relation: 1 });
  assert.equal(informe.conteos.con_coordenadas, 12);
  assert.equal(informe.conteos.sin_coordenadas, 2);
  assert.equal(informe.conteos.porcentaje_con_coordenadas, 85.7);
  assert.match(informe.metodo.geometria, /media/);
  assert.match(informe.metodo.geometria, /relación/);
  const texto = JSON.stringify(informe);
  for (const prohibido of ['4.60971', '-74.08175', '4.61', '6.0005', '201', '998']) {
    assert.ok(!texto.includes(prohibido), prohibido);
  }
  const todas = claves(informe);
  for (const prohibida of ['lat', 'lon', 'id', 'refs', 'nodos', 'miembros', 'coordenadas', 'osm_id']) {
    assert.ok(!todas.has(prohibida), prohibida);
  }
});

test('sin nombres, dueños, contactos, direcciones ni estado de apertura o sucursal', { skip: SIN_PYTHON }, () => {
  const informe = informeEjemplo();
  const texto = readFileSync(join(CARPETA, 'ejemplo.json'), 'utf8');
  for (const prohibido of ['Restaurante Falso', 'Café Falso', 'Panadería Falsa', 'Comida Falsa',
    'Dueño Falso', 'Calle Falsa', 'Carrera Falsa', 'no-leer', 'Bar Falso', 'Super Falso',
    'Pastelería Falsa']) {
    assert.ok(!texto.includes(prohibido), `no debe aparecer ${prohibido}`);
  }
  const todas = claves(informe);
  for (const prohibida of ['name', 'brand', 'operator', 'direction', 'direccion', 'telefono',
    'phone', 'contact:email', 'correo', 'website', 'opening_hours', 'hour', 'horario',
    'abierto', 'cerrado', 'abierta', 'cerrada', 'estado_apertura', 'sucursal', 'sucursales',
    'filial', 'cadena', 'marca']) {
    assert.ok(!todas.has(prohibida), prohibida);
  }
  // Solo agregados: no hay listas de elementos ni fichas por lugar.
  for (const lista of ['elementos', 'lugares', 'restaurantes', 'sucursales', 'fichas']) {
    assert.equal(Array.isArray(informe[lista]), false, lista);
  }
  assert.match(informe.metodo.privacidad, /agregados/);
  assert.match(informe.metodo.estado, /no se emite estado de apertura o cierre/);
  assert.match(informe.metodo.agrupacion, /No se agrupan locales/);
  assert.match(informe.metodo.reproducibilidad, /SHA256/);
});

test('prueba reproducible sin PBF, método sin datos y determinismo', { skip: SIN_PYTHON }, () => {
  // --metodo no lee ningún archivo: se prueba con un PBF inexistente.
  const rMetodo = correr(SCRIPT, ['--metodo', '--pbf', join(CARPETA, 'no-existe.pbf')]);
  const metodo = JSON.parse(rMetodo.stdout);
  assert.equal(metodo.fuente.licencia, 'ODbL 1.0');
  assert.equal(metodo.esquema, 1);
  assert.deepEqual(metodo.metodo.categorias, {
    restaurant: 'amenity=restaurant',
    cafe: 'amenity=cafe',
    fast_food: 'amenity=fast_food',
    bakery: 'shop=bakery',
  });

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
  assert.deepEqual(auto.normalizacion, {
    colombiana: 'colombiana',
    cafe: 'coffee shop',
    espacios: 'fast food',
  });
  assert.deepEqual(auto.categorias.restaurante, ['restaurant']);
  assert.deepEqual(auto.categorias.cafe_bakery, ['cafe', 'bakery']);
  assert.deepEqual(auto.categorias.bar, []);
  assert.equal(auto.agregado.conteos.elementos, 3);
  assert.equal(auto.agregado.conteos.suma_categorias, 4);
  assert.equal(auto.agregado.conteos.elementos_en_solapamiento, 1);
  assert.equal(auto.agregado.cuisine.elementos_con_cuisine, 2);
  assert.equal(auto.agregado.cuisine.por_categoria.bakery.con_cuisine, 1);
});
