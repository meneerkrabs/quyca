import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirCauces = path.join(raiz, 'scripts/cauces');
const rutaDatos = path.join(dirCauces, 'datos/cauces-osm.json');
const rutaScript = path.join(dirCauces, 'osm_cauces.py');
const rutaPruebasPy = path.join(dirCauces, 'pruebas_unitarias.py');
const leer = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const doc = leer(rutaDatos);
const script = fs.readFileSync(rutaScript, 'utf8');
const leeme = fs.readFileSync(path.join(dirCauces, 'LEEME.md'), 'utf8');
const python = process.env.PYTHON ?? 'python3';
const pythonDisponible = () => spawnSync(python, ['--version'], { encoding: 'utf8' }).error === undefined;

// Metadatos esperados, escritos a mano: no se derivan del agregado ni del extractor.
const METADATOS = {
  esquema: 'quyca.cauces.v1',
  titulo: 'Cauces, cascadas y aguas termales de Colombia en OpenStreetMap',
  metodo: 'Recuento en streaming del PBF local con filtros C++ por clave y sin geometría. Se cuentan como segmentos las vías lineales de río y arroyo; las cascadas y las aguas termales se cuentan por elemento. A memoria solo pasan las señales de una lista fija de valores y los valores de ancho y alto de los elementos seleccionados; ninguna otra etiqueta se copia. Del ancho y del alto solo se publica la disponibilidad de un valor válido en metros y la validez de la unidad.',
  contenido_sha256: '3a5f6beedb0791d3fe1f87a7636d56014cfd0c00f2b28e836b0d3a6f8effc7d5',
  fecha_archivo: '2026-12-31T18:12:56Z',
  fecha_extraccion: '2027-01-01T17:16:06Z',
  fuente: {
    archivo: 'co.osm.pbf',
    atribucion: '© OpenStreetMap contributors',
    atribucion_url: 'https://www.openstreetmap.org/copyright',
    autor: '© OpenStreetMap contributors',
    bytes: 336672140,
    conjunto: 'OpenStreetMap, extracto de Colombia de Geofabrik',
    fecha: '2026-12-30T21:21:26Z',
    licencia: 'ODbL 1.0',
    licencia_url: 'https://opendatacommons.org/licenses/odbl/1-0/',
    nota: 'Datos de OpenStreetMap bajo ODbL 1.0; la salida es un resumen agregado sin objetos individuales.',
    pyosmium_version: '4.4.0',
    sha256: '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f',
    url: 'https://download.geofabrik.de/south-america/colombia.html',
  },
  limitaciones: [
    'Solo se publican agregados nacionales; no se copian ni se publican nombres, identificadores, contactos, direcciones, coordenadas ni posiciones individuales.',
    'Los cauces se cuentan como segmentos lineales: cada vía de río o arroyo suma uno, sin medir longitud ni unir tramos. Los nodos y relaciones de río y arroyo se excluyen y se cuentan como ignorados.',
    'Las cascadas y las aguas termales se cuentan por elemento (nodo, vía o relación); un elemento con varias señales se asigna una sola vez según el orden río, arroyo, cascada y agua termal, y se cuenta en solapes.',
    'La selección usa valores exactos de las etiquetas estándar de cauce, cascada y agua termal; variantes, valores combinados y otros tipos de cauce (canales, zanjas, drenajes) no se cuentan. Un valor libre en una etiqueta de selección, por ejemplo un nombre, no se copia a memoria.',
    'El ancho y el alto solo se consideran disponibles cuando el valor es un número positivo con unidad reconocida o sin unidad, en cuyo caso se interpreta como metros. Los rangos, listas, ceros, negativos, decimales ambiguos y unidades desconocidas se cuentan como no válidos; el valor bruto nunca se publica.',
    'No se evalúa el uso del agua, el caudal ni la capacidad de transporte fluvial; las cifras no describen el estado físico ni la calidad del agua.',
    'OpenStreetMap está incompleto y puede tener etiquetas duplicadas, erróneas o desactualizadas; las cifras describen el archivo con el SHA indicado y no la realidad hidrológica.',
    'No se usan otras fuentes ni se mezclan licencias; los datos de origen están bajo ODbL 1.0 y la salida es un resumen agregado.',
  ],
};
const comprobarMetadatos = (d) => {
  for (const [campo, esperado] of Object.entries(METADATOS)) {
    assert.deepEqual(d[campo], esperado, 'metadato fijo: ' + campo);
  }
};

function canonico(valor) {
  if (Array.isArray(valor)) return '[' + valor.map(canonico).join(',') + ']';
  if (valor && typeof valor === 'object') {
    return '{' + Object.keys(valor).sort().map(k => JSON.stringify(k) + ':' + canonico(valor[k])).join(',') + '}';
  }
  return JSON.stringify(valor);
}

test('solo OpenStreetMap ODbL, fuente Geofabrik, fecha de cabecera y SHA', () => {
  assert.equal(doc.esquema, 'quyca.cauces.v1');
  assert.ok(doc.fuente && typeof doc.fuente === 'object');
  assert.equal(doc.fuente.conjunto, 'OpenStreetMap, extracto de Colombia de Geofabrik');
  assert.equal(doc.fuente.url, 'https://download.geofabrik.de/south-america/colombia.html');
  assert.equal(doc.fuente.atribucion_url, 'https://www.openstreetmap.org/copyright');
  assert.equal(doc.fuente.autor, '© OpenStreetMap contributors');
  assert.equal(doc.fuente.atribucion, '© OpenStreetMap contributors');
  assert.equal(doc.fuente.licencia, 'ODbL 1.0');
  assert.equal(doc.fuente.licencia_url, 'https://opendatacommons.org/licenses/odbl/1-0/');
  assert.equal(doc.fuente.archivo, 'co.osm.pbf');
  assert.equal(doc.fuente.bytes, 336672140);
  assert.equal(doc.fuente.sha256, '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f');
  assert.equal(doc.fuente.fecha, '2026-12-30T21:21:26Z');
  assert.equal(doc.fuente.pyosmium_version, '4.4.0');
  assert.match(doc.fecha_extraccion, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.match(doc.fecha_archivo, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  // Tres fechas con tres orígenes: la replicación no puede ser posterior al archivo,
  // la extracción es posterior al archivo y nunca futura respecto al reloj de la prueba.
  assert.ok(doc.fuente.fecha <= doc.fecha_archivo, 'la replicación no puede ser posterior al archivo');
  assert.ok(doc.fecha_archivo < doc.fecha_extraccion, 'la extracción es posterior al archivo');
  assert.ok(Date.parse(doc.fecha_extraccion) <= Date.now(), 'la fecha de extracción no puede estar en el futuro');
  assert.ok(Number.isFinite(doc.duracion_segundos) && doc.duracion_segundos > 0 && doc.duracion_segundos < 10000);
  assert.match(doc.contenido_sha256, /^[0-9a-f]{64}$/);
  assert.ok(fs.statSync(rutaDatos).size < 5_000_000);
  const texto = JSON.stringify(doc).toLowerCase();
  for (const prohibido of ['cc by-sa', 'cc-by-sa', 'wikidata', 'wikipedia', 'divipola', 'geonames', 'otros datos']) {
    assert.ok(!texto.includes(prohibido), 'no debe mezclar otras fuentes: ' + prohibido);
  }
  assert.match(doc.metodo, /segmentos/i);
  assert.match(doc.metodo, /validez de la unidad/i);
  assert.match(doc.metodo, /lista fija/i);
  assert.match(doc.titulo, /Colombia/);
  for (const prohibido of ['naveg', 'bevaar', 'boat', 'canoe', 'ship', 'navigable']) {
    assert.ok(!texto.includes(prohibido), 'sin afirmaciones de transporte fluvial: ' + prohibido);
  }
  assert.ok(!texto.includes('\u2014') && !texto.includes('\u2013'), 'sin raya larga en el agregado');

  assert.match(leeme, /ODbL 1\.0/);
  assert.match(leeme, /053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f/);
  assert.match(leeme, /3a5f6beedb0791d3fe1f87a7636d56014cfd0c00f2b28e836b0d3a6f8effc7d5/);
  assert.match(leeme, /geofabrik\.de\/south-america\/colombia\.html/);
  // El documento publica la misma fecha de extracción real que el agregado, no una fecha redondeada a mano.
  assert.ok(leeme.includes(doc.fecha_extraccion), 'el LEEME debe citar la fecha_extraccion real del agregado');
  assert.ok(leeme.includes(doc.fecha_archivo), 'el LEEME debe citar la fecha_archivo del agregado');
  assert.match(leeme, /Reloj UTC real/i);
  assert.match(leeme, /Convención de nombres y tildes/);
  // Rutas portables: ninguna ruta de usuario ni de árbol de trabajo de esta máquina.
  assert.ok(!/\/Users\//.test(leeme) && !/\/home\//.test(leeme), 'sin rutas absolutas de usuario en el LEEME');
  assert.ok(!/quyca-wt\//.test(leeme), 'sin rutas de árbol de trabajo en el LEEME');
  assert.ok(leeme.includes('"$PBF"') && leeme.includes('"$PY"'), 'las rutas locales van por variables');
  assert.ok(!leeme.includes('\u2014'), 'sin raya larga');
  assert.doesNotMatch(leeme, /CC BY-SA/i);
});

test('metadatos fijos: se detecta cualquier cambio de fuente, licencia, texto, fecha o hash', () => {
  comprobarMetadatos(doc);
  const rechaza = (campo, cambiar) => {
    const copia = structuredClone(doc);
    cambiar(copia);
    assert.throws(() => comprobarMetadatos(copia), new RegExp('metadato fijo: ' + campo));
  };
  for (const campo of Object.keys(METADATOS.fuente)) {
    rechaza('fuente', d => { d.fuente[campo] = 'alterado'; });
    rechaza('fuente', d => { delete d.fuente[campo]; });
  }
  rechaza('fuente', d => { d.fuente.nombre_local = 'persona-ficticia.pbf'; });
  for (const campo of ['esquema', 'titulo', 'metodo', 'contenido_sha256', 'fecha_archivo', 'fecha_extraccion']) {
    rechaza(campo, d => { d[campo] += ' '; });
  }
  for (const i of METADATOS.limitaciones.keys()) rechaza('limitaciones', d => { d.limitaciones[i] = 'alterado'; });
  rechaza('limitaciones', d => { d.limitaciones.push('texto de más'); });
});

test('solo agregados: sin nombres, identificadores, contacto, posiciones ni valores crudos', () => {
  const permitidasRaiz = new Set([
    'contenido_sha256', 'dimensiones', 'disponibilidad', 'duracion_segundos', 'esquema',
    'fecha_archivo', 'fecha_extraccion', 'fuente', 'limitaciones', 'metodo', 'por_tipo',
    'titulo', 'totales',
  ]);
  assert.deepEqual(Object.keys(doc).sort(), [...permitidasRaiz].sort());
  assert.deepEqual(Object.keys(doc.fuente).sort(), [
    'archivo', 'atribucion', 'atribucion_url', 'autor', 'bytes', 'conjunto', 'fecha',
    'licencia', 'licencia_url', 'nota', 'pyosmium_version', 'sha256', 'url',
  ].sort());
  assert.deepEqual(Object.keys(doc.totales).sort(), [
    'aguas_termales', 'cascadas', 'elementos', 'ignorados', 'segmentos', 'segmentos_arroyo', 'segmentos_rio', 'solapes',
  ].sort());

  const prohibidas = /(^|_)(name|nombre|id|osm_id|ref|phone|telefono|contact|contacto|email|correo|website|web|lat|lon|coordenada|coordenadas|direccion|addr|operator|operador|waterway|natural|tags?|width|height|valor_bruto)($|_)/i;
  // Lista fija: un texto nuevo en el agregado no se autoriza a sí mismo.
  const cadenasPermitidas = new Set(Object.values(METADATOS).flatMap(v => (typeof v === 'string' ? [v] : Object.values(v))));
  const recorrer = (valor, ruta) => {
    if (Array.isArray(valor)) {
      assert.equal(ruta, 'limitaciones', 'solo se permite la lista de limitaciones en ' + ruta);
      for (const [i, item] of valor.entries()) {
        assert.equal(typeof item, 'string');
        assert.ok(cadenasPermitidas.has(item), 'texto no esperado en ' + ruta + '.' + i);
      }
      return;
    }
    if (valor && typeof valor === 'object') {
      for (const [k, v] of Object.entries(valor)) {
        assert.ok(!prohibidas.test(k), 'clave no agregada: ' + ruta + '.' + k);
        recorrer(v, ruta === '' ? k : ruta + '.' + k);
      }
      return;
    }
    if (typeof valor === 'string') {
      assert.ok(cadenasPermitidas.has(valor), 'texto no esperado en ' + ruta + ': ' + valor);
      assert.ok(!/@/.test(valor) && !/^\+?\d[\d\s-]{6,}$/.test(valor), 'no debe haber contacto en ' + ruta);
    } else if (typeof valor === 'number') {
      assert.ok(Number.isFinite(valor), 'numero finito en ' + ruta);
      assert.ok(valor >= 0, 'sin negativos en ' + ruta);
      if (ruta === 'duracion_segundos') {
        assert.ok(valor > 0 && valor < 10000);
      } else if (ruta !== 'fuente.bytes') {
        assert.ok(Number.isInteger(valor), 'solo conteos enteros en ' + ruta);
        assert.ok(valor < 1_000_000, 'ningun conteo alcanza el tamano de un identificador de OSM en ' + ruta);
      }
    } else if (typeof valor !== 'boolean') {
      assert.fail('tipo no esperado en ' + ruta);
    }
  };
  recorrer(doc, '');
  const texto = JSON.stringify(doc).toLowerCase();
  for (const crudo of ['waterway', 'hot_spring', 'waterfall', 'rio secreto', 'salto inventado', 'width', 'height', 'cerro moro', 'quebrada', 'la caco', 'la inventada']) {
    assert.ok(!texto.includes(crudo), 'no debe publicar valores crudos: ' + crudo);
  }
  assert.ok(!script.includes("'name'"), 'el extractor no lee name');
  assert.ok(!script.includes("'phone'") && !script.includes("'contact'") && !script.includes("'email'"), 'el extractor no lee contacto');
  assert.ok(!script.includes("'lat'") && !script.includes("'lon'") && !script.includes("'addr'"), 'el extractor no lee direcciones ni coordenadas');
  assert.ok(!script.includes("'boat'") && !script.includes("'canoe'") && !script.includes("'ship'"), 'el extractor no lee navegacion');
  // Solo se copian a memoria las señales de la lista fija y ancho/alto de los elementos seleccionados,
  // consultando cada clave con get: la lista de etiquetas nunca se itera.
  assert.ok(script.includes('etiquetas_permitidas(objeto.tags)'), 'el escaneo filtra las etiquetas antes de clasificar');
  assert.ok(!script.includes('for t in objeto.tags}'), 'el escaneo no copia todas las etiquetas del elemento');
  assert.ok(script.includes('tags.get(clave)') && script.includes('tags.get(campo)'), 'la selección consulta cada clave fija con get');
  assert.ok(!/\bfor\b[^\n]*\bin tags\b/.test(script), 'ninguna parte del extractor itera la lista de etiquetas');
  assert.ok(!/\{\s*t\.k: t\.v\b/.test(script), 'ningún diccionario copia pares clave-valor de la lista');
  assert.ok(script.includes('KeyFilter(*TAG_KEYS)'), 'el filtro C++ limita las claves antes de Python');
  // La fecha de extracción sale del reloj del sistema: no existe la opción --fecha.
  assert.ok(!script.includes("'--fecha'"), 'la CLI no acepta fijar la fecha de extraccion');
  assert.ok(script.includes('fecha_actual_utc()'), 'la fecha de extraccion sale del reloj UTC');
  for (const red of ['urllib', 'requests', 'http.client', 'socket', 'ftplib']) {
    assert.ok(!new RegExp('^\\s*(import|from)\\s+' + red.replace('.', '\\.') + '\\b', 'm').test(script), 'el extractor no usa ' + red);
  }
});

test('el hash de contenido se recalcula y excluye fecha, duración y ruta', () => {
  const campos = ['esquema', 'titulo', 'metodo', 'fuente', 'totales', 'por_tipo', 'disponibilidad', 'dimensiones', 'limitaciones'];
  const contenido = {};
  for (const campo of campos) contenido[campo] = doc[campo];
  const esperado = crypto.createHash('sha256').update(canonico(contenido), 'utf8').digest('hex');
  assert.equal(doc.contenido_sha256, esperado);
  const otro = { ...doc, contenido_sha256: '0'.repeat(64), fecha_extraccion: '2030-01-01T00:00:00Z', duracion_segundos: 999.9 };
  const contenidoOtro = {};
  for (const campo of campos) contenidoOtro[campo] = otro[campo];
  assert.equal(crypto.createHash('sha256').update(canonico(contenidoOtro), 'utf8').digest('hex'), esperado);
});

test('conteos reales de segmentos, cascadas, aguas termales, solapes y disponibilidad', () => {
  assert.deepEqual(doc.totales, {
    segmentos_rio: 15344,
    segmentos_arroyo: 65150,
    segmentos: 80494,
    cascadas: 784,
    aguas_termales: 36,
    elementos: 81314,
    ignorados: 137,
    solapes: 0,
  });
  assert.deepEqual(doc.por_tipo, {
    rio: { segmentos: 15344, cerrados: 2 },
    arroyo: { segmentos: 65150, cerrados: 0 },
    cascada: { total: 784, nodo: 772, via: 11, relacion: 1 },
    agua_termal: { total: 36, nodo: 24, via: 12, relacion: 0 },
  });
  assert.deepEqual(doc.disponibilidad, {
    rio: { ancho_valido_en_metros: 2166, ancho_ausente: 13174, alto_valido_en_metros: 0, alto_ausente: 15344 },
    arroyo: { ancho_valido_en_metros: 1105, ancho_ausente: 64036, alto_valido_en_metros: 1, alto_ausente: 65149 },
    cascada: { ancho_valido_en_metros: 28, ancho_ausente: 755, alto_valido_en_metros: 41, alto_ausente: 743 },
    agua_termal: { ancho_valido_en_metros: 0, ancho_ausente: 36, alto_valido_en_metros: 0, alto_ausente: 36 },
  });
  assert.equal(doc.dimensiones.ancho.rio.valido_metros, 2166);
  assert.equal(doc.dimensiones.ancho.rio.formato_invalido, 2);
  assert.equal(doc.dimensiones.ancho.rio.no_positivo, 2);
  assert.equal(doc.dimensiones.ancho.arroyo.valido_metros, 1105);
  assert.equal(doc.dimensiones.ancho.arroyo.formato_invalido, 3);
  assert.equal(doc.dimensiones.ancho.arroyo.no_positivo, 6);
  assert.equal(doc.dimensiones.ancho.arroyo.unidad_no_reconocida, 0);
  assert.equal(doc.dimensiones.ancho.cascada.valido_metros, 28);
  assert.equal(doc.dimensiones.ancho.cascada.formato_invalido, 1);
  assert.equal(doc.dimensiones.alto.cascada.valido_metros, 41);
  assert.equal(doc.dimensiones.alto.cascada.ausente, 743);
  assert.equal(doc.dimensiones.alto.arroyo.valido_metros, 1);
  assert.equal(doc.dimensiones.alto.rio.ausente, 15344);
  assert.equal(doc.dimensiones.ancho.agua_termal.ausente, 36);
  assert.equal(doc.dimensiones.alto.agua_termal.ausente, 36);

  const suma = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const estados = ['ausente', 'vacio', 'valido_metros', 'valido_unidad_convertible', 'unidad_no_reconocida', 'formato_invalido', 'no_positivo'];
  const totales = { rio: 15344, arroyo: 65150, cascada: 784, agua_termal: 36 };
  for (const categoria of Object.keys(totales)) {
    for (const dimension of ['ancho', 'alto']) {
      const fila = doc.dimensiones[dimension][categoria];
      assert.deepEqual(Object.keys(fila).sort(), [...estados].sort());
      assert.equal(suma(fila), totales[categoria], dimension + ' ' + categoria);
    }
    assert.equal(
      doc.disponibilidad[categoria].ancho_valido_en_metros,
      doc.dimensiones.ancho[categoria].valido_metros + doc.dimensiones.ancho[categoria].valido_unidad_convertible,
    );
    assert.equal(
      doc.disponibilidad[categoria].alto_valido_en_metros,
      doc.dimensiones.alto[categoria].valido_metros + doc.dimensiones.alto[categoria].valido_unidad_convertible,
    );
  }
  assert.equal(doc.totales.segmentos, doc.totales.segmentos_rio + doc.totales.segmentos_arroyo);
  assert.equal(doc.totales.elementos, doc.totales.segmentos + doc.totales.cascadas + doc.totales.aguas_termales);
  assert.equal(doc.por_tipo.rio.segmentos, doc.totales.segmentos_rio);
  assert.equal(doc.por_tipo.arroyo.segmentos, doc.totales.segmentos_arroyo);
  assert.equal(doc.por_tipo.cascada.total, doc.totales.cascadas);
  assert.equal(doc.por_tipo.agua_termal.total, doc.totales.aguas_termales);
  assert.equal(doc.por_tipo.cascada.nodo + doc.por_tipo.cascada.via + doc.por_tipo.cascada.relacion, doc.por_tipo.cascada.total);
  assert.equal(doc.por_tipo.agua_termal.nodo + doc.por_tipo.agua_termal.via + doc.por_tipo.agua_termal.relacion, doc.por_tipo.agua_termal.total);
  // Cada elemento se cuenta una sola vez aunque tenga dos señales de categoría.
  assert.ok(Number.isInteger(doc.totales.solapes) && doc.totales.solapes >= 0);
  assert.ok(doc.totales.solapes <= doc.totales.elementos + doc.totales.ignorados);
});

test('pruebas unitarias de Python sin PBF: selección, memoria, unidades, fechas y agregados', () => {
  if (!pythonDisponible()) return; // sin python3: el resto sigue siendo válido sin red ni PBF
  const r = spawnSync(python, ['-B', rutaPruebasPy], { encoding: 'utf8', cwd: raiz });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /OK/);
  assert.match(r.stderr, /Ran 25 tests/);
  assert.doesNotMatch(r.stderr, /FAILED|skipped/);
});

test('CLI offline: uso, --fecha rechazada, PBF inexistente, SHA incorrecto y archivo inválido fallan sin escribir salida', () => {
  if (!pythonDisponible()) return;
  const base = process.env.TMPDIR || os.tmpdir();
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, 'cauces-prueba-'));
  // Los casos siguientes fallan antes de importar pyosmium; solo el último necesita el paquete.
  const conOsmium = spawnSync(python, ['-B', '-c', 'import osmium'], { encoding: 'utf8' }).status === 0;
  try {
    const falso = path.join(dir, 'no-es-pbf.bin');
    fs.writeFileSync(falso, 'esto no es un pbf\n');
    const shaFalso = crypto.createHash('sha256').update(fs.readFileSync(falso)).digest('hex');
    const salida = path.join(dir, 'salida.json');

    const sinArgs = spawnSync(python, ['-B', rutaScript], { encoding: 'utf8' });
    assert.equal(sinArgs.status, 2);
    assert.equal(fs.existsSync(salida), false);

    const ayuda = spawnSync(python, ['-B', rutaScript, '--help'], { encoding: 'utf8' });
    assert.equal(ayuda.status, 0);
    assert.match(ayuda.stdout, /agregados/i);
    assert.match(ayuda.stdout, /--espera-sha256/);
    assert.match(ayuda.stdout, /reloj UTC/i);
    assert.doesNotMatch(ayuda.stdout, /--fecha\b/, 'la fecha de extracción no se fija a mano');

    // Una fecha de extracción escrita a mano se rechaza antes de tocar ningún archivo.
    const conFecha = spawnSync(python, ['-B', rutaScript, falso, salida, '--fecha', '2030-01-01T00:00:00Z'], { encoding: 'utf8' });
    assert.equal(conFecha.status, 2);
    assert.match(conFecha.stderr, /unrecognized arguments|--fecha/);
    assert.equal(fs.existsSync(salida), false);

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

    const carpetaMala = spawnSync(python, ['-B', rutaScript, falso, path.join(dir, 'no-existe', 'salida.json')], { encoding: 'utf8' });
    assert.equal(carpetaMala.status, 1);
    assert.equal(fs.existsSync(path.join(dir, 'no-existe', 'salida.json')), false);

    // Con el SHA correcto, un archivo que no es PBF debe fallar al leer la cabecera sin escribir salida;
    // sin pyosmium, falla antes con el error explícito del paquete ausente.
    const noPbf = spawnSync(python, ['-B', rutaScript, falso, salida, '--espera-sha256', shaFalso], { encoding: 'utf8' });
    assert.equal(noPbf.status, 1);
    assert.match(noPbf.stderr, conOsmium ? /PBF/ : /falta pyosmium/);
    assert.equal(fs.existsSync(salida), false);

    // La salida nunca puede ser la propia fuente: misma ruta, enlace simbólico o enlace duro.
    const simbolico = path.join(dir, 'simbolico.json');
    const duro = path.join(dir, 'duro.json');
    fs.symlinkSync(falso, simbolico);
    fs.linkSync(falso, duro);
    for (const destino of [falso, dir + '/./no-es-pbf.bin', simbolico, duro]) {
      const r = spawnSync(python, ['-B', rutaScript, falso, destino, '--espera-sha256', shaFalso], { encoding: 'utf8' });
      assert.equal(r.status, 1);
      assert.match(r.stderr, /mismo archivo/);
      assert.ok(!r.stderr.includes(dir) && !r.stderr.includes('no-es-pbf'), 'el error no cita rutas ni nombres');
      assert.equal(fs.readFileSync(falso, 'utf8'), 'esto no es un pbf\n');
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
