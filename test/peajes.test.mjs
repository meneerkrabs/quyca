import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clave, direccion, haversine, agrupar500, validarCoordenada } from '../scripts/peajes/comun.mjs';
import { procesarAni, procesarInvias, leerTarifa } from '../scripts/peajes/procesar.mjs';
import { vincular } from '../scripts/peajes/vincular.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirDatos = path.join(raiz, 'scripts/peajes/datos');
const dirFuente = path.join(dirDatos, 'fuente');
const leer = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));

const aniFuente = leer(dirFuente, 'ani-7gj8-j6i3.json');
const inviasFuente = leer(dirFuente, 'invias-68qj-5xux.json');
const ani = leer(dirDatos, 'ani-tarifas.json');
const invias = leer(dirDatos, 'invias-peajes.json');
const osm = leer(dirDatos, 'osm-casetas.json');

test('fuentes y archivos separados, con licencia comprobada y sin contacto', () => {
  assert.equal(aniFuente.licencia, 'CC BY-SA 4.0');
  assert.equal(inviasFuente.licencia, 'CC BY-SA 4.0');
  assert.equal(ani.licencia, 'CC BY-SA 4.0');
  assert.equal(invias.licencia, 'CC BY-SA 4.0');
  assert.equal(osm.licencia, 'ODbL 1.0');
  assert.match(ani.url, /datos\.gov\.co\/d\/7gj8-j6i3/);
  assert.match(invias.url, /datos\.gov\.co\/d\/68qj-5xux/);
  assert.match(osm.url, /openstreetmap\.org\/copyright/);
  assert.match(ani.atribucion, /Agencia Nacional de Infraestructura/);
  assert.match(invias.atribucion, /INVÍAS/);
  assert.equal(osm.atribucion, '© OpenStreetMap contributors');
  assert.equal(osm.fecha_corte, '2026-12-30T21:21:26Z');
  assert.equal(osm.archivo_origen_sha256, '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f');
  assert.equal(osm.pyosmium_version, '4.4.0');
  const leeme = fs.readFileSync(path.join(raiz, 'scripts/peajes/LEEME.md'), 'utf8');
  assert.match(leeme, /053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f/);
  assert.match(leeme, /pyosmium 4\.4\.0/);

  // Los archivos limpios no mezclan las dos licencias ni redistribuyen una base fusionada.
  assert.deepEqual(fs.readdirSync(dirDatos).filter(f => f.endsWith('.json')).sort(),
    ['ani-tarifas.json', 'invias-peajes.json', 'osm-casetas.json']);
  assert.deepEqual(fs.readdirSync(dirFuente).filter(f => f.endsWith('.json')).sort(),
    ['ani-7gj8-j6i3.json', 'invias-68qj-5xux.json']);
  for (const [archivo, prohibido] of [[ani, /openstreetmap|ODbL|osm/i], [invias, /openstreetmap|ODbL|osm/i], [osm, /CC BY-SA|tarifa.*valor|valor.*COP/i]]) {
    assert.doesNotMatch(JSON.stringify(archivo), prohibido);
  }
  for (const f of ['ani-tarifas.json', 'invias-peajes.json', 'osm-casetas.json']) {
    assert.ok(fs.statSync(path.join(dirDatos, f)).size < 5e6);
  }

  // Ninguna consulta ni archivo guarda teléfonos, responsables, fotos ni contacto de OSM.
  const prohibido = /^(?:telefono|responsable|url_foto)$|phone|contact:|email|website|url_foto/i;
  for (const fila of inviasFuente.datos) {
    for (const k of Object.keys(fila)) assert.doesNotMatch(k, prohibido);
    assert.ok(!('telefono_gr_a' in fila) && !('telefono_peaje' in fila) && !('responsable' in fila) && !('url_foto' in fila));
  }
  assert.ok(inviasFuente.campos_excluidos.includes('telefono_gr_a'));
  assert.ok(inviasFuente.campos_excluidos.includes('telefono_peaje'));
  assert.ok(inviasFuente.campos_excluidos.includes('responsable'));
  assert.ok(inviasFuente.campos_excluidos.includes('url_foto'));
  for (const est of [...ani.estaciones, ...invias.estaciones]) {
    for (const k of Object.keys(est)) assert.doesNotMatch(k, prohibido);
  }
  for (const c of [...osm.casetas, ...osm.pasos_electronicos]) {
    for (const k of Object.keys(c.tags)) assert.doesNotMatch(k, prohibido);
    assert.ok(!('charge' in c.tags));
  }
});

test('el procesamiento reproducible reconstruye los archivos limpios', () => {
  assert.deepEqual(procesarAni(aniFuente), ani);
  assert.deepEqual(procesarInvias(inviasFuente), invias);
});

test('cifras reales y campos faltantes de la ANI', () => {
  assert.deepEqual(ani.totales, {
    estaciones: 129, tarifas: 1228, categorias: 47, tarifas_en_cero: 20,
    tarifas_sin_valor: 0, estaciones_todo_cero: 1, estaciones_con_varias_fechas: 20,
    faltan_coordenadas: 129, faltan_direccion: 129, faltan_estado: 129,
  });
  assert.equal(ani.estaciones.length, 129);
  assert.equal(ani.estaciones.reduce((n, e) => n + e.tarifas.length, 0), 1228);
  assert.equal(new Set(ani.estaciones.map(e => e.id)).size, 129);
  const pares = new Set();
  const fechas = new Set();
  for (const e of ani.estaciones) {
    assert.equal(e.lat, null);
    assert.equal(e.lon, null);
    assert.equal(e.direccion, null);
    assert.equal(e.estado, 'desconocido');
    assert.deepEqual(e.faltantes, ['direccion', 'estado', 'coordenadas']);
    for (const t of e.tarifas) {
      const k = e.id + '|' + t.categoria;
      assert.ok(!pares.has(k), 'categoría repetida ' + k);
      pares.add(k);
      assert.equal(t.moneda, 'COP');
      assert.match(t.fecha, /^\d{4}-\d{2}-\d{2}$/);
      fechas.add(t.fecha);
    }
  }
  assert.deepEqual([...fechas].sort()[0], '2021-01-16');
  assert.deepEqual([...fechas].sort().at(-1), '2026-05-01');
  assert.equal(fechas.size, 20);
  const alvarado = ani.estaciones.find(e => e.id === '1');
  assert.equal(alvarado.nombre, 'ALVARADO');
  assert.equal(alvarado.tarifas.find(t => t.categoria === 'I').valor, 16500);
  assert.equal(alvarado.tarifas.find(t => t.categoria === 'IE').valor, 11400);
  assert.equal(alvarado.tarifas.find(t => t.categoria === 'I').fecha, '2026-01-16');
  const boqueron = ani.estaciones.find(e => e.id === '9');
  assert.equal(boqueron.nombre, 'BOQUERÓN I');
  assert.equal(new Set(boqueron.tarifas.map(t => t.fecha)).size, 3);
  assert.equal(ani.estaciones.filter(e => e.tarifas.every(t => t.valor === 0)).length, 1);
});

test('cifras reales, coordenadas y campos faltantes de Invías', () => {
  assert.deepEqual(invias.totales.por_administrador, {
    INVIAS: 50, ANI: 102, Departamento: 20, Municipio: 1, Distrito: 1, desconocido: 5,
  });
  assert.deepEqual(invias.totales.estado, { no_operativo: 2, siniestrada: 1, desconocido: 176 });
  assert.deepEqual(invias.totales.direcciones, {
    ambos: 106, norte_sur: 13, sur_norte: 26, oriente_occidente: 2, occidente_oriente: 2,
    desconocido: 16, suroeste: 1, oriente: 4, nororiente: 1, norte: 2, sur: 2,
    occidente: 1, noreste_suroccidente: 1, otro: 2,
  });
  assert.equal(invias.totales.estaciones, 179);
  assert.equal(invias.totales.nombres_unicos, 178);
  assert.equal(invias.totales.claves_unicas, 177);
  assert.equal(invias.totales.sentido_desconocido, 16);
  assert.equal(invias.totales.coordenada_point, 179);
  assert.equal(invias.totales.latlon_repetido, 145);
  assert.equal(invias.totales.latlon_discrepancia, 1);
  assert.equal(invias.totales.sin_codigo, 7);
  assert.equal(invias.totales.tarifas_sin_valor, 0);
  assert.equal(invias.totales.tarifas_todo_cero, 6);
  assert.equal(invias.categorias.length, 24);
  assert.equal(invias.estaciones.length, 179);
  assert.equal(new Set(invias.estaciones.map(e => e.id)).size, 179);
  const positivas = {};
  for (const cat of invias.categorias) positivas[cat] = 0;
  for (const e of invias.estaciones) {
    assert.equal(e.tarifas.length, 24);
    assert.equal(e.coordenada_fuente, 'point');
    assert.ok(e.lat > -5 && e.lat <= 14 && e.lon >= -80 && e.lon <= -64);
    for (const t of e.tarifas) {
      assert.equal(t.moneda, 'COP');
      if (t.valor > 0) positivas[t.categoria]++;
    }
  }
  assert.deepEqual(positivas, {
    I: 170, II: 171, III: 166, IV: 172, V: 173, VI: 87, VII: 83, VIII: 2, IX: 1,
    E: 7, EAE: 0, EC: 13, EIE: 42, IE: 93, IEE: 11, IEEE: 3, IEX: 2, IIA: 3,
    IIE: 76, IIIE: 30, IVE: 21, VE: 9, VIE: 2, VIIE: 1,
  });
  const aburra = invias.estaciones.find(e => e.nombre === 'ABURRA');
  assert.equal(aburra.administrador, 'ANI');
  assert.equal(aburra.codigo_peaje, 114);
  assert.equal(aburra.lat, 6.293192);
  assert.equal(aburra.lon, -75.651083);
  assert.equal(aburra.sentido_texto, 'Santa Fe de Antioquia - Medellín');
  assert.equal(aburra.direccion, 'otro');
  assert.equal(aburra.tarifas.find(t => t.categoria === 'I').valor, 20600);
  assert.equal(aburra.tarifas.find(t => t.categoria === 'V').valor, 78400);
  const aranguaney = invias.estaciones.find(e => e.nombre === 'ARANGUANEY (NO OPERATIVO)');
  assert.equal(aranguaney.estado, 'no_operativo');
  assert.ok(aranguaney.tarifas.every(t => t.valor === 0));
  const tunia = invias.estaciones.find(e => e.nombre === 'TUNIA (SINIESTRADA)');
  assert.equal(tunia.estado, 'siniestrada');
  // La latitud y la longitud de la fuente se repiten en 145 filas; manda el punto GeoJSON.
  assert.ok(invias.avisos.some(a => a.tipo === 'latitud_longitud_repetida' && a.filas === 145));
  const rioblanco = invias.estaciones.find(e => e.nombre === 'Río Blanco');
  assert.equal(rioblanco.lat, 7.632819);
  assert.equal(rioblanco.lon, -73.263642);
  assert.ok(rioblanco.coordenada_aviso);
  assert.ok(Math.abs(7.55433129 - 7.632819) > 0.05);
  // Nombres duplicados explícitos: SUPIA (dos filas ANI) y SAN PEDRO (ANI y Departamento).
  const duplicados = invias.avisos.filter(a => a.tipo === 'clave_duplicada');
  assert.deepEqual(duplicados.map(a => a.clave).sort(), ['SAN PEDRO', 'SUPIA']);
  assert.ok(duplicados.every(a => a.estaciones === 2));
});

test('normalización de direcciones y ambigüedad del texto de sentido', () => {
  assert.equal(direccion(null), 'desconocido');
  assert.equal(direccion(''), 'desconocido');
  assert.equal(direccion('Ambos sentidos de circulación'), 'ambos');
  assert.equal(direccion('Sur - Norte'), 'sur_norte');
  assert.equal(direccion('Norte – Sur'), 'norte_sur');
  assert.equal(direccion('Sur - Norte // Norte - Sur'), 'ambos');
  assert.equal(direccion('Norte - occidente // occidente - norte'), 'ambos');
  assert.equal(direccion('Nor Oriente'), 'nororiente');
  assert.equal(direccion('NORESTE- SUROCCIDENTE'), 'noreste_suroccidente');
  assert.equal(direccion('Santa Fe de Antioquia - Medellín'), 'otro');
  assert.equal(direccion('Norte – Sur – Norte'), 'ambos');
  assert.equal(clave('Peaje Estación la Tebaida'), 'LA TEBAIDA');
  assert.equal(clave('BOQUERÓN I'), 'BOQUERON 1');
  assert.equal(clave('ARANGUANEY (NO OPERATIVO)'), 'ARANGUANEY');
  assert.equal(clave('GALAPA 02'), 'GALAPA 2');
});

test('tarifas ausentes o no numéricas no se confunden con cero', () => {
  assert.equal(leerTarifa('0'), 0);
  assert.equal(leerTarifa('16500'), 16500);
  assert.equal(leerTarifa(0), 0);
  assert.equal(leerTarifa(' 1500 '), 1500);
  assert.equal(leerTarifa(''), null);
  assert.equal(leerTarifa('   '), null);
  assert.equal(leerTarifa('no disponible'), null);
  assert.equal(leerTarifa('12abc'), null);
  assert.equal(leerTarifa(null), null);
  assert.equal(leerTarifa(undefined), null);
  assert.equal(leerTarifa(false), null);
  assert.equal(leerTarifa(NaN), null);
  assert.equal(leerTarifa(Infinity), null);

  const filaAni = (id, categoria, valor, peaje = 'EJEMPLO') => ({
    idpeaje: String(id), peaje, ultimofechacambiopeaje: '2026-01-16T00:00:00.000',
    idcategoriatarifa: categoria, valor,
  });
  const aniMixto = procesarAni({
    ...aniFuente,
    datos: [
      filaAni(901, 'I', '0', 'CERO REAL'),
      filaAni(901, 'II', '1500', 'CERO REAL'),
      filaAni(902, 'I', '', 'SIN DATO'),
      filaAni(902, 'II', 'No disponible', 'SIN DATO'),
      filaAni(902, 'III', null, 'SIN DATO'),
      filaAni(903, 'I', '0', 'TODO CERO'),
      filaAni(903, 'II', '0', 'TODO CERO'),
    ],
  });
  const aniPorId = new Map(aniMixto.estaciones.map(e => [e.id, e]));
  assert.deepEqual(aniPorId.get('901').tarifas.map(t => t.valor), [0, 1500]);
  assert.deepEqual(aniPorId.get('902').tarifas.map(t => t.valor), [null, null, null]);
  assert.deepEqual(aniPorId.get('903').tarifas.map(t => t.valor), [0, 0]);
  assert.equal(aniMixto.totales.tarifas_en_cero, 3);
  assert.equal(aniMixto.totales.tarifas_sin_valor, 3);
  assert.equal(aniMixto.totales.estaciones_todo_cero, 1);
  assert.ok(aniPorId.get('901').tarifas.some(t => t.valor === 1500));

  const filaIv = (codigo, nombre, cambios = {}) => {
    const fila = {
      ...inviasFuente.datos[0], nombre_peaje: nombre, c_digo_peaje: codigo,
    };
    for (const categoria of invias.categorias) fila['categoria_' + categoria.toLowerCase()] = '0';
    return Object.assign(fila, cambios);
  };
  const inviasMixto = procesarInvias({
    ...inviasFuente,
    datos: [
      filaIv(9901, 'CERO REAL', { categoria_i: '1500' }),
      filaIv(9902, 'TODO CERO'),
      filaIv(9903, 'SIN DATO', { categoria_i: '', categoria_ii: 'sin dato', categoria_iii: null }),
    ],
  });
  const inviasPorNombre = new Map(inviasMixto.estaciones.map(e => [e.nombre, e]));
  assert.equal(inviasPorNombre.get('CERO REAL').tarifas.find(t => t.categoria === 'I').valor, 1500);
  assert.ok(inviasPorNombre.get('TODO CERO').tarifas.every(t => t.valor === 0));
  assert.ok(inviasPorNombre.get('TODO CERO').avisos.includes('tarifas_todo_cero'));
  const sinDato = inviasPorNombre.get('SIN DATO');
  assert.deepEqual(['I', 'II', 'III'].map(c => sinDato.tarifas.find(t => t.categoria === c).valor),
    [null, null, null]);
  assert.ok(sinDato.avisos.includes('tarifa_sin_valor'));
  assert.ok(!sinDato.avisos.includes('tarifas_todo_cero'));
  assert.equal(inviasMixto.totales.tarifas_sin_valor, 3);
  assert.equal(inviasMixto.totales.tarifas_todo_cero, 1);
});

test('coordenadas inválidas y casetas vacías producen errores explícitos', () => {
  assert.throws(() => haversine({ lat: NaN, lon: -74 }, { lat: 4, lon: -74 }), /Coordenada inválida/);
  assert.throws(() => haversine({ lat: 4 }, { lat: 4, lon: -74 }), /Coordenada inválida/);
  assert.throws(() => haversine({ lat: 91, lon: -74 }, { lat: 4, lon: -74 }), /fuera de rango/);
  assert.throws(() => haversine({ lat: 4, lon: -181 }, { lat: 4, lon: -74 }), /fuera de rango/);
  assert.throws(() => validarCoordenada({ lat: '4', lon: -74 }, 'estación'), /Coordenada inválida/);
  assert.throws(() => agrupar500([{ lat: 4, lon: -74 }, { lat: Infinity, lon: -74 }]), /Coordenada inválida/);
  assert.deepEqual(agrupar500([]), []);
  assert.equal(agrupar500([{ lat: 4, lon: -74 }]).length, 1);

  assert.throws(() => vincular({ ani, invias, osm: { ...osm, casetas: [] } }), /no tiene casetas/);
  const casetaMala = { tipo: 'nodo', id: 1, lat: null, lon: -74, nombre: 'Mala' };
  assert.throws(() => vincular({ ani, invias, osm: { ...osm, casetas: [casetaMala] } }),
    /Coordenada inválida en caseta nodo\/1/);
});

test('instantánea de OpenStreetMap: cifras reales, posiciones y sin contacto', () => {
  assert.deepEqual(osm.totales, {
    casetas: 377, nodos: 368, vias: 9, pasos_electronicos: 1,
    con_nombre: 328, sin_nombre: 49, claves_duplicadas: 93, grupos_500m: 209,
  });
  const casetas = osm.casetas;
  assert.equal(casetas.length, 377);
  assert.equal(casetas.filter(c => c.tipo === 'nodo').length, 368);
  assert.equal(casetas.filter(c => c.tipo === 'via').length, 9);
  assert.equal(casetas.filter(c => c.nombre).length, 328);
  assert.equal(osm.pasos_electronicos.length, 1);
  assert.equal(osm.pasos_electronicos[0].tags.highway, 'toll_gantry');
  assert.equal(new Set(casetas.map(c => c.tipo + '/' + c.id)).size, 377);
  for (const c of [...casetas, ...osm.pasos_electronicos]) {
    assert.ok(c.lat > -5 && c.lat <= 14 && c.lon >= -80 && c.lon <= -64);
    for (const k of Object.keys(c.tags)) assert.match(k, /^(barrier|amenity|highway|name|operator|ref|lanes|covered|payment:cash|payment:colpass|payment:credit_cards|payment:debit_cards|toll:motorcycle|fee|toll)$/);
  }
  const marahuaco = casetas.find(c => c.tipo === 'nodo' && c.id === 60098193);
  assert.equal(marahuaco.nombre, 'Peaje Marahuaco');
  assert.equal(marahuaco.lat, 10.5745457);
  assert.equal(marahuaco.lon, -75.4507194);
  assert.equal(marahuaco.tags['toll:motorcycle'], 'no');
  const santaAna = casetas.find(c => c.tipo === 'via' && c.id === 1227902466);
  assert.equal(santaAna.nombre, 'Peaje Santa Ana');
  // Varias casetas del mismo nombre pueden ser carriles de un solo sitio; no se separan.
  const fusca = casetas.filter(c => clave(c.nombre) === 'FUSCA');
  assert.equal(fusca.length, 5);
  assert.equal(agrupar500(fusca).length, 1);
  const grupos = agrupar500(casetas);
  assert.equal(grupos.length, 209);
  assert.equal(Math.max(...grupos.map(g => g.length)), 8);
});

test('vínculos locales ANI hacia Invías/OSM y de Invías hacia OSM, sin publicar mezcla', () => {
  const informe = vincular({ ani, invias, osm });
  assert.equal(informe.ani.total, 129);
  assert.deepEqual(informe.ani.metodos, {
    invias_ani: 95, invias_otro_admin: 12, invias_duplicado: 2,
    osm_nombre: 11, sin_vinculo: 9,
  });
  assert.equal(informe.ani.metodos.osm_ambiguo || 0, 0);
  assert.equal(Object.values(informe.ani.metodos).reduce((a, b) => a + b, 0), 129);
  // Solo se acepta el nombre único cuyo administrador en Invías también es la ANI.
  assert.equal(informe.ani.vinculos_invias.length, 95);
  for (const v of informe.ani.vinculos_invias) {
    assert.equal(v.administrador_codigo, 2);
    assert.equal(v.clave, v.clave_invias);
    assert.ok(v.lat !== null && v.lon !== null);
  }
  assert.equal(informe.ani.otros_admin.length, 12);
  assert.deepEqual(informe.ani.otros_admin.map(v => v.id).sort((a, b) => Number(a) - Number(b)),
    ['12', '18', '40', '43', '85', '92', '93', '94', '102', '105', '122', '136']);
  assert.ok(informe.ani.otros_admin.find(v => v.id === '12').nombre === 'LOS PATIOS');
  assert.ok(informe.ani.otros_admin.every(v => v.administrador_codigo === 1));
  // SUPIA y SAN PEDRO tienen dos coincidencias oficiales: no se elige una al azar.
  assert.deepEqual(informe.ani.duplicados.map(v => v.id).sort((a, b) => Number(a) - Number(b)), ['36', '82']);
  assert.ok(informe.ani.duplicados.every(v => v.coincidencias === 2));
  assert.equal(informe.ani.vinculos_osm.length, 11);
  for (const v of informe.ani.vinculos_osm) {
    assert.ok(v.dispersion_m <= 500);
    assert.ok(!Object.hasOwn(v, 'distancia_m'));
    assert.ok(v.casetas >= 1);
  }
  assert.equal(informe.ani.sin_vinculo.length, 9);
  assert.ok(informe.ani.sin_vinculo.some(v => v.id === '221' && v.nombre === 'ETD 10+850'));
  assert.ok(informe.ani.sin_vinculo.some(v => v.id === '37' && v.nombre === 'LA PINTADA'));
  assert.ok(informe.ani.sin_vinculo.every(v => !('lat' in v) && !('lon' in v)));

  assert.equal(informe.invias.total, 179);
  assert.deepEqual(informe.invias.metodos, {
    nombre_osm: 135, conflicto_nombre: 23, vecino_sin_nombre: 6, sin_osm_cerca: 15,
  });
  assert.equal(Object.values(informe.invias.metodos).reduce((a, b) => a + b, 0), 179);
  assert.equal(informe.invias.vinculos.length, 135);
  for (const v of informe.invias.vinculos) {
    assert.equal(v.clave, v.clave_osm);
    assert.ok(v.distancia_m <= 2000);
    assert.ok(!Object.hasOwn(v, 'dispersion_m'));
    assert.equal(v.grupos, 1);
  }
  const alvarado = informe.invias.vinculos.find(v => v.nombre === 'ALVARADO');
  assert.deepEqual([alvarado.osm_tipo, alvarado.osm_id, alvarado.distancia_m, alvarado.casetas],
    ['nodo', 541998223, 13.1, 2]);
  const fusca = informe.invias.vinculos.find(v => v.nombre === 'FUSCA');
  assert.deepEqual([fusca.osm_id, fusca.distancia_m, fusca.casetas], [13595972384, 11.4, 5]);
  const caiquero = informe.ani.vinculos_osm.find(v => v.id === '14');
  assert.deepEqual([caiquero.clave, caiquero.osm_id, caiquero.casetas], ['CAIQUERO', 260598010, 2]);
  assert.equal(informe.invias.conflictos.length, 23);
  for (const v of informe.invias.conflictos) {
    assert.notEqual(v.clave, v.clave_osm);
    assert.ok(v.distancia_m <= 500);
    assert.ok(v.nombre_osm);
  }
  const conflictoNombres = new Set(informe.invias.conflictos.map(v => v.nombre));
  for (const n of ['ALTO PINO', 'BOQUERÓN I', 'CAIQUEROS', 'Gambote', 'Los Garzones I', 'Río Frío', 'TUCUNICA']) {
    assert.ok(conflictoNombres.has(n), n);
  }
  assert.deepEqual(informe.invias.vecinos_sin_nombre.map(v => v.nombre).sort(),
    ['ANDES', 'FLANDES', 'PUENTE AMARILLO', 'Río Bogotá', 'SANTA ELENA', 'Sopó']);
  const lejanos = new Set(informe.invias.sin_osm_cerca.map(v => v.nombre));
  for (const n of ['BAZURTO  (MANGA)', 'CAIMANERA', 'GALAPA 02', 'QUIEBRA DE VELEZ', 'Río Blanco', 'SUPÍA']) {
    assert.ok(lejanos.has(n), n);
  }
  assert.equal(informe.invias.sin_osm_cerca.length, 15);
  // El resumen publicable no contiene registros fusionados ni coordenadas de OSM.
  const resumen = JSON.stringify({ ani: informe.ani.metodos, invias: informe.invias.metodos });
  assert.doesNotMatch(resumen, /60098193|Peaje Marahuaco|"lat"|"lon"/);
});
