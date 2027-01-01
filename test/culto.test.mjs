// Pruebas del conteo nacional de lugares de culto desde un OSM PBF local.
// Todo es sintético: no se necesita el PBF de Colombia ni se consulta la red.
// Las pruebas que comparan con el informe publicado (informe.json y LEEME.md) solo usan
// Node: no necesitan pyosmium. Las que ejecutan contar.py se saltan con aviso si ningún
// Python disponible tiene pyosmium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CULTO = join(RAIZ, 'scripts', 'culto');
const EJEMPLO = join(CULTO, 'ejemplo.osm');
const INFORME = join(CULTO, 'informe.json');
const LEEME = join(CULTO, 'LEEME.md');
const FECHA = '2027-01-01';
const CLAVES_PROHIBIDAS = new Set(['lat', 'lon', 'latitud', 'longitud', 'coordenadas', 'osm', 'id', 'nombre', 'name']);
const RE_ID_OSM = /^[nwr]\d+$/;
// Una categoría fija es una sola palabra en minúsculas (con guiones bajos); el texto libre
// nunca puede pasar por categoría.
const RE_CATEGORIA = /^[\p{Ll}][\p{Ll}\p{Nd}_]*$/u;
const OTROS = 'otros';
const CAMPOS = ['religion', 'denominacion', 'edificio'];

function pythonConOsmium() {
  const candidatos = [
    process.env.CULTO_PYTHON,
    process.env.QUYCA_PYTHON,
    join(homedir(), 'projects', 'quyca-tools', 'venv', 'bin', 'python'),
    'python3',
  ].filter(Boolean);
  for (const ejecutable of candidatos) {
    const prueba = spawnSync(ejecutable, ['-B', '-c', 'import osmium'], { encoding: 'utf8' });
    if (prueba.status === 0) return ejecutable;
  }
  return null;
}

let cache = null;

function pythonDisponible(t) {
  if (!cache) cache = { python: pythonConOsmium() };
  if (!cache.python) {
    t.skip('pyosmium no disponible en este Python');
    return null;
  }
  return cache.python;
}
function ejecutar(extra = [], fecha = FECHA) {
  const python = cache?.python;
  if (!python) return null;
  const carpeta = mkdtempSync(join(tmpdir(), 'culto-'));
  try {
    const salida = join(carpeta, 'informe.json');
    const proceso = spawnSync(
      python,
      ['-B', 'scripts/culto/contar.py', 'scripts/culto/ejemplo.osm', '--salida', salida, '--fecha', fecha, ...extra],
      { cwd: RAIZ, encoding: 'utf8' },
    );
    const texto = existsSync(salida) ? readFileSync(salida, 'utf8') : '';
    return { proceso, texto, doc: texto ? JSON.parse(texto) : null };
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
}

function revisarPrivacidad(valor, ruta = '$', hallados = []) {
  if (Array.isArray(valor)) {
    valor.forEach((v, i) => revisarPrivacidad(v, `${ruta}[${i}]`, hallados));
  } else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      if (CLAVES_PROHIBIDAS.has(k)) hallados.push(`${ruta}.${k}`);
      revisarPrivacidad(v, `${ruta}.${k}`, hallados);
    }
  } else if (typeof valor === 'string' && RE_ID_OSM.test(valor)) {
    hallados.push(`${ruta}=${valor}`);
  }
  return hallados;
}

// Toda clave publicada de religion, denomination o edificio debe ser una categoría fija del
// informe o `otros`; las compuestas religion/denominacion se revisan por partes.
function revisarCategorias(doc) {
  const problemas = [];
  const fijas = Object.fromEntries(CAMPOS.map((c) => [c, new Set(doc.categorias.fijas[c])]));
  for (const campo of CAMPOS) {
    for (const nombre of fijas[campo]) {
      if (!RE_CATEGORIA.test(nombre)) problemas.push(`categoria fija invalida en ${campo}`);
    }
    const tabla = { religion: doc.porReligion, denominacion: doc.porDenominacion, edificio: doc.porEdificio }[campo];
    for (const [clave, n] of Object.entries(tabla)) {
      if (clave !== OTROS && !fijas[campo].has(clave)) problemas.push(`${campo}.${clave} no es categoria fija`);
      if (!Number.isInteger(n) || n <= 0) problemas.push(`${campo}.${clave} con conteo invalido`);
    }
    if ((tabla[OTROS] ?? 0) !== doc.categorias.otros[campo].objetos) problemas.push(`otros de ${campo} no cuadra`);
    if (doc.categorias.otros[campo].valoresDistintos > doc.categorias.otros[campo].objetos) {
      problemas.push(`mas valores distintos que objetos en otros.${campo}`);
    }
  }
  for (const [clave, n] of Object.entries(doc.porReligionYDenominacion)) {
    const [r, d] = clave.split('/');
    const rOk = r === '(sin religion)' || r === OTROS || fijas.religion.has(r);
    const dOk = d === '(sin denominacion)' || d === OTROS || fijas.denominacion.has(d);
    if (!(rOk && dOk) || !(n > 0)) problemas.push(`porReligionYDenominacion.${clave} invalida`);
  }
  for (const [clave, n] of Object.entries(doc.posiblesDuplicados.objetosEnGruposPorReligion)) {
    if (!(clave === '(sin religion)' || clave === OTROS || fijas.religion.has(clave)) || !(n > 0)) {
      problemas.push(`objetosEnGruposPorReligion.${clave} invalida`);
    }
  }
  return problemas;
}

// Filas de la tabla "Resultado del PBF local" del LEEME y su valor en el informe.
const MEDIDAS = {
  'Objetos de culto': (d) => d.totales.objetos,
  'Nodos / vías / relaciones': (d) => `${d.totales.porTipoObjeto.nodo} / ${d.totales.porTipoObjeto.via} / ${d.totales.porTipoObjeto.relacion}`,
  'Solo `amenity=place_of_worship`': (d) => d.totales.porInclusion.solo_amenity,
  'Solo `building` explícito de culto': (d) => d.totales.porInclusion.solo_edificio,
  'Ambos': (d) => d.totales.porInclusion.ambos,
  'Con `amenity=place_of_worship`': (d) => d.totales.conAmenityPlaceOfWorship,
  'Sin geometría': (d) => d.sinGeometria,
  'Relaciones con huecos (rol `inner`)': (d) => d.geometria.relacionesConHuecos,
  'Relaciones con vía abierta sin coser': (d) => d.geometria.relacionesConViaAbierta,
  'Relaciones con subrelación no resuelta': (d) => d.geometria.relacionesConMiembroRelacion,
  'Sin `religion`': (d) => d.faltantes.sinReligion,
  'Sin `denomination`': (d) => d.faltantes.sinDenominacion,
  'Sin `building`': (d) => d.faltantes.sinEdificio,
  'Sin `name`': (d) => d.faltantes.sinNombre,
  'Sin religion ni denominación': (d) => d.faltantes.sinReligionYDenominacion,
  'Sin religion ni edificio': (d) => d.faltantes.sinReligionNiEdificio,
  'Sin religion, denominación ni edificio': (d) => d.faltantes.sinDatos,
  '`amenity=place_of_worship` sin edificio': (d) => d.faltantes.amenitySinEdificio,
  '`amenity=place_of_worship` con edificio no específico': (d) => d.faltantes.amenityConEdificioNoEspecifico,
  'Objetos en `otros` (religión / denominación / edificio)': (d) => CAMPOS.map((c) => d.categorias.otros[c].objetos).join(' / '),
};

// Pruebas que comparan el informe publicado: solo Node, sin pyosmium.

test('Culto: el informe publicado tiene metadatos, hash y cifras del PBF que reproduce el LEEME', (t) => {
  if (!existsSync(INFORME) || !existsSync(LEEME)) return t.skip('informe.json o LEEME.md no estan publicados');
  const doc = JSON.parse(readFileSync(INFORME, 'utf8'));
  const leeme = readFileSync(LEEME, 'utf8');
  assert.equal(doc.bron, 'https://www.openstreetmap.org');
  assert.equal(doc.licentie, 'ODbL 1.0');
  assert.equal(doc.licencia, 'ODbL 1.0');
  assert.equal(doc.fuente, 'https://www.openstreetmap.org');
  assert.equal(doc.autor, '© OpenStreetMap contributors');
  assert.equal(doc.atribucion, '© OpenStreetMap contributors, ODbL 1.0');
  assert.match(doc.fecha, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(doc.fecha, doc.fechaEncabezado.slice(0, 10));
  assert.match(doc.hash_pbf, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(doc.bytes_pbf) && doc.bytes_pbf > 0);
  assert.ok(Array.isArray(doc.etiquetas) && doc.etiquetas.includes('religion'));
  assert.ok(Buffer.byteLength(readFileSync(INFORME, 'utf8')) < 5e6);
  // El LEEME publica el mismo hash y tamano del PBF local.
  const hashLeeme = /SHA-256\s+`([0-9a-f]{64})`/.exec(leeme)?.[1];
  const bytesLeeme = /tiene ([\d.]+) bytes/.exec(leeme)?.[1];
  assert.equal(hashLeeme, doc.hash_pbf);
  assert.equal(Number(bytesLeeme.replaceAll('.', '')), doc.bytes_pbf);
  // Con CULTO_PBF se comprueba el hash y el tamano del archivo real sin pyosmium.
  if (process.env.CULTO_PBF) {
    const pbf = readFileSync(process.env.CULTO_PBF);
    assert.equal(String(pbf.length), String(doc.bytes_pbf));
    assert.equal(createHash('sha256').update(pbf).digest('hex'), doc.hash_pbf);
  }
  // Cada fila de la tabla del LEEME coincide con el informe.
  const seccion = leeme.split('## Resultado del PBF local')[1].split('\n## ')[0];
  const filas = [...seccion.matchAll(/^\| ([^|]+?) \| ([^|]+?) \|$/gm)]
    .map(([, medida, valor]) => [medida, valor])
    .filter(([medida]) => medida in MEDIDAS);
  assert.deepEqual(filas.map(([medida]) => medida).sort(), Object.keys(MEDIDAS).sort());
  for (const [medida, valor] of filas) {
    assert.equal(valor, String(MEDIDAS[medida](doc)), `fila del LEEME: ${medida}`);
  }
});

test('Culto: el informe publicado es internamente consistente', (t) => {
  if (!existsSync(INFORME)) return t.skip('informe.json no esta publicado');
  const doc = JSON.parse(readFileSync(INFORME, 'utf8'));
  const totales = doc.totales;
  const suma = (tabla) => Object.values(tabla).reduce((a, b) => a + b, 0);
  assert.ok(totales.objetos > 0);
  assert.equal(suma(totales.porTipoObjeto), totales.objetos);
  assert.equal(suma(totales.porInclusion), totales.objetos);
  assert.equal(totales.conAmenityPlaceOfWorship, totales.porInclusion.solo_amenity + totales.porInclusion.ambos);
  assert.equal(totales.soloEdificioSinAmenity, totales.porInclusion.solo_edificio);
  assert.equal(suma(doc.porReligion) + doc.faltantes.sinReligion, totales.objetos);
  assert.equal(suma(doc.porDenominacion) + doc.faltantes.sinDenominacion, totales.objetos);
  assert.equal(suma(doc.porEdificio) + doc.faltantes.sinEdificio, totales.objetos);
  assert.equal(suma(doc.porReligionYDenominacion), totales.objetos);
  const f = doc.faltantes;
  assert.ok(f.sinReligionNiEdificio <= Math.min(f.sinReligion, f.sinEdificio));
  assert.ok(f.sinDatos <= Math.min(f.sinReligionYDenominacion, f.sinReligionNiEdificio));
  assert.ok(f.amenitySinEdificio <= totales.conAmenityPlaceOfWorship);
  assert.ok(f.amenityConEdificioNoEspecifico <= totales.conAmenityPlaceOfWorship - f.amenitySinEdificio);
  assert.ok(doc.sinGeometria <= totales.objetos);
  const g = doc.geometria;
  assert.equal(g.relaciones, totales.porTipoObjeto.relacion);
  assert.ok(g.relacionesConHuecos <= g.relaciones && g.anillosInteriores >= g.relacionesConHuecos);
  assert.ok(g.relacionesConViaAbierta <= g.relaciones && g.relacionesConMiembroRelacion <= g.relaciones);
  assert.ok(g.relacionesSinAnilloCerrado <= g.relaciones && g.viasAbiertas <= totales.porTipoObjeto.via);
  const d = doc.posiblesDuplicados;
  assert.equal(d.radioMetros, 50);
  assert.deepEqual(d.reglasExclusion, { religionDistinta: true, denominacionDistinta: true });
  assert.ok(d.pares >= d.grupos && d.objetosEnGrupos >= 2 * d.grupos && d.objetosEnGrupos <= 2 * d.pares);
  assert.ok(d.objetosEnGrupos <= totales.objetos - doc.sinGeometria);
  assert.equal(suma(d.paresPorTipo), d.pares);
  assert.equal(suma(d.objetosEnGruposPorReligion), d.objetosEnGrupos);
  const c = d.paresPorCriterio;
  assert.equal(c.cerca + c.dentro - c.ambos, d.pares);
  assert.ok(c.ambos <= Math.min(c.cerca, c.dentro) && c.cerca <= d.pares && c.dentro <= d.pares);
  let grupos = 0;
  let objetos = 0;
  for (const [tamano, n] of Object.entries(d.tamanosGrupos)) {
    assert.ok(Number(tamano) >= 2 && n > 0);
    grupos += n;
    objetos += Number(tamano) * n;
  }
  assert.equal(grupos, d.grupos);
  assert.equal(objetos, d.objetosEnGrupos);
  const e = d.paresExcluidos;
  assert.ok(e.total >= Math.max(e.religionDistinta, e.denominacionDistinta));
  assert.ok(e.total <= e.religionDistinta + e.denominacionDistinta);
});

test('Culto: el informe publicado solo usa categorías fijas y no contiene nombres, coordenadas ni identificadores', (t) => {
  if (!existsSync(INFORME)) return t.skip('informe.json no esta publicado');
  const texto = readFileSync(INFORME, 'utf8');
  const doc = JSON.parse(texto);
  assert.deepEqual(revisarPrivacidad(doc), []);
  assert.deepEqual(revisarCategorias(doc), []);
  // Ninguna clave de conteo lleva espacios, mayúsculas, arroba ni digitos sueltos: es texto libre.
  for (const [clave] of Object.entries(doc.porReligionYDenominacion)) {
    for (const parte of clave.split('/')) {
      assert.ok(RE_CATEGORIA.test(parte) || parte === '(sin religion)' || parte === '(sin denominacion)', parte);
    }
  }
  for (const prohibido of ['@', 'phone', 'email', 'website', 'operator', 'owner', 'contact:']) {
    assert.ok(!texto.includes(prohibido), `el informe no debe contener ${prohibido}`);
  }
  // Las listas de categorías fijas están ordenadas, sin duplicados, y no contienen `otros`.
  for (const campo of CAMPOS) {
    const fijas = doc.categorias.fijas[campo];
    assert.deepEqual(fijas, [...new Set(fijas)].sort());
    assert.ok(!fijas.includes(OTROS));
    assert.ok(fijas.length >= 5);
  }
});

test('Culto: el LEEME reproduce los posibles duplicados y los valores principales del informe', (t) => {
  if (!existsSync(INFORME) || !existsSync(LEEME)) return t.skip('informe.json o LEEME.md no estan publicados');
  const doc = JSON.parse(readFileSync(INFORME, 'utf8'));
  const leeme = readFileSync(LEEME, 'utf8');
  const d = doc.posiblesDuplicados;
  const linea = (prefijo) => {
    const l = leeme.split('\n').find((x) => x.startsWith(prefijo));
    assert.ok(l, `el LEEME debe tener una linea que empiece por: ${prefijo}`);
    return l;
  };
  const pares = /Posibles duplicados: (\d+) pares en (\d+) grupos, con (\d+) objetos/.exec(linea('Posibles duplicados:'));
  assert.deepEqual(pares.slice(1).map(Number), [d.pares, d.grupos, d.objetosEnGrupos]);
  const porTipo = Object.fromEntries(
    [...linea('Por tipo de par:').matchAll(/`([a-z]+-[a-z]+)` (\d+)/g)].map(([, tipo, n]) => [tipo, Number(n)]),
  );
  assert.deepEqual(porTipo, d.paresPorTipo);
  const criterio = /Por criterio: centroide (\d+), contención (\d+), ambos (\d+)\./.exec(linea('Por criterio:'));
  assert.deepEqual(criterio.slice(1).map(Number), [d.paresPorCriterio.cerca, d.paresPorCriterio.dentro, d.paresPorCriterio.ambos]);
  const excluidos = /(\d+) \(`religion` explícita distinta (\d+), `denomination` explícita distinta (\d+)\)/.exec(linea('Pares excluidos por las reglas:'));
  assert.deepEqual(excluidos.slice(1).map(Number), [d.paresExcluidos.total, d.paresExcluidos.religionDistinta, d.paresExcluidos.denominacionDistinta]);
  // Valores principales por campo: cada `categoria n` citado coincide con el informe, incluye
  // las tres mayores y nunca cita `otros`; el texto libre agrupado en `otros` solo se cuenta.
  const campos = [
    ['Religión explícita', doc.porReligion, 'religion'],
    ['Denominación explícita', doc.porDenominacion, 'denominacion'],
    ['Edificios explícitos', doc.porEdificio, 'edificio'],
  ];
  for (const [prefijo, tabla, campo] of campos) {
    const l = linea(prefijo);
    const citados = [...l.matchAll(/`([\p{Ll}][\p{Ll}\p{Nd}_]*)` (\d+)/gu)].map(([, cat, n]) => [cat, Number(n)]);
    assert.ok(citados.length > 0, prefijo);
    for (const [cat, n] of citados) {
      assert.equal(tabla[cat], n, `${prefijo}: ${cat}`);
      assert.notEqual(cat, OTROS);
    }
    const mayores = Object.entries(tabla).filter(([cat]) => cat !== OTROS).sort((a, b) => b[1] - a[1]).slice(0, 3);
    for (const [cat] of mayores) assert.ok(citados.some(([c]) => c === cat), `${prefijo}: falta ${cat}`);
    const otros = /`otros` quedan (\d+) objetos con (\d+) valores distintos/.exec(l);
    assert.deepEqual(otros.slice(1).map(Number), [doc.categorias.otros[campo].objetos, doc.categorias.otros[campo].valoresDistintos]);
  }
});

// Pruebas que ejecutan contar.py sobre el archivo sintético (necesitan pyosmium).

test('Culto: metadatos, licencia, fecha y hash del archivo local', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const r = ejecutar();
  assert.equal(r.proceso.status, 0, r.proceso.stderr);
  const { doc, texto } = r;
  assert.equal(doc.bron, 'https://www.openstreetmap.org');
  assert.equal(doc.licentie, 'ODbL 1.0');
  assert.equal(doc.licencia, 'ODbL 1.0');
  assert.equal(doc.fuente, 'https://www.openstreetmap.org');
  assert.equal(doc.autor, '© OpenStreetMap contributors');
  assert.equal(doc.atribucion, '© OpenStreetMap contributors, ODbL 1.0');
  assert.equal(doc.fecha, FECHA);
  assert.ok(doc.alcance && /agregados/i.test(doc.alcance));
  assert.match(doc.hash_pbf, /^[0-9a-f]{64}$/);
  const huella = createHash('sha256').update(readFileSync(EJEMPLO)).digest('hex');
  assert.equal(doc.hash_pbf, huella);
  assert.equal(doc.bytes_pbf, readFileSync(EJEMPLO).length);
  assert.ok(Buffer.byteLength(texto) < 5e6);
});

test('Culto: totales, etiquetas explícitas, edificios e información faltante', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const r = ejecutar();
  assert.equal(r.proceso.status, 0, r.proceso.stderr);
  const { doc } = r;
  // 16 objetos originales + via 205 y nodo 130 (5 m) + via 206 y nodos 131, 132 (10 m)
  // + relacion 302 y nodos 133, 134, 135 (hueco) + nodos 116, 136 y 137.
  assert.equal(doc.totales.objetos, 28);
  assert.deepEqual(doc.totales.porTipoObjeto, { nodo: 22, via: 4, relacion: 2 });
  assert.deepEqual(doc.totales.porInclusion, { solo_amenity: 21, solo_edificio: 3, ambos: 4 });
  assert.equal(doc.totales.conAmenityPlaceOfWorship, 25);
  assert.equal(doc.totales.soloEdificioSinAmenity, 3);
  assert.deepEqual(doc.porReligion, { buddhist: 1, católica: 1, christian: 11, jewish: 1, muslim: 2, otros: 1 });
  assert.deepEqual(doc.porDenominacion, { catholic: 4, católica: 1, evangelical: 1, otros: 1, protestant: 2 });
  assert.deepEqual(doc.porEdificio, { church: 4, otros: 1, synagogue: 2, temple: 1, yes: 1 });
  assert.equal(doc.faltantes.sinReligion, 11);
  assert.equal(doc.faltantes.sinDenominacion, 19);
  assert.equal(doc.faltantes.sinEdificio, 19);
  assert.equal(doc.faltantes.sinNombre, 20);
  assert.equal(doc.faltantes.sinReligionYDenominacion, 11);
  assert.equal(doc.faltantes.sinReligionNiEdificio, 9);
  assert.equal(doc.faltantes.sinDatos, 9);
  assert.equal(doc.faltantes.amenitySinEdificio, 19);
  assert.equal(doc.faltantes.amenityConEdificioNoEspecifico, 2);
  assert.deepEqual(doc.porReligionYDenominacion, {
    '(sin religion)/(sin denominacion)': 11,
    'buddhist/(sin denominacion)': 1,
    'católica/católica': 1,
    'christian/(sin denominacion)': 4,
    'christian/catholic': 4,
    'christian/evangelical': 1,
    'christian/protestant': 2,
    'jewish/(sin denominacion)': 1,
    'muslim/(sin denominacion)': 2,
    'otros/otros': 1,
  });
  // Las etiquetas usadas están documentadas y no incluyen campos personales.
  assert.ok(doc.etiquetas.includes('amenity'));
  assert.ok(doc.etiquetas.includes('religion'));
  assert.ok(doc.etiquetas.includes('denomination'));
  assert.ok(doc.etiquetas.includes('building'));
  for (const etiqueta of doc.etiquetas) {
    assert.doesNotMatch(etiqueta, /phone|email|website|operator|owner|contact/i);
  }
  // Geometria: una de las dos relaciones tiene un hueco; nada queda sin cerrar.
  assert.deepEqual(
    Object.fromEntries(Object.entries(doc.geometria).filter(([k]) => k !== 'nota')),
    {
      relaciones: 2,
      relacionesConHuecos: 1,
      anillosInteriores: 1,
      relacionesConViaAbierta: 0,
      relacionesConMiembroRelacion: 0,
      relacionesSinAnilloCerrado: 0,
      viasAbiertas: 0,
    },
  );
  assert.equal(doc.sinGeometria, 0);
});

test('Culto: categorías fijas para todos los valores; el texto libre va a otros sin publicarse', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const r = ejecutar();
  assert.equal(r.proceso.status, 0, r.proceso.stderr);
  const { doc, texto } = r;
  // El nodo 136 lleva texto libre en religion, denomination y building: un objeto en otros
  // por campo, con un valor distinto por campo, y la pareja otros/otros.
  assert.deepEqual(doc.categorias.otros, {
    religion: { objetos: 1, valoresDistintos: 1 },
    denominacion: { objetos: 1, valoresDistintos: 1 },
    edificio: { objetos: 1, valoresDistintos: 1 },
  });
  assert.equal(doc.porReligion.otros, 1);
  assert.equal(doc.porDenominacion.otros, 1);
  assert.equal(doc.porEdificio.otros, 1);
  assert.equal(doc.porReligionYDenominacion['otros/otros'], 1);
  for (const prohibido of ['Parroquia Ficticia del Barrio', 'Ministerio Ficticio', 'Iglesia Ficticia del Norte', 'ficticia', 'barrio']) {
    assert.ok(!texto.includes(prohibido), `la salida no debe contener ${prohibido}`);
  }
  // Las listas de categorías fijas son palabras sueltas en minúscula, ordenadas, y cubren
  // los valores del ejemplo (también la grafía con tilde del nodo 137).
  for (const campo of CAMPOS) {
    const fijas = doc.categorias.fijas[campo];
    assert.deepEqual(fijas, [...new Set(fijas)].sort());
    for (const nombre of fijas) assert.match(nombre, RE_CATEGORIA);
    assert.ok(!fijas.includes(OTROS));
  }
  for (const nombre of ['christian', 'muslim', 'jewish', 'buddhist', 'católica']) assert.ok(doc.categorias.fijas.religion.includes(nombre));
  for (const nombre of ['catholic', 'protestant', 'evangelical']) assert.ok(doc.categorias.fijas.denominacion.includes(nombre));
  for (const nombre of ['church', 'synagogue', 'temple', 'yes']) assert.ok(doc.categorias.fijas.edificio.includes(nombre));
  assert.deepEqual(revisarCategorias(doc), []);
});

test('Culto: la religión nunca se deduce de nombres ni de tipos de edificio', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const r = ejecutar();
  assert.equal(r.proceso.status, 0, r.proceso.stderr);
  const { doc, texto } = r;
  // El nodo llamado "Sinagoga Falsa" no tiene religion y debe quedar en faltantes.
  // Su nombre no puede aparecer en la salida ni convertirse en judaismo.
  assert.equal(doc.porReligion.jewish, 1);
  assert.equal(doc.faltantes.sinReligion, 11);
  assert.ok(!texto.includes('Sinagoga Falsa'));
  assert.ok(!texto.includes('Sinagoga Ficticia'));
  assert.ok(!texto.includes('Mezquita Ficticia'));
  // Un edificio building=synagogue sin religion tampoco crea religion.
  assert.ok(doc.porEdificio.synagogue >= 2);
  assert.ok(!('synagogue' in doc.porReligion));
  assert.ok(!('jewish' in doc.porEdificio));
});

test('Culto: posibles duplicados solo como agregados: centroide de 5 y 10 m, umbral de 50 m, huecos y reglas de exclusión', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const r = ejecutar();
  assert.equal(r.proceso.status, 0, r.proceso.stderr);
  const { doc, texto } = r;
  const d = doc.posiblesDuplicados;
  assert.equal(d.radioMetros, 50);
  // 4 pares originales + via 205 (5 m) con el nodo 130 a 40 m + via 206 (10 m) con el nodo
  // 131 a 45 m + relacion 302 con el nodo 133 en el centroide de la forma en L. El nodo 132
  // (a 55 m) y los nodos 134 y 135 (dentro del hueco) no forman pareja.
  assert.equal(d.pares, 7);
  assert.equal(d.grupos, 5);
  assert.equal(d.objetosEnGrupos, 11);
  assert.deepEqual(d.paresPorTipo, { 'nodo-nodo': 2, 'nodo-relacion': 1, 'nodo-via': 4 });
  assert.deepEqual(d.paresPorCriterio, { dentro: 3, cerca: 7, ambos: 3 });
  assert.deepEqual(d.tamanosGrupos, { 2: 4, 3: 1 });
  assert.deepEqual(d.objetosEnGruposPorReligion, { '(sin religion)': 6, christian: 5 });
  // Reglas de exclusion (no "conflictos"): el nodo 116 queda a 22 m del 110 (misma religion,
  // otra denominacion) y a 16 m del 112 (otra religion); el 110 y el 112 siguen a 15 m.
  assert.deepEqual(d.reglasExclusion, { religionDistinta: true, denominacionDistinta: true });
  assert.deepEqual(d.paresExcluidos, { total: 3, religionDistinta: 2, denominacionDistinta: 1 });
  // Los dos nodos de distinta religión a 15 m no forman pareja, y sus nombres no salen.
  assert.ok(!texto.includes('Parroquia Ficticia'));
  assert.ok(!texto.includes('Templo Ficticio'));
  assert.deepEqual(revisarPrivacidad(doc), []);
});

test('Culto: el centroide queda exacto en polígonos de 5 y 10 m y resta los huecos', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  cache = { python };
  // Sonda en Python: compara el centroide del modulo con una referencia exacta (Fraction)
  // en cuadrados de 5 m y 10 m repartidos por Colombia, y comprobaciones con un hueco.
  const carpeta = mkdtempSync(join(tmpdir(), 'culto-centroide-'));
  try {
    const sonda = join(carpeta, 'sonda.py');
    writeFileSync(sonda, SONDA_CENTROIDE);
    const proceso = spawnSync(python, ['-B', sonda, CULTO], { encoding: 'utf8' });
    assert.equal(proceso.status, 0, proceso.stderr);
    const s = JSON.parse(proceso.stdout);
    // Sin recentrar en el primer punto el error llegaba a decenas o cientos de metros.
    assert.ok(s.maxErrorM < 0.01, `error maximo del centroide: ${s.maxErrorM} m`);
    assert.ok(s.errorViejoMaxM > 10, 'la sonda debe reproducir el error del metodo sin recentrar');
    assert.ok(s.errorConHuecoM < 0.01, `error del centroide con hueco: ${s.errorConHuecoM} m`);
    assert.equal(s.puntoEnHuecoDentro, false);
    assert.equal(s.centroideEnFormaLDentro, true);
    assert.equal(s.puntoEnHuecoDentroSinRestar, true);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

const SONDA_CENTROIDE = `
import json, math, sys
from fractions import Fraction
sys.path.insert(0, sys.argv[1])
import contar
R = contar.RADIO_TIERRA_M
def desplaz(lat, lon, dn, de):
    return (lat + dn / (R * math.pi / 180.0), lon + de / (R * math.pi / 180.0 * math.cos(math.radians(lat))))
def cuadrado(lat, lon, lado):
    pts = [desplaz(lat, lon, dn * lado / 2.0, de * lado / 2.0) for dn, de in ((-1, -1), (-1, 1), (1, 1), (1, -1), (-1, -1))]
    return [(b, a) for a, b in pts]
def exacto(anillo):
    fr = [(Fraction(x), Fraction(y)) for x, y in anillo]
    a = cx = cy = Fraction(0)
    for (x1, y1), (x2, y2) in zip(fr, fr[1:]):
        cruz = x1 * y2 - x2 * y1
        a += cruz; cx += (x1 + x2) * cruz; cy += (y1 + y2) * cruz
    a /= 2
    return (float(cx / (6 * a)), float(cy / (6 * a)))
def sin_recentrar(anillo):
    a = cx = cy = 0.0
    for (x1, y1), (x2, y2) in zip(anillo, anillo[1:]):
        cruz = x1 * y2 - x2 * y1
        a += cruz; cx += (x1 + x2) * cruz; cy += (y1 + y2) * cruz
    a *= 0.5
    return (cx / (6.0 * a), cy / (6.0 * a))
max_err = 0.0; max_viejo = 0.0
for lat, lon in ((4.6, -74.07), (7.1, -73.1), (8.2, -76.0), (10.0, -77.2), (11.5, -77.4)):
    for lado in (5.0, 10.0):
        anillo = cuadrado(lat, lon, lado)
        ref = exacto(anillo)
        c = contar.centroide_anillo(anillo)
        max_err = max(max_err, contar.distancia_m(c[1], c[0], ref[1], ref[0]))
        v = sin_recentrar(anillo)
        max_viejo = max(max_viejo, contar.distancia_m(v[1], v[0], ref[1], ref[0]))
lat, lon = 9.5, -74.5
ext = cuadrado(lat, lon, 400.0)
esq = [desplaz(lat, lon, dn * 200, de * 200) for dn, de in ((-1, -1), (-1, 0), (0, 0), (0, -1), (-1, -1))]
hueco = [(b, a) for a, b in esq]
c = contar.centroide_geometria([ext], [hueco], [])
ref = desplaz(lat, lon, 100.0 / 3.0, 100.0 / 3.0)
err_hueco = contar.distancia_m(c[0], c[1], ref[0], ref[1])
obj = {'exteriores': [ext], 'interiores': [hueco], 'bbox': contar.bbox_anillos([ext, hueco])}
sin_h = {'exteriores': [ext, hueco], 'interiores': [], 'bbox': obj['bbox']}
ph = desplaz(lat, lon, -100.0, -100.0)
print(json.dumps({
    'maxErrorM': max_err, 'errorViejoMaxM': max_viejo, 'errorConHuecoM': err_hueco,
    'puntoEnHuecoDentro': contar.punto_en_poligonos(ph[1], ph[0], obj),
    'centroideEnFormaLDentro': contar.punto_en_poligonos(c[1], c[0], obj),
    'puntoEnHuecoDentroSinRestar': contar.punto_en_poligonos(ph[1], ph[0], sin_h),
}))
`;

test('Culto: sin nombres, coordenadas, identificadores ni datos personales en la salida', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const r = ejecutar();
  assert.equal(r.proceso.status, 0, r.proceso.stderr);
  const { texto } = r;
  for (const prohibido of [
    'Parroquia Ficticia', 'Sinagoga Falsa', 'Sinagoga Ficticia', 'Mezquita Ficticia',
    'Iglesia Café Ficticia', 'Casa de Oración Ficticia', 'Iglesia Antigua Ficticia',
    'Persona Ficticia', 'falso@example.invalid', '0000000000', 'https://example.invalid',
    '4.6000', '4.6001', '-74.0700', '-74.0701', '5.2000', '-75.0000',
    '8.1999', '8.2000', '-76.0000', '10.0000', '-77.2004', '9.5002', '-74.4996', '11.0000', '4.8002',
  ]) {
    assert.ok(!texto.includes(prohibido), `la salida no debe contener ${prohibido}`);
  }
  for (const prohibido of ['phone', 'email', 'website', 'operator', 'owner', 'contact:', 'n101', 'w201', 'r301', 'n130', 'w205', 'r302']) {
    assert.ok(!texto.includes(prohibido), `la salida no debe contener ${prohibido}`);
  }
  assert.deepEqual(revisarPrivacidad(JSON.parse(texto)), []);
});

test('Culto: el resultado es determinista con la misma fecha y no depende de la hora local', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const primero = ejecutar([], '2027-01-01');
  const segundo = ejecutar([], '2027-01-01');
  assert.equal(primero.proceso.status, 0, primero.proceso.stderr);
  assert.equal(segundo.proceso.status, 0, segundo.proceso.stderr);
  assert.equal(primero.texto, segundo.texto);
  const otraFecha = ejecutar([], '2026-12-31');
  assert.equal(otraFecha.proceso.status, 0, otraFecha.proceso.stderr);
  assert.equal(otraFecha.doc.fecha, '2026-12-31');
  assert.equal(otraFecha.doc.hash_pbf, primero.doc.hash_pbf);
  assert.equal(otraFecha.texto.replace('2026-12-31', FECHA), primero.texto);
});

test('Culto: error claro si el archivo no existe', (t) => {
  const python = pythonDisponible(t);
  if (!python) return;
  const proceso = spawnSync(
    python,
    ['-B', 'scripts/culto/contar.py', 'scripts/culto/no-existe.osm.pbf', '--salida', join(tmpdir(), 'culto-no.json'), '--fecha', FECHA],
    { cwd: RAIZ, encoding: 'utf8' },
  );
  assert.notEqual(proceso.status, 0);
  assert.match(proceso.stderr, /no existe|no se puede leer/i);
});
