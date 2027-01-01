import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirParaderos = path.join(raiz, 'scripts/paraderos');
const rutaDatos = path.join(dirParaderos, 'datos/paraderos-osm.json');
const rutaScript = path.join(dirParaderos, 'osm_paraderos.py');
const rutaPruebasPy = path.join(dirParaderos, 'pruebas_unitarias.py');
const leer = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const doc = leer(rutaDatos);
const script = fs.readFileSync(rutaScript, 'utf8');
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function canonico(valor) {
  if (Array.isArray(valor)) return '[' + valor.map(canonico).join(',') + ']';
  if (valor && typeof valor === 'object') {
    return '{' + Object.keys(valor).sort().map(k => JSON.stringify(k) + ':' + canonico(valor[k])).join(',') + '}';
  }
  return JSON.stringify(valor);
}

test('solo OpenStreetMap ODbL, con fecha real, fuente Geofabrik, replicación de la cabecera y SHA del PBF', () => {
  assert.equal(doc.fuente, 'OpenStreetMap, extracto de Colombia distribuido por Geofabrik (co.osm.pbf)');
  assert.equal(doc.url, 'https://www.openstreetmap.org/copyright');
  assert.equal(doc.autor, 'OpenStreetMap contributors');
  assert.equal(doc.atribucion, '© OpenStreetMap contributors');
  assert.equal(doc.licencia, 'ODbL 1.0');
  assert.equal(doc.licencia_url, 'https://www.openstreetmap.org/copyright');
  assert.equal(doc.bron, undefined, 'la clave de fuente es española: fuente');
  // Tres fechas distintas y ordenadas: estado de OSM (cabecera) <= archivo (mtime) < extracción (reloj real)
  assert.match(doc.fecha_extraccion, FECHA);
  assert.match(doc.fecha_archivo, FECHA);
  assert.match(doc.fecha_replicacion, FECHA);
  assert.equal(doc.fecha_archivo, '2026-12-31T18:12:56Z');
  assert.equal(doc.fecha_replicacion, '2026-12-30T21:21:26Z');
  assert.equal(doc.replicacion_secuencia, 5020);
  assert.equal(doc.replicacion_url, 'https://download.geofabrik.de/south-america/colombia/updates');
  assert.ok(doc.fecha_replicacion <= doc.fecha_archivo, 'la replicación no puede ser posterior al archivo');
  assert.ok(doc.fecha_archivo < doc.fecha_extraccion, 'la extracción es posterior al archivo');
  assert.equal(doc.archivo_origen, 'co.osm.pbf');
  assert.equal(doc.archivo_origen_bytes, 336672140);
  assert.equal(doc.archivo_origen_sha256, '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f');
  assert.equal(doc.pyosmium_version, '4.4.0');
  assert.match(doc.contenido_sha256, /^[0-9a-f]{64}$/);
  assert.ok(fs.statSync(rutaDatos).size < 5_000_000);
  const texto = JSON.stringify(doc).toLowerCase();
  for (const prohibido of ['gtfs', 'cc by-sa', 'cc-by-sa', 'transmilenio', 'transcaribe', 'metro de medellin']) {
    assert.ok(!texto.includes(prohibido), 'no debe mezclar otras fuentes: ' + prohibido);
  }
  assert.match(doc.filtro, /bus, metro, tranvia, tren y cable/);
  // La fecha de extracción es siempre la del reloj: la CLI no permite fijarla a mano
  assert.doesNotMatch(script, /--fecha\b/);
  const leeme = fs.readFileSync(path.join(dirParaderos, 'LEEME.md'), 'utf8');
  assert.match(leeme, /ODbL 1\.0/);
  assert.match(leeme, /053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f/);
  assert.match(leeme, /972fbf613c6aa540e4e10a64b9b35daf7d9d0b87c272e6d7aa4ce19f0827c7a6/);
  assert.match(leeme, /openstreetmap\.org\/copyright/);
  assert.match(leeme, /Geofabrik/);
  assert.match(leeme, /2026-12-30T21:21:26Z/);
  assert.match(leeme, /2026-12-31T18:12:56Z/);
  assert.match(leeme, new RegExp(doc.fecha_extraccion));
  // Rutas portables: variables de entorno y la raíz del repositorio, nunca rutas de una máquina concreta
  assert.match(leeme, /\$HOME\//);
  assert.match(leeme, /--show-toplevel/);
  assert.ok(!leeme.includes('issue-185-mini2-paraderos'), 'sin la ruta de la worktree');
  assert.ok(!/(^|[\s"'`(=])\/(Users|home)\//.test(leeme), 'sin rutas absolutas');
  // Tildes en la prosa; los identificadores (claves, valores enumerados) van sin tilde
  assert.match(leeme, /extracción/);
  assert.match(leeme, /público/);
  assert.doesNotMatch(leeme, /\b(extraccion|clasificacion|metodo|publico|Atribucion|Agrupacion|Limitacion)\b/);
  assert.ok(!leeme.includes('\u2014'), 'sin raya larga');
  assert.doesNotMatch(leeme, /CC BY-SA|GTFS de|licencia distinta/i);
});

test('solo agregados: sin nombres, identificadores, contacto ni coordenadas', () => {
  const permitidasRaiz = new Set([
    'archivo_origen', 'archivo_origen_bytes', 'archivo_origen_sha256', 'atribucion', 'autor',
    'conflictos_senales', 'contenido_sha256', 'duracion_segundos', 'etiquetas',
    'fecha_archivo', 'fecha_extraccion', 'fecha_replicacion', 'fechas_declaradas', 'filtro', 'fuente', 'licencia',
    'licencia_url', 'por_estado', 'por_sistema', 'por_tipo', 'pyosmium_version', 'replicacion_secuencia',
    'replicacion_url', 'stop_areas', 'totales', 'url',
  ]);
  assert.deepEqual(Object.keys(doc).sort(), [...permitidasRaiz].sort());
  const prohibidas = /(^|_)(name|nombre|id|osm_id|ref|phone|telefono|contact|contacto|email|correo|website|web|lat|lon|coordenada|direccion|addr|operator|operador)($|_)/i;
  const cadenasPermitidas = new Set([
    doc.fuente, doc.url, doc.autor, doc.atribucion, doc.licencia, doc.licencia_url, doc.filtro,
    doc.fecha_extraccion, doc.fecha_archivo, doc.fecha_replicacion, doc.replicacion_url, doc.archivo_origen,
    doc.pyosmium_version, doc.archivo_origen_sha256, doc.contenido_sha256, doc.fechas_declaradas.nota,
  ]);
  const recorrer = (valor, ruta) => {
    if (Array.isArray(valor)) assert.fail('no se esperan listas de elementos individuales en ' + ruta);
    if (valor && typeof valor === 'object') {
      for (const [k, v] of Object.entries(valor)) {
        assert.ok(!prohibidas.test(k), 'clave no agregada: ' + ruta + '.' + k);
        recorrer(v, ruta + '.' + k);
      }
      return;
    }
    if (typeof valor === 'string') {
      assert.ok(cadenasPermitidas.has(valor), 'texto no esperado en ' + ruta + ': ' + valor);
      assert.ok(!/@/.test(valor) && !/^\+?\d[\d\s-]{6,}$/.test(valor), 'no debe haber contacto en ' + ruta);
    } else if (typeof valor === 'number') {
      assert.ok(Number.isInteger(valor) || ruta.endsWith('duracion_segundos'), 'solo números enteros en ' + ruta);
      assert.ok(Number.isFinite(valor), 'numero finito en ' + ruta);
    } else if (valor === null) {
      // La cabecera del PBF puede carecer de un campo (queda null), pero el agregado publicado la trae completa
      assert.fail('el agregado publicado debe traer la replicación de la cabecera: ' + ruta);
    } else {
      assert.fail('tipo no esperado en ' + ruta);
    }
  };
  recorrer(doc, 'doc');
  assert.ok(!script.includes("'name'"), 'el extractor no lee name');
  assert.ok(!script.includes("'phone'") && !script.includes("'contact'") && !script.includes("'email'"), 'el extractor no lee contacto');
  assert.ok(!script.includes("'lat'") && !script.includes("'lon'") && !script.includes("'addr"), 'el extractor no lee direcciones ni coordenadas');
  // La lista de etiquetas del PBF nunca se recorre: solo get dirigido por TAG_KEYS (ver leer_etiquetas)
  assert.doesNotMatch(script, /\bfor\s+\w+\s+in\s+\w+\.tags\b/, 'el extractor no recorre la lista de etiquetas');
  assert.match(script, /def leer_etiquetas\(etiquetas\)/);
  assert.match(script, /etiquetas\.get\(clave\)/);
  // `ref` solo aparece como referencia de miembro de stop_area (en memoria, nunca en la salida); no es una clave leída
  const tagKeys = script.slice(script.indexOf('TAG_KEYS = ('), script.indexOf(')\n', script.indexOf('TAG_KEYS = (')));
  for (const clave of ['name', 'phone', 'contact', 'email', 'website', 'ref', 'operator', 'addr', 'lat', 'lon', 'opening_hours']) {
    assert.ok(!tagKeys.includes("'" + clave + "'"), 'el extractor no lee la clave ' + clave);
  }
  assert.deepEqual(doc.conflictos_senales, {});
});

test('el hash de contenido se recalcula y excluye fecha, duración, ruta y fuente', () => {
  const campos = ['filtro', 'totales', 'por_sistema', 'por_tipo', 'por_estado', 'stop_areas', 'fechas_declaradas', 'etiquetas'];
  const contenido = {};
  for (const campo of campos) contenido[campo] = doc[campo];
  const esperado = crypto.createHash('sha256').update(canonico(contenido), 'utf8').digest('hex');
  assert.equal(doc.contenido_sha256, esperado);
  assert.equal(esperado, '972fbf613c6aa540e4e10a64b9b35daf7d9d0b87c272e6d7aa4ce19f0827c7a6');
  const otro = { ...doc, contenido_sha256: '0'.repeat(64), fecha_extraccion: '2030-01-01T00:00:00Z', duracion_segundos: 999.9, fuente: 'otra', fecha_replicacion: null };
  const contenidoOtro = {};
  for (const campo of campos) contenidoOtro[campo] = otro[campo];
  assert.equal(crypto.createHash('sha256').update(canonico(contenidoOtro), 'utf8').digest('hex'), esperado);
});

test('conteos reales por sistema, tipo y estado', () => {
  assert.deepEqual(doc.totales, { elementos: 12431, ignorados: 0 });
  assert.deepEqual(doc.por_tipo, { estacion: 1533, plataforma: 6097, parada: 4801, otro: 0 });
  assert.deepEqual(doc.por_estado, {
    en_servicio: 3, en_obra: 100, cerrado: 189, propuesto: 1, en_conflicto: 0, sin_confirmar: 12138,
  });
  assert.equal(doc.por_sistema.bus_estacion.total, 1034);
  assert.equal(doc.por_sistema.bus_paradero.total, 10449);
  assert.equal(doc.por_sistema.metro.total, 180);
  assert.equal(doc.por_sistema.tranvia.total, 51);
  assert.equal(doc.por_sistema.tren.total, 298);
  assert.equal(doc.por_sistema.cable.total, 75);
  assert.equal(doc.por_sistema.funicular.total, 2);
  assert.equal(doc.por_sistema.desconocido.total, 329);
  assert.equal(doc.por_sistema.mixto.total, 10);
  assert.equal(doc.por_sistema.monorail.total, 3);
  assert.equal(doc.por_sistema.metro.por_tipo.estacion, 43);
  assert.equal(doc.por_sistema.tren.por_estado.cerrado, 187);
  assert.equal(doc.por_sistema.metro.por_estado.en_obra, 48);
  assert.equal(doc.por_sistema.tranvia.por_estado.en_obra, 18);
  assert.equal(doc.por_sistema.bus_estacion.por_estado.en_obra, 32);
  assert.equal(doc.etiquetas['highway=bus_stop'], 7453);
  assert.equal(doc.etiquetas['aerialway=station'], 74);
  assert.equal(doc.etiquetas['railway=tram_stop'], 12);
  assert.equal(doc.etiquetas['station=subway'], 45);
  assert.equal(doc.etiquetas['amenity=bus_station'], 1034);
  assert.equal(doc.etiquetas.estado_obra_explicito, doc.por_estado.en_obra);
  assert.equal(doc.etiquetas.estado_cerrado_explicito, doc.por_estado.cerrado);
  assert.equal(doc.etiquetas.estado_propuesto_explicito, doc.por_estado.propuesto);
  assert.equal(doc.etiquetas.estado_servicio_explicito, doc.por_estado.en_servicio);
  assert.equal(doc.fechas_declaradas.elementos_con_opening_date, 10);
  assert.equal(doc.fechas_declaradas.elementos_con_start_date, 7);
});

test('sumas coherentes y stop_area sin doble conteo', () => {
  const suma = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const total = doc.totales.elementos;
  assert.equal(suma(doc.por_tipo), total);
  assert.equal(suma(doc.por_estado), total);
  assert.equal(suma(Object.fromEntries(Object.entries(doc.por_sistema).map(([k, v]) => [k, v.total]))), total);
  for (const [sistema, v] of Object.entries(doc.por_sistema)) {
    assert.equal(v.total, suma(v.por_tipo), sistema);
    assert.equal(v.total, suma(v.por_estado), sistema);
    assert.equal(suma(v.por_tipo), suma(v.por_estado), sistema);
  }
  const sa = doc.stop_areas;
  assert.equal(sa.relaciones_stop_area, 1517);
  assert.equal(sa.grupos_con_miembros, 1506);
  assert.equal(sa.grupos_sin_miembros_reconocidos, sa.relaciones_stop_area - sa.grupos_con_miembros);
  assert.equal(sa.elementos_totales, total);
  assert.equal(sa.elementos_en_stop_area + sa.elementos_sueltos, total);
  assert.equal(sa.lugares, sa.grupos_con_miembros + sa.elementos_sueltos);
  assert.equal(sa.lugares, 10268);
  assert.equal(sa.elementos_en_stop_area, 3669);
  assert.equal(sa.elementos_sueltos, 8762);
  assert.equal(sa.elementos_en_varios_stop_areas, 3);
  assert.equal(sa.plataformas_totales, doc.por_tipo.plataforma);
  assert.equal(sa.plataformas_en_stop_area + sa.plataformas_sueltas, sa.plataformas_totales);
  assert.equal(sa.plataformas_en_stop_area, 1485);
  assert.equal(sa.plataformas_sueltas, 4612);
  assert.equal(sa.miembros_declarados, 3743);
  assert.equal(sa.miembros_reconocidos + sa.miembros_no_reconocidos, sa.miembros_declarados);
  assert.equal(sa.miembros_reconocidos, 3673);
  assert.equal(sa.miembros_no_reconocidos, 70);
  assert.equal(suma(sa.miembros_por_rol), sa.miembros_reconocidos);
  // Cada elemento en varias stop_area se cuenta una vez; las pertenencias extra son los duplicados agrupados
  assert.ok(sa.elementos_en_varios_stop_areas <= sa.duplicados_agrupados);
  assert.equal(sa.duplicados_agrupados, sa.miembros_reconocidos - sa.elementos_en_stop_area);
  assert.equal(sa.duplicados_agrupados, 4);
  assert.equal(suma(sa.grupos_por_tamano), sa.grupos_con_miembros);
  assert.equal(suma(sa.grupos_por_sistema) >= sa.grupos_con_miembros, true);
  // Las plataformas se cuentan por separado y se agrupan una sola vez en su lugar.
  assert.ok(sa.plataformas_en_stop_area > 0);
  assert.ok(sa.lugares <= total);
});

test('pruebas unitarias de Python sin PBF: estado explícito, cabecera, agrupación y lectura de etiquetas', () => {
  const python = process.env.PYTHON ?? 'python3';
  const disponible = spawnSync(python, ['--version'], { encoding: 'utf8' });
  assert.ifError(disponible.error); // sin python3: el resto sigue siendo válido sin red ni PBF
  const r = spawnSync(python, ['-B', rutaPruebasPy], { encoding: 'utf8', cwd: raiz });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /OK/);
  assert.doesNotMatch(r.stderr, /FAILED/);
  assert.match(r.stderr, /Ran 21 tests/);
});

test('CLI offline: uso, PBF inexistente y SHA incorrecto fallan sin escribir salida', () => {
  const python = process.env.PYTHON ?? 'python3';
  const disponible = spawnSync(python, ['--version'], { encoding: 'utf8' });
  assert.ifError(disponible.error);
  const base = process.env.TMPDIR || os.tmpdir();
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, 'paraderos-prueba-'));
  // Los casos siguientes fallan antes de importar pyosmium; solo el último necesita el paquete
  const conOsmium = spawnSync(python, ['-c', 'import osmium'], { encoding: 'utf8' }).status === 0;
  try {
    const falso = path.join(dir, 'no-es-pbf.bin');
    fs.writeFileSync(falso, 'esto no es un pbf\n');
    const salida = path.join(dir, 'salida.json');

    const sinArgs = spawnSync(python, ['-B', rutaScript], { encoding: 'utf8' });
    assert.equal(sinArgs.status, 2);
    assert.equal(fs.existsSync(salida), false);

    const ayuda = spawnSync(python, ['-B', rutaScript, '--help'], { encoding: 'utf8' });
    assert.equal(ayuda.status, 0);
    assert.match(ayuda.stdout, /agregados/i);
    assert.match(ayuda.stdout, /--espera-sha256/);
    assert.doesNotMatch(ayuda.stdout, /--fecha\b/, 'la fecha de extracción no se fija a mano');

    const falta = spawnSync(python, ['-B', rutaScript, path.join(dir, 'falta.pbf'), salida], { encoding: 'utf8' });
    assert.equal(falta.status, 1);
    assert.equal(fs.existsSync(salida), false);

    const shaInvalido = spawnSync(python, ['-B', rutaScript, falso, salida, '--espera-sha256', 'abc'], { encoding: 'utf8' });
    assert.equal(shaInvalido.status, 1);
    assert.equal(fs.existsSync(salida), false);

    const shaMalo = spawnSync(python, ['-B', rutaScript, falso, salida, '--espera-sha256', '0'.repeat(64)], { encoding: 'utf8' });
    assert.equal(shaMalo.status, 1);
    assert.match(shaMalo.stderr, /SHA-256/);
    assert.equal(fs.existsSync(salida), false);

    // Sin SHA esperado, un archivo que no es PBF falla al leer la cabecera y tampoco escribe la salida
    const noPbf = spawnSync(python, ['-B', rutaScript, falso, salida], { encoding: 'utf8' });
    assert.equal(noPbf.status, 1);
    assert.match(noPbf.stderr, conOsmium ? /cabecera del PBF/ : /falta pyosmium/);
    assert.equal(fs.existsSync(salida), false);

    const carpetaMala = spawnSync(python, ['-B', rutaScript, falso, path.join(dir, 'no-existe', 'salida.json')], { encoding: 'utf8' });
    assert.equal(carpetaMala.status, 1);
    assert.equal(fs.existsSync(path.join(dir, 'no-existe', 'salida.json')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
