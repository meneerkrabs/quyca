// Pruebas del emparejamiento entre el Registro Nacional de Turismo (datos.gov.co,
// thwd-ivmp, MinCIT, CC BY-SA 4.0) y los alojamientos de OpenStreetMap (ODbL 1.0).
// Todo es sintético: no se consulta la red ni se usan datos personales reales.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import * as texto from '../scripts/alojamientos/normalizar.mjs';
import * as emparejarLib from '../scripts/alojamientos/emparejar.mjs';
import {
  compararDireccion, distanciaMetros, municipiosIguales, normalizar, normalizarMunicipio,
  nucleoNombre, partirDireccion, repararTexto,
} from '../scripts/alojamientos/normalizar.mjs';
import {
  API_RNT, CAMPOS_FUENTE, COLUMNAS_NO_USADAS, COLUMNAS_PERMITIDAS, COLUMNAS_PROHIBIDAS, SUBCATEGORIAS,
  SUBCATEGORIAS_VIVIENDA, claveSubCategoria, construirConsulta, descargarRnt, documentoRnt, esCodDpto,
  esSubCategoriaAdmitida, esVivienda, normalizarFila, validarCodDpto, verificarConsulta,
} from '../scripts/alojamientos/rnt.mjs';
import {
  COMPATIBILIDAD, RADIO_DUPLICADO, TIPOS_OSM, UMBRAL_UNION, compatibilidadTipo,
  construirInforme, deduplicarOsm, direccionOsm, emparejar, emparejarDocumentos, escribirResultado, puntuar,
  puntuarNombre, registroFuente, registroPublicado, resumenSubCategorias, tiposCompatibles,
} from '../scripts/alojamientos/emparejar.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
// Campos del registro normalizado, escritos a mano como referencia de las pruebas: la
// selección positiva de `registroFuente` y `normalizarFila` deben dar exactamente estas
// claves, en este orden, y ninguna más.
const CAMPOS_FUENTE_ESPERADOS = [
  'rnt', 'codDpto', 'departamento', 'codMun', 'municipio', 'estado', 'tipoRnt', 'nombre', 'categoria',
  'subCategoria', 'direccion', 'habitaciones', 'camas', 'ano', 'periodo',
];
// Identificador de un objeto de OpenStreetMap (nodo, vía o relación).
const RE_ID_OSM = /^[nwr]\d+$/;

function fila(extra = {}) {
  return {
    rnt: '1', codDpto: '63', departamento: 'QUINDIO', codMun: '63001', municipio: 'ARMENIA',
    estado: 'ACTIVO', tipoRnt: 'ESTABLECIMIENTO', nombre: 'HOTEL FICTICIO',
    categoria: 'ESTABLECIMIENTOS DE ALOJAMIENTO TURISTICO', subCategoria: 'HOTEL',
    direccion: '', habitaciones: 20, camas: 30, ano: '2026', periodo: 'DICIEMBRE', ...extra,
  };
}

function objeto(extra = {}) {
  return {
    osm: 'n1', tourism: 'hotel', nombre: 'Hotel Ficticio', calle: null, numero: null, ciudad: null,
    edificio: null, habitaciones: null, area: false, lat: 4.5339, lon: -75.6811, municipio: 'ARMENIA', ...extra,
  };
}

function filaCrudaRnt(extra = {}) {
  return {
    codigo_rnt: '1332', cod_dpto: '63', departamento: 'QUINDIO', cod_mun: '63001', municipio: 'ARMENIA',
    estado_rnt: 'ACTIVO', tipo_rnt: 'ESTABLECIMIENTO',
    razon_social_establecimiento: 'HOTEL BARRANQUEROS SOLEDÃ‰N',
    categoria: 'ESTABLECIMIENTOS DE ALOJAMIENTO TURÃ\u008dSTICO', sub_categoria: 'HOTEL',
    direcci_n_comercial_establecimiento: 'VIA EL EDEN KM 9', habitaciones: '48', camas: '181',
    ano: '2026', periodo: 'DICIEMBRE', ...extra,
  };
}

// Recorre un valor JSON y devuelve cada cadena que tenga forma de identificador de OSM
// y cada clave que solo puede venir del enlace con OSM (`osm` cuenta solo cuando su
// valor es una cadena: `fuentes.osm` del informe es metadato, no identificador).
function idsOsmEn(valor, ruta = '$', hallados = []) {
  if (Array.isArray(valor)) valor.forEach((v, i) => idsOsmEn(v, `${ruta}[${i}]`, hallados));
  else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      if (['union', 'duplicados', 'candidato', 'revisarNombre'].includes(k) && typeof v !== 'number') hallados.push(`${ruta}.${k}`);
      else if (k === 'osm' && typeof v === 'string') hallados.push(`${ruta}.${k}`);
      idsOsmEn(v, `${ruta}.${k}`, hallados);
    }
  } else if (typeof valor === 'string' && RE_ID_OSM.test(valor)) hallados.push(`${ruta}=${valor}`);
  return hallados;
}

test('RNT: lista blanca y lista negra de columnas no personales', () => {
  assert.deepEqual([...COLUMNAS_PERMITIDAS], [
    'codigo_rnt', 'cod_dpto', 'departamento', 'cod_mun', 'municipio', 'estado_rnt', 'tipo_rnt',
    'razon_social_establecimiento', 'categoria', 'sub_categoria',
    'direcci_n_comercial_establecimiento', 'habitaciones', 'camas', 'ano', 'periodo',
  ]);
  for (const columna of ['nit', 'digito_verificaci_n', 'n_m_tel_fono', 'num_celular',
    'correo_establecimiento', 'correo_prestador']) {
    assert.ok(COLUMNAS_PROHIBIDAS.includes(columna), `falta prohibida ${columna}`);
    assert.ok(!COLUMNAS_PERMITIDAS.includes(columna), `${columna} no puede estar permitida`);
  }
  for (const columna of COLUMNAS_NO_USADAS) {
    assert.ok(!COLUMNAS_PERMITIDAS.includes(columna), `${columna} no se usa y no debe pedirse`);
  }
  // Ninguna columna permitida puede traer el nombre del prestador, propietario o
  // representante, ni contacto ni identificaciones. La privacidad depende de esta
  // selección, no de un filtro sobre los nombres.
  for (const columna of COLUMNAS_PERMITIDAS) {
    assert.doesNotMatch(columna, /propietar|prestador|titular|representante|nombre|apellido|correo|email|telefono|celular|c[_e]dula|nit|duen|contacto/i, columna);
  }
  assert.ok(SUBCATEGORIAS.includes('HOTEL') && SUBCATEGORIAS.includes('HOSTAL'));
  assert.ok(!SUBCATEGORIAS.some((s) => /VIVIENDA|APARTAMENTO|CASA/.test(s)));
  // Establecimientos y viviendas son conjuntos disjuntos, también por clave normalizada.
  const clavesAdmitidas = new Set(SUBCATEGORIAS.map(claveSubCategoria));
  for (const v of SUBCATEGORIAS_VIVIENDA) {
    assert.ok(!clavesAdmitidas.has(claveSubCategoria(v)), `la vivienda "${v}" no puede ser establecimiento`);
  }
  assert.equal(new Set([...SUBCATEGORIAS.map(claveSubCategoria)]).size, SUBCATEGORIAS.length);
  assert.equal(new Set([...SUBCATEGORIAS_VIVIENDA.map(claveSubCategoria)]).size, SUBCATEGORIAS_VIVIENDA.length);
});

test('RNT: la consulta generada solo pide columnas permitidas y acota filas', () => {
  const porDefecto = construirConsulta();
  const url = new URL(porDefecto.url);
  assert.equal(url.origin + url.pathname, API_RNT);
  assert.equal(url.searchParams.get('$select'), COLUMNAS_PERMITIDAS.join(','));
  const where = url.searchParams.get('$where');
  assert.match(where, /categoria like 'ESTABLECIMIENTOS DE ALOJAMIENTO%'/);
  assert.match(where, /estado_rnt = 'ACTIVO'/);
  assert.match(where, /sub_categoria in \(/);
  // La consulta pide cada establecimiento admitido, incluida la finca turística, y
  // ninguna subcategoría de vivienda.
  for (const s of SUBCATEGORIAS) assert.ok(where.includes(`'${s}'`), `falta ${s} en $where`);
  for (const v of SUBCATEGORIAS_VIVIENDA) assert.ok(!where.includes(`'${v}'`), `sobra ${v} en $where`);
  assert.equal(url.searchParams.get('$limit'), '1000');
  assert.equal(url.searchParams.get('$offset'), '0');
  assert.equal(url.searchParams.get('$order'), ':id');
  const textoConsulta = decodeURIComponent(porDefecto.url).toLowerCase();
  for (const prohibida of ['nit', 'digito_verificaci_n', 'n_m_tel_fono', 'num_celular',
    'correo_establecimiento', 'correo_prestador', 'telefono', 'celular', 'correo', 'cedula',
    'propietario', 'contacto', 'prestador', 'titular', 'nombre', 'apellido', 'dueno', 'duena', 'representante']) {
    const re = new RegExp(`(?:^|[^a-z0-9_])${prohibida}(?:[^a-z0-9_]|$)`);
    assert.doesNotMatch(textoConsulta, re, `la consulta no debe mencionar ${prohibida}`);
  }
  assert.equal(construirConsulta({ limite: 5000 }).url.includes('%24select='), true);
  assert.throws(() => construirConsulta({ limite: 0 }), /limite/);
  assert.throws(() => construirConsulta({ limite: 5001 }), /limite/);
  assert.throws(() => construirConsulta({ limite: 10.5 }), /limite/);
  assert.throws(() => construirConsulta({ desplazamiento: -1 }), /desplazamiento/);
  const quindio = construirConsulta({ departamento: 'Quindío', limite: 10, desplazamiento: 20 });
  assert.match(new URL(quindio.url).searchParams.get('$where'), /departamento like 'QUINDIO%'/);
  assert.equal(new URL(quindio.url).searchParams.get('$offset'), '20');
  const codigo = construirConsulta({ codDpto: '63', limite: 10 });
  assert.match(new URL(codigo.url).searchParams.get('$where'), /cod_dpto = '63'/);
  assert.throws(() => construirConsulta({ codDpto: '6' }), /codDpto/);
  assert.throws(() => construirConsulta({ departamento: "QUIND' OR 1=1" }), /departamento/);
});

test('RNT: verificarConsulta rechaza columnas prohibidas o inventadas, también de propietarios', () => {
  assert.throws(() => verificarConsulta(`${API_RNT}?$select=codigo_rnt,nit`), /prohibida/);
  assert.throws(() => verificarConsulta(`${API_RNT}?$select=codigo_rnt,correo_prestador`), /prohibida/);
  assert.throws(() => verificarConsulta(`${API_RNT}?$select=codigo_rnt,telefono`), /no permitida/);
  assert.throws(() => verificarConsulta(`${API_RNT}?$select=codigo_rnt&$where=correo_establecimiento like 'a%'`), /correo_establecimiento/);
  assert.throws(() => verificarConsulta(`${API_RNT}?$select=`), /selecciona/);
  // Columnas con el nombre del propietario, prestador o titular: nunca, ni en $select
  // ni en $where.
  for (const columna of ['propietario', 'nombre_prestador', 'razon_social_prestador', 'representante_legal',
    'nombre_titular', 'apellido', 'telefono', 'n_m_tel_fono']) {
    assert.throws(() => verificarConsulta(`${API_RNT}?$select=codigo_rnt,${columna}`), new RegExp(columna), columna);
    assert.throws(() => verificarConsulta(`${API_RNT}?$select=codigo_rnt&$where=${columna} like 'A%'`), /no permitido/, columna);
  }
  assert.throws(() => verificarConsulta(`${API_RNT}?$select=codigo_rnt&$where=nombre_prestador = 'X'`), /no permitido/);
  const bien = verificarConsulta(construirConsulta({ limite: 5 }).url);
  assert.deepEqual(bien.select, [...COLUMNAS_PERMITIDAS]);
});

test('RNT: normaliza filas, repara codificación y excluye viviendas turísticas', () => {
  const limpia = normalizarFila(filaCrudaRnt());
  assert.equal(limpia.nombre, 'HOTEL BARRANQUEROS SOLEDÉN');
  assert.equal(limpia.categoria, 'ESTABLECIMIENTOS DE ALOJAMIENTO TURÍSTICO');
  assert.equal(limpia.subCategoria, 'HOTEL');
  assert.equal(limpia.habitaciones, 48);
  assert.equal(limpia.camas, 181);
  assert.equal(limpia.direccion, 'VIA EL EDEN KM 9');
  assert.equal(esVivienda(limpia), false);
  assert.equal(esVivienda(fila({ categoria: 'VIVIENDAS TURISTICAS' })), true);
  assert.equal(esVivienda(fila({ subCategoria: 'APARTAMENTO TURISTICO' })), true);
  assert.equal(esVivienda(fila({ tipoRnt: 'INMUEBLE' })), true);
  assert.equal(esVivienda(fila({ subCategoria: 'HOSTAL' })), false);
  assert.equal(normalizarFila(filaCrudaRnt({ habitaciones: '', camas: 'x' })).habitaciones, null);
  assert.equal(normalizarFila(filaCrudaRnt({ habitaciones: null })).habitaciones, null);
  // El registro normalizado solo tiene los campos de la fuente que el juego usa.
  assert.deepEqual(Object.keys(limpia), CAMPOS_FUENTE_ESPERADOS);
  assert.deepEqual([...CAMPOS_FUENTE], CAMPOS_FUENTE_ESPERADOS);
});

test('RNT: la finca turística es un establecimiento, no una vivienda; las viviendas se excluyen en cualquier variante', () => {
  const finca = 'FINCA TURISTICA (ALOJAMIENTO RURAL)';
  for (const variante of [finca, 'finca turística (alojamiento rural)', 'FINCA TURISTICA ( ALOJAMIENTO  RURAL )',
    'FINCA TURÃ\u008dSTICA (ALOJAMIENTO RURAL)']) {
    const registro = fila({ subCategoria: variante, nombre: 'FINCA FICTICIA', habitaciones: 5 });
    assert.equal(claveSubCategoria(variante), 'FINCA TURISTICA ALOJAMIENTO RURAL', variante);
    assert.equal(esVivienda(registro), false, `la finca "${variante}" no es vivienda`);
    assert.equal(esSubCategoriaAdmitida(registro), true, `la finca "${variante}" es establecimiento admitido`);
  }
  // Una finca registrada como vivienda turística sigue fuera: manda la categoría.
  assert.equal(esVivienda(fila({ categoria: 'VIVIENDAS TURISTICAS', subCategoria: finca })), true);
  assert.equal(esVivienda(fila({ categoria: 'VIVIENDAS TURÃ\u008dSTICAS' })), true);
  for (const variante of ['APARTAMENTO TURISTICO', 'apartamento turístico', 'CASA TURISTICA', 'casa  turística',
    'OTRO TIPO DE VIVIENDA TURISTICA', 'OTRO TIPO DE VIVIENDA', 'VIVIENDA TURISTICA']) {
    assert.equal(esVivienda(fila({ subCategoria: variante })), true, `"${variante}" es vivienda`);
    assert.equal(esSubCategoriaAdmitida(fila({ subCategoria: variante })), false, `"${variante}" no es admitida`);
  }
  for (const variante of ['INMUEBLE', 'inmueble', ' inmueble ']) {
    assert.equal(esVivienda(fila({ tipoRnt: variante })), true, `"${variante}" es vivienda`);
  }
  assert.equal(esVivienda(fila({ tipoRnt: 'ESTABLECIMIENTO' })), false);
  assert.equal(esVivienda(fila({ subCategoria: '' })), false);
});

test('RNT: descarga paginada con selección explícita y descarte de viviendas', async () => {
  const paginas = [
    [filaCrudaRnt(), filaCrudaRnt({ codigo_rnt: '9', categoria: 'VIVIENDAS TURÃ\u008dSTICAS', sub_categoria: 'APARTAMENTO TURISTICO' })],
    [filaCrudaRnt({ codigo_rnt: '2000', razon_social_establecimiento: 'HOSTAL FICTICIO', sub_categoria: 'HOSTAL' }),
      filaCrudaRnt({ codigo_rnt: '3000', razon_social_establecimiento: 'FINCA FICTICIA', sub_categoria: 'FINCA TURISTICA (ALOJAMIENTO RURAL)' }),
      filaCrudaRnt({ codigo_rnt: '4000', razon_social_establecimiento: 'CABAÑA FICTICIA', sub_categoria: 'CABAÑA' })],
    [],
  ];
  const llamadas = [];
  const buscar = async (url) => {
    llamadas.push(url);
    return { ok: true, status: 200, json: async () => paginas[llamadas.length - 1] ?? [] };
  };
  const resultado = await descargarRnt({ pagina: 2, maximo: 10, buscar });
  assert.equal(llamadas.length, 3);
  assert.equal(new URL(llamadas[0]).searchParams.get('$offset'), '0');
  assert.equal(new URL(llamadas[1]).searchParams.get('$offset'), '2');
  assert.equal(new URL(llamadas[2]).searchParams.get('$offset'), '4');
  for (const url of llamadas) verificarConsulta(url);
  assert.equal(resultado.filasLeidas, 5);
  assert.equal(resultado.excluidas, 1);
  assert.equal(resultado.noAdmitidas, 1);
  // La finca turística pasa; la vivienda y la subcategoría no admitida se quedan fuera.
  assert.deepEqual(resultado.registros.map((r) => r.rnt), ['1332', '2000', '3000']);
  assert.deepEqual(resultado.registros.map((r) => r.subCategoria), ['HOTEL', 'HOSTAL', 'FINCA TURISTICA (ALOJAMIENTO RURAL)']);
  assert.deepEqual(Object.keys(resultado.registros[2]), CAMPOS_FUENTE_ESPERADOS);
  const falsa = async (url) => ({ ok: true, status: 200, json: async () => [filaCrudaRnt({ nit: '900000000' })] });
  await assert.rejects(() => descargarRnt({ pagina: 5, buscar: falsa }), /columna inesperada/);
  const caida = async (url) => ({ ok: false, status: 503, json: async () => [] });
  await assert.rejects(() => descargarRnt({ pagina: 5, buscar: caida }), /503/);
});

test('Privacidad: nunca se piden ni se guardan nombres de propietarios o datos de contacto; el nombre del establecimiento se conserva tal cual', async () => {
  // La selección de columnas es la única protección: no hay detección de nombres.
  assert.equal('pareceNombrePersonal' in texto, false);
  assert.equal(typeof texto.pareceNombrePersonal, 'undefined');
  // Una fila con columnas personales que la fuente no debería devolver detiene la descarga.
  for (const columna of ['propietario', 'nombre_prestador', 'razon_social_prestador', 'correo_prestador', 'num_celular', 'nit']) {
    const conPersonal = async () => ({ ok: true, status: 200, json: async () => [filaCrudaRnt({ [columna]: 'Nombre Falso 300 123 45 67 falso@example.invalid' })] });
    await assert.rejects(() => descargarRnt({ pagina: 5, buscar: conPersonal }), /columna inesperada/, columna);
  }
  // La fila normalizada se arma solo con las columnas permitidas: cualquier otra clave
  // de la fuente se queda fuera, aunque llegue en una respuesta.
  const filaConExtra = normalizarFila(filaCrudaRnt({ propietario: 'Nombre Falso', nombre_prestador: 'Nombre Falso', nit: '900000000' }));
  assert.deepEqual(Object.keys(filaConExtra), CAMPOS_FUENTE_ESPERADOS);
  assert.doesNotMatch(JSON.stringify(filaConExtra), /Nombre Falso|900000000|propietario|prestador/);
  // Tampoco en la entrada directa a `emparejar`: un JSON que traiga campos personales o
  // de OSM no los arrastra al resultado.
  const directa = emparejar([fila({ rnt: '1', nombre: 'HOTEL FICTICIO', nit: '900000000', propietario: 'Nombre Falso', lat: 4.5, tourism: 'hotel' })], []);
  assert.deepEqual(directa.registros[0], { ...fila(), ubicacion: 'municipio', motivo: 'sin_candidato', union: null });
  // El nombre comercial se usa tal como viene, también cuando parece el de una persona:
  // no se filtra, no se marca y no impide la unión.
  const rnt = [fila({ rnt: '1', nombre: 'POSADA DE MARIA CONSUELO', subCategoria: 'HOSTAL', municipio: 'SALENTO' })];
  const osm = [objeto({ osm: 'n80', nombre: 'Posada de María Consuelo', tourism: 'guest_house', municipio: 'SALENTO' })];
  const r = emparejar(rnt, osm);
  assert.equal(r.registros[0].nombre, 'POSADA DE MARIA CONSUELO');
  assert.equal(r.registros[0].ubicacion, 'union');
  assert.equal(r.registros[0].union.osm, 'n80');
  assert.equal('revisarNombre' in r.registros[0], false);
  assert.equal(r.osm[0].nombre, 'Posada de María Consuelo');
  assert.doesNotMatch(JSON.stringify(r.informe), /revisarNombre/i);
});

test('Texto: mojibake, tildes y nombres comerciales', () => {
  assert.equal(repararTexto('HOTEL BARRANQUEROS SOLEDÃ‰N'), 'HOTEL BARRANQUEROS SOLEDÉN');
  assert.equal(repararTexto('TURÃ\u008dSTICO'), 'TURÍSTICO');
  assert.equal(repararTexto('LA VICTORIA â€“ GUADUALES'), 'LA VICTORIA – GUADUALES');
  assert.equal(repararTexto('Cabaña Sol y Luna'), 'Cabaña Sol y Luna');
  assert.equal(normalizar('Cabaña Sol y Luna'), 'CABANA SOL Y LUNA');
  assert.equal(normalizarMunicipio('Bogotá D.C.'), 'BOGOTA');
  assert.equal(normalizarMunicipio('Cartagena de Indias'), 'CARTAGENA');
  assert.deepEqual(nucleoNombre('HOTEL SAN FRANCISCO DEL EJE CAFETERO S.A.S.'), ['SAN', 'FRANCISCO', 'EJE']);
  assert.deepEqual(nucleoNombre('Hotel El Faro', new Set(['SALENTO'])), ['FARO']);
  assert.equal(puntuarNombre('HOTEL TEQUENDAMA', 'Hotel Tequendama'), 1);
  assert.equal(puntuarNombre('HOTEL TEQUENDAMA', 'Hotel Tequendama Bogotá'), 0.75);
  assert.equal(puntuarNombre('HOTEL TEQUENDAMA', 'HOSTAL TEQUENDAMA'), 0.85);
  assert.equal(puntuarNombre('HOTEL SOL LUNA', 'HOTEL LUNA SOL'), 0.85);
  assert.equal(puntuarNombre('HOTEL SOL', 'HOSTAL LUNA'), 0);
  assert.equal(puntuarNombre('', 'HOTEL LUNA'), 0);
  // La clave de subcategoría quita tildes, paréntesis y espacios dobles.
  assert.equal(claveSubCategoria('Finca Turística  (Alojamiento Rural)'), 'FINCA TURISTICA ALOJAMIENTO RURAL');
  assert.equal(claveSubCategoria('FINCA TURÃ\u008dSTICA (ALOJAMIENTO RURAL)'), 'FINCA TURISTICA ALOJAMIENTO RURAL');
  assert.equal(claveSubCategoria('OTRO TIPO DE VIVIENDA TURISTICA'), 'OTRO TIPO DE VIVIENDA TURISTICA');
});

test('Municipios y direcciones: variantes oficiales y ruido de nomenclatura', () => {
  assert.equal(municipiosIguales('Bogotá D.C.', 'BOGOTA'), true);
  assert.equal(municipiosIguales('Cartagena de Indias', 'CARTAGENA'), true);
  assert.equal(municipiosIguales('Medellín', 'MEDELLIN'), true);
  assert.equal(municipiosIguales('San Andrés', 'SAN ANDRES'), true);
  assert.equal(municipiosIguales('Santiago de Cali', 'Cali'), true);
  assert.equal(municipiosIguales('San Juan de Pasto', 'Pasto'), true);
  assert.equal(municipiosIguales('Santa Marta', 'SANTA MARTA'), true);
  assert.equal(municipiosIguales('Santa Fe de Antioquia', 'Medellín'), false);
  assert.equal(municipiosIguales('Tulcán', 'Ipiales'), false);
  assert.equal(municipiosIguales('', 'ARMENIA'), false);
  const calle = partirDireccion('CALLE 26 # 13-19');
  assert.equal(calle.via, 'CL');
  assert.equal(calle.n1, '26');
  assert.equal(calle.n2, '13');
  assert.equal(calle.n3, '19');
  const km = partirDireccion('VIA EL EDEN KM 9');
  assert.equal(km.via, 'KM');
  assert.equal(km.n1, '9');
  assert.equal(partirDireccion('SIN NUMERO'), null);
  assert.equal(compararDireccion('CALLE 26 # 13-19', 'CALLE 26 13 19'), 0.95);
  assert.equal(compararDireccion('CALLE 26 # 13-19', 'Carrera 26 # 13-19'), 0.35);
  assert.equal(compararDireccion('CL 26 13 19', 'CL 26 15 20'), 0.5);
  assert.equal(compararDireccion('CL 26 13 19', 'CL 7 13 19'), 0.15);
  assert.equal(compararDireccion('VIA EL EDEN KM 9', 'KM 9 VIA EL EDEN'), 0.95);
  assert.equal(compararDireccion('SIN NUMERO', 'CL 1 2'), null);
  assert.equal(direccionOsm(objeto({ calle: 'Calle 26', numero: '13-19' })), 'Calle 26 13-19');
  assert.equal(direccionOsm(objeto()), '');
  assert.ok(distanciaMetros({ lat: 4.5339, lon: -75.6811 }, { lat: 4.5339, lon: -75.6811 }) === 0);
  assert.ok(distanciaMetros({ lat: 4.5339, lon: -75.6811 }, { lat: 4.5349, lon: -75.6811 }) > 100);
});

test('Compatibilidad: todas las subcategorías tienen clave normalizada y solo tipos de OSM admitidos', () => {
  // La tabla cubre exactamente las subcategorías admitidas, con la clave normalizada.
  assert.deepEqual(Object.keys(COMPATIBILIDAD), [...SUBCATEGORIAS.map(claveSubCategoria)].sort());
  for (const s of SUBCATEGORIAS) {
    const tipos = tiposCompatibles(s);
    assert.ok(Array.isArray(tipos) && tipos.length >= 1, `${s} sin tipos compatibles`);
    assert.ok(tipos.every((t) => TIPOS_OSM.includes(t)), `${s} lista un tipo que no entra al emparejamiento`);
    assert.ok(!tipos.includes('apartment') && !tipos.includes('motel'), `${s} no puede ser vivienda ni motel`);
    // La misma tabla para cualquier escritura de la subcategoría.
    assert.deepEqual(tiposCompatibles(claveSubCategoria(s)), tipos, s);
    assert.deepEqual(tiposCompatibles(s.toLowerCase()), tipos, s);
    for (const t of tipos) {
      assert.equal(compatibilidadTipo(s, t), 1, `${s} con ${t}`);
      assert.equal(compatibilidadTipo(`  ${s.toLowerCase()}  `, t), 1, `${s} con ${t}`);
    }
    const incompatible = TIPOS_OSM.find((t) => !tipos.includes(t));
    assert.ok(incompatible, `${s} debe tener algún tipo incompatible para probar el tope`);
    assert.equal(compatibilidadTipo(s, incompatible), 0, `${s} con ${incompatible}`);
  }
  // Subcategorías que no son establecimientos admitidos no tienen compatibilidad.
  for (const fuera of [...SUBCATEGORIAS_VIVIENDA, 'POSADA', 'MOTEL', '']) {
    assert.equal(tiposCompatibles(fuera), null, fuera);
    assert.equal(compatibilidadTipo(fuera, 'hotel'), 0, fuera);
  }
  // La finca cafetera, el caso que fallaba por los paréntesis de la clave.
  assert.deepEqual(tiposCompatibles('FINCA TURISTICA (ALOJAMIENTO RURAL)'), ['guest_house', 'chalet', 'camp_site', 'hotel']);
  assert.equal(compatibilidadTipo('FINCA TURISTICA (ALOJAMIENTO RURAL)', 'guest_house'), 1);
  assert.equal(compatibilidadTipo('FINCA TURÃ\u008dSTICA (ALOJAMIENTO RURAL)', 'chalet'), 1);
  assert.equal(compatibilidadTipo('FINCA TURISTICA (ALOJAMIENTO RURAL)', 'hostel'), 0);
});

test('Emparejar: cada subcategoría se une con cada uno de sus tipos compatibles y no con uno incompatible', () => {
  // Un nombre y un lugar distintos por pareja subcategoría-tipo, para que ni el
  // emparejamiento por nombre ni la fusión de duplicados mezcle las parejas.
  const rnt = [];
  const osm = [];
  let k = 1;
  for (const s of SUBCATEGORIAS) {
    for (const t of tiposCompatibles(s)) {
      const nombre = `ALOJAMIENTO FICTICIO ${k}`;
      rnt.push(fila({ rnt: String(k), nombre, subCategoria: s, municipio: 'SALENTO', habitaciones: 8 }));
      osm.push(objeto({ osm: `n${k}`, nombre, tourism: t, municipio: 'SALENTO', lat: 4.6 + k * 0.01, lon: -75.67 }));
      k += 1;
    }
  }
  const r = emparejar(rnt, osm);
  assert.equal(r.registros.length, rnt.length);
  assert.equal(r.totales.excluidasViviendas, 0);
  for (const reg of r.registros) {
    assert.equal(reg.ubicacion, 'union', `${reg.subCategoria} debería unirse con su tipo compatible`);
    assert.equal(reg.union.osm, `n${reg.rnt}`, reg.subCategoria);
    assert.equal(reg.union.confianza, 1, reg.subCategoria);
    assert.equal(reg.union.metodo, 'nombre+tipo', reg.subCategoria);
  }
  assert.equal(r.informe.totales.conUnion, rnt.length);
  assert.equal(r.informe.subCategorias.reduce((s, c) => s + c.conUnion, 0), rnt.length);
  for (const c of r.informe.subCategorias) assert.equal(c.porcentajeUbicado, 100, c.subCategoria);
  // Con un tipo incompatible, el mismo nombre no da unión aunque la confianza del
  // nombre sea perfecta: se queda en la lista del municipio.
  const ajenos = [];
  let j = 5000;
  for (const s of SUBCATEGORIAS) {
    const t = TIPOS_OSM.find((x) => !tiposCompatibles(s).includes(x));
    const nombre = `ALOJAMIENTO AJENO ${j}`;
    ajenos.push({ s, t, reg: fila({ rnt: String(j), nombre, subCategoria: s, municipio: 'SALENTO' }), obj: objeto({ osm: `n${j}`, nombre, tourism: t, municipio: 'SALENTO', lat: 4.0 + (j - 5000) * 0.01, lon: -75.6 }) });
    j += 1;
  }
  const ri = emparejar(ajenos.map((c) => c.reg), ajenos.map((c) => c.obj));
  assert.equal(ri.informe.totales.conUnion, 0);
  for (const c of ajenos) {
    const reg = ri.registros.find((x) => x.nombre === c.reg.nombre);
    assert.equal(reg.ubicacion, 'municipio', `${c.s} no se une con ${c.t}`);
    assert.equal(reg.motivo, 'tipo_incompatible', `${c.s} con ${c.t}`);
    assert.equal(reg.union, null);
    assert.ok(reg.candidato.confianza <= 0.65, `${c.s} con ${c.t}`);
    assert.deepEqual(idsOsmEn(registroPublicado(reg)), []);
  }
  // Finca cafetera a sintética: posada rural en OSM (guest_house), nombre con palabras genéricas.
  const finca = emparejar(
    [fila({ rnt: '1', nombre: 'FINCA CAFETERA EL MIRADOR', subCategoria: 'FINCA TURISTICA (ALOJAMIENTO RURAL)', municipio: 'SALENTO', direccion: 'VEREDA EL ROBLE' })],
    [objeto({ osm: 'w900', nombre: 'Finca El Mirador', tourism: 'guest_house', municipio: 'SALENTO' })],
  );
  assert.equal(finca.registros[0].ubicacion, 'union');
  assert.equal(finca.registros[0].union.osm, 'w900');
  assert.equal(finca.registros[0].union.metodo, 'nombre+tipo');
  assert.ok(finca.registros[0].union.confianza >= UMBRAL_UNION);
});

test('Emparejar: unión confiable por nombre, dirección y tipo', () => {
  const rnt = [fila({ nombre: 'HOTEL TEQUENDAMA', municipio: 'Bogotá D.C.', direccion: 'Calle 26 # 13-19' })];
  const osm = [objeto({ osm: 'w500', nombre: 'Hotel Tequendama', calle: 'Calle 26', numero: '13-19', municipio: 'BOGOTA', tourism: 'hotel' })];
  const r = emparejar(rnt, osm);
  assert.equal(r.registros.length, 1);
  const reg = r.registros[0];
  assert.equal(reg.ubicacion, 'union');
  assert.equal(reg.union.osm, 'w500');
  assert.equal(reg.union.metodo, 'nombre+direccion+tipo');
  assert.ok(reg.union.confianza >= 0.95);
  assert.equal(reg.motivo, null);
  assert.equal(r.totales.excluidasViviendas, 0);
});

test('Emparejar: sin dirección también une; municipio distinto no es candidato', () => {
  const rnt = [
    fila({ rnt: '1', nombre: 'HOTEL EL FARO', municipio: 'SALENTO', direccion: '' }),
    fila({ rnt: '2', nombre: 'HOTEL LEJANO', municipio: 'SALENTO', direccion: '' }),
  ];
  const osm = [
    objeto({ osm: 'n7', nombre: 'Hotel El Faro', municipio: 'SALENTO', tourism: 'hotel' }),
    objeto({ osm: 'n8', nombre: 'HOTEL LEJANO', municipio: 'ARMENIA', tourism: 'hotel' }),
  ];
  const r = emparejar(rnt, osm);
  const [faro, lejano] = r.registros;
  assert.equal(faro.ubicacion, 'union');
  assert.equal(faro.union.osm, 'n7');
  assert.equal(faro.union.confianza, 1);
  assert.equal(faro.union.metodo, 'nombre+tipo');
  assert.equal(lejano.ubicacion, 'municipio');
  assert.equal(lejano.motivo, 'sin_candidato');
  assert.equal(lejano.union, null);
  assert.equal('lat' in lejano, false);
  assert.equal('lon' in lejano, false);
  assert.equal(puntuar(fila({ municipio: 'SALENTO' }), objeto({ municipio: 'ARMENIA' })), null);
});

test('Emparejar: dos candidatos con el mismo puntaje quedan ambiguos y van a la lista del municipio', () => {
  const rnt = [fila({ rnt: '1', nombre: 'HOTEL CUMBRE VERDE', municipio: 'SALENTO', direccion: '' })];
  const osm = [
    objeto({ osm: 'n10', nombre: 'HOTEL CUMBRE', municipio: 'SALENTO', tourism: 'hotel', lat: 4.6339, lon: -75.5711 }),
    objeto({ osm: 'n11', nombre: 'HOTEL VERDE', municipio: 'SALENTO', tourism: 'hotel', lat: 4.6439, lon: -75.5711 }),
  ];
  const r = emparejar(rnt, osm);
  const reg = r.registros[0];
  assert.equal(reg.ubicacion, 'municipio');
  assert.equal(reg.motivo, 'empate');
  assert.equal(reg.union, null);
  assert.deepEqual([...reg.ambiguos].sort(), ['n10', 'n11']);
  assert.equal(r.informe.totales.ambiguos, 1);
  assert.equal(r.informe.totales.conUnion, 0);
  assert.equal(registroPublicado(reg).ambiguos, 2);
  assert.deepEqual(idsOsmEn(registroPublicado(reg)), []);
});

test('Emparejar: duplicados de OSM cerca con el mismo nombre se funden en uno', () => {
  const rnt = [fila({ rnt: '1', nombre: 'HOTEL DUPLICADO', municipio: 'ARMENIA', direccion: '' })];
  const osm = [
    objeto({ osm: 'n10', nombre: 'HOTEL DUPLICADO', municipio: 'ARMENIA', tourism: 'hotel', lat: 4.5339, lon: -75.6811 }),
    objeto({ osm: 'w11', nombre: 'HOTEL DUPLICADO', municipio: 'ARMENIA', tourism: 'hotel', lat: 4.5340, lon: -75.6812, edificio: 'hotel', habitaciones: 30 }),
  ];
  const dedup = deduplicarOsm(osm);
  assert.equal(dedup.length, 1);
  assert.equal(dedup[0].osm, 'w11');
  assert.deepEqual(dedup[0].duplicados, ['n10']);
  const r = emparejar(rnt, osm);
  assert.equal(r.registros[0].ubicacion, 'union');
  assert.equal(r.registros[0].union.osm, 'w11');
  assert.deepEqual(r.registros[0].duplicados, ['n10']);
  assert.equal(r.osm.length, 1);
  assert.equal(r.informe.totales.osmDuplicados, 1);
  assert.deepEqual(idsOsmEn(registroPublicado(r.registros[0])), []);
  const lejos = [
    objeto({ osm: 'n20', nombre: 'HOTEL DUPLICADO', municipio: 'ARMENIA', lat: 4.5339, lon: -75.6811 }),
    objeto({ osm: 'n21', nombre: 'HOTEL DUPLICADO', municipio: 'ARMENIA', lat: 4.5439, lon: -75.6811 }),
  ];
  assert.ok(distanciaMetros(lejos[0], lejos[1]) > RADIO_DUPLICADO);
  assert.equal(deduplicarOsm(lejos).length, 2);
});

test('Emparejar: viviendas turísticas fuera en RNT y en OSM; los moteles van aparte', () => {
  const rnt = [
    fila({ rnt: '1', nombre: 'APTO MARIA CONSUELO', categoria: 'VIVIENDAS TURISTICAS', subCategoria: 'APARTAMENTO TURISTICO', tipoRnt: 'INMUEBLE' }),
    fila({ rnt: '2', nombre: 'CASA TURISTICA FICTICIA', subCategoria: 'CASA TURISTICA' }),
    fila({ rnt: '3', nombre: 'HOTEL VALIDO' }),
  ];
  const osm = [
    objeto({ osm: 'n30', nombre: 'APTO MARIA CONSUELO', tourism: 'apartment' }),
    objeto({ osm: 'n31', nombre: 'MOTEL FICTICIO', tourism: 'motel' }),
    objeto({ osm: 'n32', nombre: 'HOTEL VALIDO', tourism: 'hotel' }),
  ];
  const r = emparejar(rnt, osm);
  assert.equal(r.registros.length, 1);
  assert.equal(r.registros[0].rnt, '3');
  assert.equal(r.totales.excluidasViviendas, 2);
  assert.deepEqual(r.totales.excluidosOsm, { apartment: 1, motel: 1 });
  assert.deepEqual(r.osm.map((o) => o.osm), ['n32']);
  assert.deepEqual(r.osm.map((o) => o.tourism), ['hotel']);
  assert.ok(TIPOS_OSM.every((t) => !['apartment', 'motel'].includes(t)));
  // Una vivienda de OSM nunca se une aunque el nombre coincida con un registro válido.
  const viviendas = emparejar(
    [fila({ rnt: '4', nombre: 'HOTEL VALIDO' })],
    [objeto({ osm: 'n33', nombre: 'HOTEL VALIDO', tourism: 'apartment' })],
  );
  assert.equal(viviendas.registros[0].ubicacion, 'municipio');
  assert.equal(viviendas.registros[0].motivo, 'sin_candidato');
  assert.equal(viviendas.registros[0].union, null);
  assert.deepEqual(viviendas.totales.excluidosOsm, { apartment: 1, motel: 0 });
});

test('Emparejar: un JSON de entrada directo exige subcategoría admitida, además del filtro de viviendas', () => {
  // `descargarRnt` ya descartaba las subcategorías no admitidas; un documento dado
  // directamente a `emparejar` las dejaba pasar y entraban a la lista del municipio.
  const rnt = [
    fila({ rnt: '1', nombre: 'HOTEL ADMITIDO', subCategoria: 'HOTEL' }),
    fila({ rnt: '2', nombre: 'CABANA NO ADMITIDA', subCategoria: 'CABAÑA' }),
    fila({ rnt: '3', nombre: 'POSADA NO ADMITIDA', subCategoria: 'POSADA' }),
    fila({ rnt: '4', nombre: 'MOTEL NO ADMITIDO', subCategoria: 'MOTEL' }),
    fila({ rnt: '5', nombre: 'APTO VIVIENDA', subCategoria: 'APARTAMENTO TURISTICO' }),
    fila({ rnt: '6', nombre: 'SIN SUBCATEGORIA', subCategoria: '' }),
    fila({ rnt: '7', nombre: 'FINCA ADMITIDA', subCategoria: 'FINCA TURISTICA (ALOJAMIENTO RURAL)' }),
    fila({ rnt: '8', nombre: 'HOSTAL OTRA GRAFIA', subCategoria: 'hostal  ' }),
  ];
  const osm = [
    objeto({ osm: 'n1', nombre: 'HOTEL ADMITIDO', tourism: 'hotel' }),
    objeto({ osm: 'n2', nombre: 'CABANA NO ADMITIDA', tourism: 'chalet' }),
    objeto({ osm: 'n3', nombre: 'POSADA NO ADMITIDA', tourism: 'guest_house' }),
    objeto({ osm: 'n4', nombre: 'MOTEL NO ADMITIDO', tourism: 'motel' }),
    objeto({ osm: 'n7', nombre: 'FINCA ADMITIDA', tourism: 'guest_house' }),
  ];
  const r = emparejar(rnt, osm);
  assert.deepEqual(r.registros.map((x) => x.rnt), ['1', '7', '8']);
  assert.equal(r.totales.excluidasViviendas, 1);
  assert.equal(r.totales.noAdmitidas, 4);
  assert.equal(r.informe.totales.rnt, 3);
  assert.equal(r.informe.totales.excluidasViviendas, 1);
  assert.equal(r.informe.totales.noAdmitidas, 4);
  assert.equal(r.informe.subCategorias.reduce((s, c) => s + c.rnt, 0), 3);
  for (const x of r.registros) assert.equal(esSubCategoriaAdmitida(x), true, x.subCategoria);
  // Los no admitidos no se unen aunque OSM tenga el mismo nombre en un tipo compatible.
  assert.equal(r.registros.find((x) => x.rnt === '1').ubicacion, 'union');
  assert.equal(r.osm.find((o) => o.osm === 'n2').conUnion, false);
  assert.equal(r.osm.find((o) => o.osm === 'n3').conUnion, false);
  // Una vivienda que además no es admitida cuenta una sola vez, como vivienda.
  const ambos = emparejar([fila({ rnt: '1', nombre: 'CASA FICTICIA', categoria: 'VIVIENDAS TURISTICAS', subCategoria: 'CASA TURISTICA' })], []);
  assert.equal(ambos.totales.excluidasViviendas, 1);
  assert.equal(ambos.totales.noAdmitidas, 0);
  // Lo mismo por la entrada de documentos: el no admitido no llega al resultado publicable.
  const documentos = emparejarDocumentos(
    { registros: [fila({ rnt: '1', nombre: 'HOTEL ADMITIDO' }), fila({ rnt: '2', nombre: 'CABANA NO ADMITIDA', subCategoria: 'CABAÑA' })] },
    { objetos: [] },
  );
  assert.deepEqual(documentos.registros.map((x) => x.rnt), ['1']);
  assert.equal(documentos.informe.totales.noAdmitidas, 1);
});

test('Emparejar: tipo incompatible o dirección contradictoria no dan unión', () => {
  const rnt = [
    fila({ rnt: '1', nombre: 'HOTEL CONFUSION', subCategoria: 'HOSTAL', direccion: 'Carrera 10 # 20-30' }),
    fila({ rnt: '2', nombre: 'HOTEL X', subCategoria: 'HOTEL', direccion: 'Calle 10 # 20-30' }),
  ];
  const osm = [
    objeto({ osm: 'n40', nombre: 'HOTEL CONFUSION', tourism: 'hotel', calle: 'Carrera 10', numero: '20-30' }),
    objeto({ osm: 'n41', nombre: 'HOTEL X', tourism: 'hotel', calle: 'Carrera 90', numero: '50-60' }),
  ];
  const r = emparejar(rnt, osm);
  const [confusion, equis] = r.registros;
  assert.equal(compatibilidadTipo('HOSTAL', 'hotel'), 0);
  assert.equal(compatibilidadTipo('HOTEL', 'hotel'), 1);
  assert.equal(confusion.ubicacion, 'municipio');
  assert.equal(confusion.motivo, 'tipo_incompatible');
  assert.equal(confusion.union, null);
  assert.equal(confusion.candidato.confianza <= 0.65, true);
  assert.equal(equis.ubicacion, 'municipio');
  assert.equal(equis.motivo, 'baja_confianza');
  assert.equal(equis.union, null);
  assert.ok(equis.candidato.confianza <= 0.65);
  // En la salida publicada el candidato es solo su confianza, sin identificador.
  assert.equal(registroPublicado(confusion).candidatoConfianza, confusion.candidato.confianza);
  assert.deepEqual(idsOsmEn(registroPublicado(confusion)), []);
});

test('Emparejar: sin candidatos va a la lista del municipio y conserva el nombre de la fuente sin marcarlo', () => {
  const rnt = [
    fila({ rnt: '1', nombre: 'MARIA CONSUELO', municipio: 'ARMENIA' }),
    fila({ rnt: '2', nombre: 'HOTEL BARRANQUEROS', municipio: 'SALENTO' }),
  ];
  const r = emparejar(rnt, []);
  assert.equal(r.registros.length, 2);
  assert.equal(r.registros[0].nombre, 'MARIA CONSUELO');
  assert.equal('revisarNombre' in r.registros[0], false);
  assert.equal(r.registros[0].ubicacion, 'municipio');
  assert.equal(r.registros[0].motivo, 'sin_candidato');
  assert.equal(r.registros[0].union, null);
  assert.equal(r.registros[1].nombre, 'HOTEL BARRANQUEROS');
  assert.equal('revisarNombre' in r.registros[1], false);
  assert.equal(r.registros[1].municipio, 'SALENTO');
  assert.doesNotMatch(JSON.stringify(r.informe), /revisarNombre/);
  assert.equal(r.informe.totales.revisarNombre, undefined);
  const osm = [objeto({ osm: 'n50', nombre: 'ALBERTO', tourism: 'hotel' })];
  const r2 = emparejar([], osm);
  assert.equal(r2.osm[0].nombre, 'ALBERTO');
  assert.equal('revisarNombre' in r2.osm[0], false);
});

test('Emparejar: el nombre del municipio o del departamento no crea uniones falsas', () => {
  assert.equal(puntuarNombre('HOTEL SANTA MARIA FILANDIA', 'Filandia Hotel', new Set(['FILANDIA'])), 0);
  assert.equal(puntuarNombre('GUADUALES DEL CAFE AP 16B', 'Hotel Campestre Café Café', new Set(['MONTENEGRO'])), 0);
  assert.equal(puntuarNombre('HOTEL PARAISO', 'Hotel Campestre Café Café'), 0);
  const rnt = [
    fila({ rnt: '1', nombre: 'HOTEL SANTA MARIA FILANDIA', municipio: 'FILANDIA', departamento: 'QUINDIO', direccion: '' }),
    fila({ rnt: '2', nombre: 'HOTEL SAN FERNANDO ARMENIA QUINDIO', municipio: 'ARMENIA', departamento: 'QUINDIO', direccion: '' }),
  ];
  const osm = [
    objeto({ osm: 'n70', nombre: 'Filandia Hotel', municipio: 'FILANDIA', tourism: 'hotel' }),
    objeto({ osm: 'n71', nombre: 'San Fernando', municipio: 'ARMENIA', tourism: 'hotel' }),
  ];
  const r = emparejar(rnt, osm);
  const [filandia, fernando] = r.registros;
  assert.equal(filandia.ubicacion, 'municipio');
  assert.equal(filandia.motivo, 'sin_candidato');
  assert.equal(filandia.union, null);
  assert.equal(fernando.ubicacion, 'union');
  assert.equal(fernando.union.osm, 'n71');
  assert.equal(fernando.union.metodo, 'nombre+tipo');
});

test('Informe: porcentajes por departamento y sumas consistentes', () => {
  const rnt = [
    fila({ rnt: '1', codDpto: '63', departamento: 'QUINDIO', municipio: 'ARMENIA', nombre: 'HOTEL UNO', direccion: 'Calle 1 # 2-3' }),
    fila({ rnt: '2', codDpto: '63', departamento: 'QUINDIO', municipio: 'ARMENIA', nombre: 'HOTEL DOS' }),
    fila({ rnt: '3', codDpto: '63', departamento: 'QUINDIO', municipio: 'SALENTO', nombre: 'HOTEL TRES' }),
    fila({ rnt: '4', codDpto: '47', departamento: 'MAGDALENA', municipio: 'SANTA MARTA', nombre: 'HOTEL CUATRO' }),
    fila({ rnt: '5', codDpto: '47', departamento: 'MAGDALENA', municipio: 'SANTA MARTA', nombre: 'HOTEL CINCO', categoria: 'VIVIENDAS TURISTICAS' }),
  ];
  const osm = [
    objeto({ osm: 'n60', nombre: 'HOTEL UNO', municipio: 'ARMENIA', calle: 'Calle 1', numero: '2-3' }),
    objeto({ osm: 'n61', nombre: 'HOTEL TRES', municipio: 'SALENTO' }),
  ];
  const r = emparejar(rnt, osm);
  const informe = construirInforme(r);
  assert.equal(informe.fuentes.rnt.licencia, 'CC BY-SA 4.0');
  assert.equal(informe.fuentes.osm.licencia, 'ODbL 1.0');
  assert.equal(informe.totales.rnt, 4);
  assert.equal(informe.totales.excluidasViviendas, 1);
  assert.equal(informe.totales.noAdmitidas, 0);
  assert.equal(informe.totales.conUnion, 2);
  assert.equal(informe.totales.soloMunicipio, 2);
  assert.equal(informe.totales.conUnion + informe.totales.soloMunicipio, informe.totales.rnt);
  const quindio = informe.departamentos.find((d) => d.codDpto === '63');
  const magdalena = informe.departamentos.find((d) => d.codDpto === '47');
  assert.equal(quindio.rnt, 3);
  assert.equal(quindio.conUnion, 2);
  assert.equal(quindio.porcentajeUbicado, 66.7);
  assert.equal(magdalena.rnt, 1);
  assert.equal(magdalena.conUnion, 0);
  assert.equal(magdalena.porcentajeUbicado, 0);
  assert.equal(informe.departamentos.reduce((s, d) => s + d.rnt, 0), informe.totales.rnt);
  for (const d of informe.departamentos) {
    assert.ok(d.conUnion + d.soloMunicipio === d.rnt);
    assert.ok(d.ambiguos <= d.soloMunicipio);
  }
  assert.equal(informe.totales.osmObjetos, 2);
  // Agregado por subcategoría: cubre todas las admitidas y suma lo mismo que el total.
  assert.deepEqual(informe.subCategorias.map((c) => c.subCategoria), [...SUBCATEGORIAS].sort((a, b) => a.localeCompare(b)));
  assert.equal(informe.subCategorias.reduce((s, c) => s + c.rnt, 0), informe.totales.rnt);
  assert.equal(informe.subCategorias.reduce((s, c) => s + c.conUnion, 0), informe.totales.conUnion);
  const hotel = informe.subCategorias.find((c) => c.subCategoria === 'HOTEL');
  assert.deepEqual(hotel, { subCategoria: 'HOTEL', rnt: 4, conUnion: 2, porcentajeUbicado: 50 });
  const glamping = informe.subCategorias.find((c) => c.subCategoria === 'GLAMPING');
  assert.deepEqual(glamping, { subCategoria: 'GLAMPING', rnt: 0, conUnion: 0, porcentajeUbicado: 0 });
  // El informe son solo agregados: ningún identificador de OSM ni de registro.
  assert.deepEqual(idsOsmEn(informe), []);
  assert.doesNotMatch(JSON.stringify(informe), /"rnt":"\d+"|HOTEL UNO|revisarNombre/);
  // Una subcategoría escrita con otra grafía cuenta en su clave normalizada.
  const resumen = resumenSubCategorias([fila({ subCategoria: 'finca turística (alojamiento rural)', ubicacion: 'union', union: { osm: 'n1', confianza: 1, metodo: 'x' } })]);
  const finca = resumen.find((c) => c.subCategoria === 'FINCA TURISTICA (ALOJAMIENTO RURAL)');
  assert.deepEqual(finca, { subCategoria: 'FINCA TURISTICA (ALOJAMIENTO RURAL)', rnt: 1, conUnion: 1, porcentajeUbicado: 100 });
});

test('Salida: archivos separados por licencia y sin identificadores de OSM en el archivo CC BY-SA', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'alojamientos-'));
  try {
    const documentoRnt = {
      bron: 'https://www.datos.gov.co/d/thwd-ivmp', licentie: 'CC BY-SA 4.0', fuente: 'https://www.datos.gov.co/d/thwd-ivmp',
      fecha: '2026-12-23', registros: [
        fila({ rnt: '1', nombre: 'HOTEL TEQUENDAMA', municipio: 'ARMENIA', direccion: 'Calle 26 # 13-19' }),
        fila({ rnt: '2', nombre: 'HOTEL SIN MAPA', municipio: 'ARMENIA' }),
        // Un registro viejo que trae un enlace de una corrida anterior, y campos que
        // nunca pueden pasar al archivo: personales o de la capa de OpenStreetMap.
        fila({ rnt: '3', nombre: 'HOTEL VIEJO', municipio: 'ARMENIA', ubicacion: 'union', union: { osm: 'n999', confianza: 1, metodo: 'nombre' }, duplicados: ['n998'], ambiguos: ['n997'], candidato: { osm: 'n996', confianza: 0.5 }, nit: '900000000', propietario: 'Nombre Falso', tourism: 'hotel', calle: 'Calle 26', lat: 4.5, lon: -75.6, conUnion: true }),
      ],
    };
    const documentoOsm = {
      bron: 'https://www.openstreetmap.org', licentie: 'ODbL 1.0', fuente: 'https://www.openstreetmap.org', fecha: '2026-12-30',
      objetos: [objeto({ osm: 'w500', nombre: 'HOTEL TEQUENDAMA', tourism: 'hotel', calle: 'Calle 26', numero: '13-19' })],
    };
    const resultado = emparejarDocumentos(documentoRnt, documentoOsm);
    // El enlace existe en memoria, con identificador, confianza y método.
    const unidoMemoria = resultado.registros.find((r) => r.rnt === '1');
    assert.equal(unidoMemoria.union.osm, 'w500');
    assert.deepEqual(Object.keys(unidoMemoria.union).sort(), ['confianza', 'metodo', 'osm']);
    assert.equal(resultado.osm.find((o) => o.osm === 'w500').conUnion, true);
    const archivos = escribirResultado(carpeta, resultado, { fecha: '2026-12-23' });
    const nombres = readdirSync(join(carpeta, 'rnt')).sort();
    assert.deepEqual(nombres, ['63-quindio.json']);
    assert.ok(archivos.some((a) => a.archivo.endsWith('informe.json')));
    assert.deepEqual(archivos.map((a) => a.registros).filter((n) => n !== undefined), [3]);
    const textoRnt = readFileSync(join(carpeta, 'rnt', '63-quindio.json'), 'utf8');
    assert.ok(Buffer.byteLength(textoRnt) < 5e6);
    const doc = JSON.parse(textoRnt);
    assert.equal(doc.licencia, 'CC BY-SA 4.0');
    assert.ok(doc.bron && doc.licentie);
    assert.match(doc.alcance, /Sin identificadores/);
    assert.equal(doc.registros.length, 3);
    const unido = doc.registros.find((r) => r.rnt === '1');
    assert.equal(unido.ubicacion, 'union');
    assert.equal(unido.confianza, unidoMemoria.union.confianza);
    assert.equal(unido.metodo, 'nombre+direccion+tipo');
    // Sin union.osm, sin duplicados, sin ambiguos ni candidato con identificador.
    assert.equal('union' in unido, false);
    assert.equal('osm' in unido, false);
    assert.equal('duplicados' in unido, false);
    assert.deepEqual(idsOsmEn(doc), []);
    assert.doesNotMatch(textoRnt, /n999|n998|n997|n996|w500/);
    for (const prohibido of ['tourism', 'calle', 'numero', 'lat', 'lon', 'osm:', 'revisarNombre']) {
      assert.ok(!textoRnt.includes(prohibido), `el archivo RNT no debe copiar datos de OSM: ${prohibido}`);
    }
    const suelto = doc.registros.find((r) => r.rnt === '2');
    assert.equal(suelto.ubicacion, 'municipio');
    assert.equal(suelto.motivo, 'sin_candidato');
    assert.equal('union' in suelto, false);
    assert.equal('confianza' in suelto, false);
    const viejo = doc.registros.find((r) => r.rnt === '3');
    assert.equal(viejo.ubicacion, 'municipio');
    assert.equal('confianza' in viejo, false);
    assert.equal('candidatoConfianza' in viejo, false);
    assert.equal('ambiguos' in viejo, false);
    // Selección positiva: del registro viejo salen los campos de la fuente y nada más.
    assert.deepEqual(Object.keys(viejo), [...CAMPOS_FUENTE_ESPERADOS, 'ubicacion', 'motivo']);
    assert.doesNotMatch(textoRnt, /Nombre Falso|900000000|"nit"|"propietario"|"conUnion"/);
    // Los campos de la fuente siguen completos para poder repetir el emparejamiento.
    for (const r of doc.registros) {
      for (const campo of CAMPOS_FUENTE_ESPERADOS) assert.ok(campo in r, `${campo} falta en la salida`);
    }
    const textoInforme = readFileSync(join(carpeta, 'informe.json'), 'utf8');
    const informe = JSON.parse(textoInforme);
    assert.equal(informe.totales.conUnion, 1);
    assert.equal(informe.totales.rnt, 3);
    assert.deepEqual(idsOsmEn(informe), []);
    assert.doesNotMatch(textoInforme, /w500|n999/);
    assert.ok(!textoRnt.includes('falso@') && !textoRnt.includes('phone'));
    // El enlace se reconstruye en memoria comparando los archivos separados: el
    // archivo RNT publicado sirve de entrada y da el mismo resultado.
    const otra = emparejarDocumentos(doc, documentoOsm);
    const otraUnion = otra.registros.find((r) => r.rnt === '1').union;
    assert.equal(otraUnion.osm, 'w500');
    assert.equal(otraUnion.confianza, unidoMemoria.union.confianza);
    assert.equal(otra.registros.find((r) => r.rnt === '3').motivo, 'sin_candidato');
    assert.deepEqual(idsOsmEn(registroPublicado(otra.registros.find((r) => r.rnt === '1'))), []);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('Salida: el archivo RNT se parte por tamaño sin perder ni repetir registros y cada parte queda por debajo de 5 MB', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'alojamientos-parte-'));
  try {
    const direccionLarga = 'CALLE FICTICIA ' + 'A'.repeat(1800);
    const registros = Array.from({ length: 2400 }, (_, i) => fila({
      rnt: String(i + 1), nombre: `HOTEL FICTICIO ${i}`, direccion: direccionLarga, municipio: 'ARMENIA',
    }));
    const resultado = emparejar(registros, []);
    const archivos = escribirResultado(carpeta, resultado, { fecha: '2026-12-23' });
    const partes = archivos.filter((a) => a.registros !== undefined);
    assert.ok(partes.length >= 2, `deben salir varias partes, salieron ${partes.length}`);
    const nombres = readdirSync(join(carpeta, 'rnt')).sort();
    assert.deepEqual(nombres, ['63-quindio-2.json', '63-quindio.json']);
    // Las partes se emiten en orden: primero `63-quindio.json`, luego `-2`, `-3`...
    assert.deepEqual(partes.map((a) => a.archivo.split('/').pop()), ['63-quindio.json', ...nombres.filter((n) => n !== '63-quindio.json')]);
    const vistos = [];
    for (const parte of partes) {
      const texto = readFileSync(parte.archivo, 'utf8');
      assert.ok(Buffer.byteLength(texto) < 5e6);
      const doc = JSON.parse(texto);
      assert.equal(doc.licencia, 'CC BY-SA 4.0');
      assert.equal(doc.registros.length, parte.registros);
      vistos.push(...doc.registros.map((r) => r.rnt));
    }
    assert.equal(vistos.length, 2400);
    assert.equal(new Set(vistos).size, 2400);
    assert.deepEqual(vistos, registros.map((r) => r.rnt));
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('codDpto: exactamente dos dígitos, comprobado en todos los registros antes de cada escritura', () => {
  // El código Divipola lleva el cero a la izquierda (05 Antioquia, 08 Atlántico): es texto.
  for (const valido of ['00', '05', '08', '63', '76', '99']) assert.equal(esCodDpto(valido), true, valido);
  for (const invalido of ['0', '6', '633', '005', '', 'ab', '6a', '63.0', ' 63', '63 ', '0x3f', 63, 5, 0, null, undefined, true, {}, ['63']]) {
    assert.equal(esCodDpto(invalido), false, `${typeof invalido} ${String(invalido)}`);
  }
  assert.doesNotThrow(() => validarCodDpto([]));
  assert.doesNotThrow(() => validarCodDpto([fila({ codDpto: '63' }), fila({ rnt: '2', codDpto: '05' })]));
  // El error nombra el registro y no depende de que los anteriores sean válidos.
  for (const invalido of ['6', '633', '', 'ABC', 63, null, undefined]) {
    assert.throws(
      () => validarCodDpto([fila({ rnt: '1', codDpto: '63' }), fila({ rnt: '9', codDpto: invalido })]),
      /codDpto.*registro 9/,
      `codDpto ${String(invalido)}`,
    );
  }
  // La consulta acota la descarga con la misma regla.
  assert.match(construirConsulta({ codDpto: '05', limite: 5 }).where, /cod_dpto = '05'/);
  assert.throws(() => construirConsulta({ codDpto: '005' }), /codDpto/);
  assert.throws(() => construirConsulta({ codDpto: 'A5' }), /codDpto/);
  // La descarga de `rnt.mjs` tampoco se guarda si una fila trae un código inválido.
  assert.throws(() => documentoRnt([fila({ rnt: '1', codDpto: '63' }), fila({ rnt: '2', codDpto: '' })]), /codDpto.*registro 2/);
  assert.throws(() => documentoRnt([fila({ rnt: '3', codDpto: 63 })]), /codDpto/);
  const bueno = documentoRnt([fila({ codDpto: '05', departamento: 'ANTIOQUIA' })]);
  assert.deepEqual(bueno.registros.map((r) => r.codDpto), ['05']);
  assert.deepEqual(bueno.campos, [...COLUMNAS_PERMITIDAS]);
});

test('Salida: con un codDpto inválido no se escribe ningún archivo; el cero a la izquierda nombra el archivo', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'alojamientos-dpto-'));
  try {
    const rnt = [
      fila({ rnt: '1', codDpto: '63', departamento: 'QUINDIO', municipio: 'ARMENIA', nombre: 'HOTEL UNO' }),
      fila({ rnt: '2', codDpto: '05', departamento: 'ANTIOQUIA', municipio: 'MEDELLIN', nombre: 'HOTEL DOS' }),
    ];
    const archivos = escribirResultado(carpeta, emparejar(rnt, []), { fecha: '2026-12-23' });
    assert.deepEqual(readdirSync(join(carpeta, 'rnt')).sort(), ['05-antioquia.json', '63-quindio.json']);
    assert.deepEqual(archivos.map((a) => a.registros).filter((n) => n !== undefined), [1, 1]);
    const antioquia = JSON.parse(readFileSync(join(carpeta, 'rnt', '05-antioquia.json'), 'utf8'));
    assert.deepEqual(antioquia.registros.map((r) => r.codDpto), ['05']);
    assert.deepEqual(antioquia.registros.map((r) => r.rnt), ['2']);
    const informe = JSON.parse(readFileSync(join(carpeta, 'informe.json'), 'utf8'));
    assert.deepEqual(informe.departamentos.map((d) => d.codDpto), ['05', '63']);
    // Un solo registro inválido, en cualquier posición, detiene la escritura antes de
    // crear la carpeta: no quedan archivos sueltos de un lote a medias.
    const otra = join(carpeta, 'otra');
    for (const [i, invalido] of ['6', '633', '', 'AB', null, undefined, 63].entries()) {
      const malo = emparejar([
        fila({ rnt: '1', codDpto: '63', nombre: 'HOTEL UNO' }),
        fila({ rnt: '2', codDpto: i % 2 ? '05' : invalido, departamento: 'ANTIOQUIA', nombre: 'HOTEL DOS' }),
        fila({ rnt: '3', codDpto: i % 2 ? invalido : '05', departamento: 'ANTIOQUIA', nombre: 'HOTEL TRES' }),
      ], []);
      assert.throws(() => escribirResultado(otra, malo), /codDpto/, `codDpto ${String(invalido)}`);
      assert.equal(existsSync(otra), false, `no se crea la carpeta de salida con codDpto ${String(invalido)}`);
    }
    // Lo mismo por la entrada de documentos y por la línea de comandos.
    const documentos = emparejarDocumentos(
      { registros: [fila({ rnt: '1', codDpto: '63' }), fila({ rnt: '2', codDpto: '4' })] },
      { objetos: [] },
    );
    assert.throws(() => escribirResultado(otra, documentos), /codDpto.*registro 2/);
    assert.equal(existsSync(otra), false);
    const rntJson = join(carpeta, 'rnt.json');
    writeFileSync(rntJson, JSON.stringify({ registros: [fila({ rnt: '1', codDpto: '6', nombre: 'HOTEL UNO' })] }));
    const osmJson = join(carpeta, 'osm.json');
    writeFileSync(osmJson, JSON.stringify({ objetos: [] }));
    const salidaCli = join(carpeta, 'cli');
    const cli = spawnSync(process.execPath, ['scripts/alojamientos/emparejar.mjs', '--rnt', rntJson, '--osm', osmJson, '--salida', salidaCli], {
      cwd: RAIZ, encoding: 'utf8',
    });
    assert.equal(cli.status, 1, cli.stderr);
    assert.match(cli.stderr, /codDpto/);
    assert.equal(existsSync(salidaCli), false);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('Selección positiva: de un registro solo salen los campos de la fuente, nunca un campo extra', () => {
  // La lista de exclusión (`registroLimpio`, `CAMPOS_EMPAREJAMIENTO`) se retiró: con
  // ella, cualquier campo no previsto (un dato personal en un JSON de entrada, una
  // etiqueta de OSM) pasaba al resultado y al archivo publicado.
  assert.equal('registroLimpio' in emparejarLib, false);
  assert.equal('CAMPOS_EMPAREJAMIENTO' in emparejarLib, false);
  const CAMPOS_NO_FUENTE = [
    'ubicacion', 'union', 'motivo', 'confianza', 'metodo', 'ambiguos', 'candidatoConfianza', 'duplicados', 'candidato',
    // Datos que la fuente no debería traer y que un JSON de entrada puede arrastrar.
    'nit', 'propietario', 'telefono', 'revisarNombre',
    // Campos de la capa de OpenStreetMap: otra licencia, no pueden pasar al archivo CC BY-SA.
    'osm', 'tourism', 'calle', 'numero', 'lat', 'lon', 'conUnion',
  ];
  const registro = fila({
    ubicacion: 'union', union: { osm: 'n1', confianza: 0.9, metodo: 'x' }, motivo: null, duplicados: ['n2'],
    ambiguos: ['n3'], confianza: 0.9, metodo: 'x', candidatoConfianza: 0.5, candidato: { osm: 'n4', confianza: 0.5 },
    nit: '900000000', propietario: 'Nombre Falso', telefono: '300 123 45 67', revisarNombre: true,
    osm: 'n1', tourism: 'hotel', calle: 'Calle 26', numero: '13-19', lat: 4.5, lon: -75.6, conUnion: true,
  });
  const copia = JSON.parse(JSON.stringify(registro));
  const seleccion = registroFuente(registro);
  assert.deepEqual(Object.keys(seleccion), CAMPOS_FUENTE_ESPERADOS);
  assert.deepEqual(seleccion, fila());
  for (const campo of CAMPOS_NO_FUENTE) assert.equal(campo in seleccion, false, campo);
  assert.deepEqual(registro, copia, 'la entrada no se muta');
  // Un registro al que le falta un campo de la fuente tampoco gana ninguno: las claves son
  // siempre las de la fuente y ningún valor se inventa.
  const incompleto = registroFuente({ rnt: '7', nombre: 'HOTEL INCOMPLETO', nit: '900000000', lat: 4.5 });
  assert.deepEqual(Object.keys(incompleto), CAMPOS_FUENTE_ESPERADOS);
  assert.equal(incompleto.rnt, '7');
  assert.equal(incompleto.municipio, undefined);
  assert.doesNotMatch(JSON.stringify(incompleto), /nit|900000000|lat/);
  // En la publicación ocurre lo mismo: campos de la fuente más el resultado sin identificadores.
  assert.deepEqual(registroPublicado(fila({ ubicacion: 'municipio', motivo: 'sin_candidato', nit: '900000000', propietario: 'Nombre Falso', lat: 4.5, tourism: 'hotel' })), {
    ...fila(), ubicacion: 'municipio', motivo: 'sin_candidato',
  });
  assert.deepEqual(registroPublicado(fila({ ubicacion: 'municipio', motivo: 'baja_confianza', candidato: { osm: 'n5', confianza: 0.5 } })), {
    ...fila(), ubicacion: 'municipio', motivo: 'baja_confianza', candidatoConfianza: 0.5,
  });
  assert.deepEqual(registroPublicado(fila({ ubicacion: 'municipio', motivo: 'empate', ambiguos: ['n5', 'n6'] })), {
    ...fila(), ubicacion: 'municipio', motivo: 'empate', ambiguos: 2,
  });
  assert.deepEqual(registroPublicado(fila({ ubicacion: 'municipio', motivo: 'sin_candidato' })), {
    ...fila(), ubicacion: 'municipio', motivo: 'sin_candidato',
  });
  // Un registro ya publicado (solo confianza y motivo) no cambia al publicarse otra vez.
  const publicado = registroPublicado(fila({ ubicacion: 'union', union: { osm: 'n7', confianza: 0.8, metodo: 'nombre+tipo' } }));
  assert.deepEqual(registroPublicado(publicado), publicado);
  assert.deepEqual(idsOsmEn(publicado), []);
});

function pythonConOsmium() {
  const candidatos = [process.env.ALOJAMIENTOS_PYTHON, 'python3'].filter(Boolean);
  for (const ejecutable of candidatos) {
    const prueba = spawnSync(ejecutable, ['-c', 'import osmium'], { encoding: 'utf8' });
    if (prueba.status === 0) return ejecutable;
  }
  return null;
}

test('Extractor OSM: lee el ejemplo sintético y descarta viviendas, moteles y etiquetas personales', (t) => {
  const python = pythonConOsmium();
  if (!python) return t.skip('pyosmium no disponible en este Python');
  const carpeta = mkdtempSync(join(tmpdir(), 'alojamientos-osm-'));
  try {
    const salida = join(carpeta, 'osm.json');
    const proceso = spawnSync(python, ['scripts/alojamientos/osm.py', 'scripts/alojamientos/ejemplo.osm', '--salida', salida], {
      cwd: RAIZ, encoding: 'utf8',
    });
    assert.equal(proceso.status, 0, proceso.stderr);
    const texto = readFileSync(salida, 'utf8');
    const doc = JSON.parse(texto);
    assert.equal(doc.licencia, 'ODbL 1.0');
    assert.equal(doc.licentie, 'ODbL 1.0');
    assert.equal(doc.bron, 'https://www.openstreetmap.org');
    assert.equal(doc.objetos.length, 4);
    assert.deepEqual(doc.resumen.excluidos, { apartment: 1, motel: 1 });
    assert.equal(doc.resumen.sinNombre, 1);
    assert.equal(doc.resumen.limitesNivel6, 1);
    // La capa OSM conserva sus propios identificadores (es ODbL, va aparte) y no
    // copia etiquetas personales ni de propietario.
    assert.deepEqual([...doc.tipos], [...TIPOS_OSM]);
    assert.ok(doc.objetos.every((o) => RE_ID_OSM.test(o.osm)));
    for (const etiqueta of doc.etiquetas) assert.doesNotMatch(etiqueta, /operator|owner|contact|phone|email|website/i);
    const porId = new Map(doc.objetos.map((o) => [o.osm, o]));
    assert.deepEqual([...porId.keys()].sort(), ['n20', 'n24', 'w200', 'w201']);
    assert.equal(porId.get('n20').municipio, 'MUNICIPIO PRUEBA');
    assert.equal(porId.get('n20').habitaciones, 42);
    assert.equal(porId.get('n20').calle, 'Calle 26');
    assert.equal(porId.get('n20').numero, '13-19');
    assert.equal(porId.get('n24').municipio, null);
    assert.equal(porId.get('w200').area, true);
    assert.equal(porId.get('w200').municipio, 'MUNICIPIO PRUEBA');
    assert.ok(Math.abs(porId.get('w200').lat - 4.0225) < 0.001);
    assert.ok(Math.abs(porId.get('w200').lon + 74.9775) < 0.001);
    assert.equal(porId.get('w201').municipio, 'MUNICIPIO PRUEBA');
    for (const prohibido of ['phone', 'email', 'website', 'operator', 'owner', 'Persona Falsa', 'falso@', 'Apto Ficticio', 'Motel Ficticio']) {
      assert.ok(!texto.includes(prohibido), `la salida no debe contener ${prohibido}`);
    }
    const segundo = spawnSync(python, ['scripts/alojamientos/osm.py', 'scripts/alojamientos/ejemplo.osm', '--salida', join(carpeta, 'otra.json')], {
      cwd: RAIZ, encoding: 'utf8',
    });
    assert.equal(segundo.status, 0, segundo.stderr);
    assert.equal(readFileSync(join(carpeta, 'otra.json'), 'utf8'), texto);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('Emparejar es determinista y no muta las entradas', () => {
  const rnt = [fila({ rnt: '1', nombre: 'HOTEL UNO', direccion: 'Calle 1 # 2-3' }), fila({ rnt: '2', nombre: 'HOTEL DOS' })];
  const osm = [objeto({ osm: 'n1', nombre: 'HOTEL UNO', calle: 'Calle 1', numero: '2-3' })];
  const copiaRnt = JSON.stringify(rnt);
  const copiaOsm = JSON.stringify(osm);
  const a = JSON.stringify(emparejar(rnt, osm));
  const b = JSON.stringify(emparejar(rnt, osm));
  assert.equal(a, b);
  assert.equal(JSON.stringify(rnt), copiaRnt);
  assert.equal(JSON.stringify(osm), copiaOsm);
  const carpeta = mkdtempSync(join(tmpdir(), 'alojamientos-det-'));
  try {
    const uno = join(carpeta, 'uno.json');
    writeFileSync(uno, JSON.stringify({ registros: rnt }));
    assert.ok(readFileSync(uno, 'utf8').includes('HOTEL UNO'));
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});
