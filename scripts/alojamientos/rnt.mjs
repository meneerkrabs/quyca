// Registro Nacional de Turismo (RNT) desde datos.gov.co, recurso abierto thwd-ivmp.
// Genera consultas SoQL con selección explícita y solo columnas no personales
// permitidas. Nunca pide teléfonos, correos, NIT, cédula ni columnas con el nombre
// del prestador, propietario o representante. El nombre comercial del establecimiento
// se conserva tal como viene en la fuente, también cuando es el de una persona
// (decisión de Sander, issue 176): no hay filtro ni detección de nombres.
// El resultado es la capa CC BY-SA 4.0, separada de OpenStreetMap.
//
// Uso:
//   node scripts/alojamientos/rnt.mjs --salida rnt.json [--departamento QUIND]
//        [--pagina 1000] [--maximo 50000]

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { normalizar, repararTexto } from './normalizar.mjs';

export const API_RNT = 'https://www.datos.gov.co/resource/thwd-ivmp.json';
export const FUENTE_RNT = 'https://www.datos.gov.co/d/thwd-ivmp';
export const AUTOR_RNT = 'Ministerio de Comercio, Industria y Turismo - MinCIT';
export const LICENCIA_RNT = 'CC BY-SA 4.0';
export const ATRIBUCION_RNT = 'Registro Nacional de Turismo, MinCIT, CC BY-SA 4.0';
// rowsUpdatedAt del recurso consultado el 1 de enero de 2027: 23 de diciembre de 2026.
export const FECHA_RNT = '2026-12-23';

// Lista blanca. Solo estas columnas pueden viajar en $select.
export const COLUMNAS_PERMITIDAS = Object.freeze([
  'codigo_rnt',
  'cod_dpto',
  'departamento',
  'cod_mun',
  'municipio',
  'estado_rnt',
  'tipo_rnt',
  'razon_social_establecimiento',
  'categoria',
  'sub_categoria',
  'direcci_n_comercial_establecimiento',
  'habitaciones',
  'camas',
  'ano',
  'periodo',
]);

// Datos personales o de contacto: jamás se piden, ni de forma temporal.
export const COLUMNAS_PROHIBIDAS = Object.freeze([
  'nit',
  'digito_verificaci_n',
  'n_m_tel_fono',
  'num_celular',
  'correo_establecimiento',
  'correo_prestador',
]);

// Existen en el recurso pero no se necesitan para emparejar.
export const COLUMNAS_NO_USADAS = Object.freeze([
  'c_mara_de_comercio',
  'tipo_prestador',
  'num_emp1',
]);

export const CATEGORIA_ALOJAMIENTO = 'ESTABLECIMIENTOS DE ALOJAMIENTO TURISTICO';

// Subcategorías de alojamiento que se conservan. Las viviendas turísticas
// (apartamento turístico, casa turística y otro tipo de vivienda turística, de la
// categoría VIVIENDAS TURISTICAS) quedan fuera. La finca turística (alojamiento rural)
// es un establecimiento registrado, no la casa de alguien: se conserva y no puede
// repetirse en la lista de viviendas.
export const SUBCATEGORIAS = Object.freeze([
  'HOTEL',
  'HOSTAL',
  'APARTAHOTEL',
  'GLAMPING',
  'CENTRO VACACIONAL',
  'CAMPAMENTO',
  'ALBERGUE',
  'REFUGIO',
  'FINCA TURISTICA (ALOJAMIENTO RURAL)',
]);

// Subcategorías que son viviendas. Deben ser distintas de SUBCATEGORIAS.
export const SUBCATEGORIAS_VIVIENDA = Object.freeze([
  'APARTAMENTO TURISTICO',
  'CASA TURISTICA',
  'OTRO TIPO DE VIVIENDA TURISTICA',
]);

// Misma normalización para la subcategoría del registro, la lista blanca, la lista de
// viviendas y la tabla de compatibilidad con OSM: la clave no depende de tildes,
// paréntesis, espacios dobles ni de la doble codificación de la fuente.
export function claveSubCategoria(valor) {
  return normalizar(valor);
}

const CLAVES_SUBCATEGORIAS = new Set(SUBCATEGORIAS.map(claveSubCategoria));
const CLAVES_VIVIENDA = new Set(SUBCATEGORIAS_VIVIENDA.map(claveSubCategoria));

const PALABRAS_PROHIBIDAS_EN_CONSULTA = [
  ...COLUMNAS_PROHIBIDAS,
  'telefono', 'celular', 'correo', 'email', 'cedula', 'nit', 'propietario', 'propietaria', 'dueno', 'duena',
  'representante', 'contacto', 'whatsapp', 'direccion_electronica', 'prestador', 'titular', 'nombre', 'apellido',
];

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textoDecodificado(url) {
  try {
    return decodeURIComponent(url).toLowerCase();
  } catch {
    return url.toLowerCase().replace(/%25/g, '%');
  }
}

// Revisa una URL ya construida. Lanza error si pide una columna no permitida,
// si aparece cualquier campo personal o si $select está vacío.
export function verificarConsulta(url) {
  const u = new URL(url);
  const select = (u.searchParams.get('$select') || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!select.length) throw new Error('la consulta no selecciona columnas');
  for (const columna of select) {
    if (COLUMNAS_PROHIBIDAS.includes(columna)) throw new Error(`columna prohibida en $select: ${columna}`);
    if (!COLUMNAS_PERMITIDAS.includes(columna)) throw new Error(`columna no permitida en $select: ${columna}`);
  }
  const texto = textoDecodificado(url);
  // Los límites tratan el guion bajo como separador: "razon_social_prestador" o
  // "representante_legal" también mencionan un campo que no se puede pedir.
  for (const palabra of PALABRAS_PROHIBIDAS_EN_CONSULTA) {
    const re = new RegExp(`(?:^|[^a-z0-9])${escaparRegex(palabra.toLowerCase())}(?:[^a-z0-9]|$)`);
    if (re.test(texto)) throw new Error(`la consulta menciona un campo no permitido: ${palabra}`);
  }
  return { url: u.toString(), select, where: u.searchParams.get('$where') || '' };
}

// Construye la URL de una página. No acepta columnas externas: $select es siempre
// COLUMNAS_PERMITIDAS. Las opciones solo acotan filas y tamaño.
export function construirConsulta({ departamento = null, codDpto = null, limite = 1000, desplazamiento = 0 } = {}) {
  if (!Number.isInteger(limite) || limite < 1 || limite > 5000) {
    throw new Error('limite debe ser entero entre 1 y 5000');
  }
  if (!Number.isInteger(desplazamiento) || desplazamiento < 0) {
    throw new Error('desplazamiento debe ser entero no negativo');
  }
  const filtros = [
    `categoria like 'ESTABLECIMIENTOS DE ALOJAMIENTO%'`,
    "estado_rnt = 'ACTIVO'",
    `sub_categoria in (${SUBCATEGORIAS.map((s) => `'${s}'`).join(',')})`,
  ];
  if (codDpto !== null && codDpto !== undefined && String(codDpto).trim() !== '') {
    const codigo = String(codDpto).trim();
    if (!esCodDpto(codigo)) throw new Error('codDpto debe ser un codigo Divipola de dos digitos');
    filtros.push(`cod_dpto = '${codigo}'`);
  }
  if (departamento !== null && departamento !== undefined && String(departamento).trim() !== '') {
    const d = normalizar(departamento);
    if (!/^[A-Z][A-Z ]{2,39}$/.test(d)) throw new Error('departamento no valido: use solo letras');
    filtros.push(`departamento like '${d}%'`);
  }
  const parametros = new URLSearchParams();
  parametros.set('$select', COLUMNAS_PERMITIDAS.join(','));
  parametros.set('$where', filtros.join(' AND '));
  parametros.set('$order', ':id');
  parametros.set('$limit', String(limite));
  parametros.set('$offset', String(desplazamiento));
  const url = `${API_RNT}?${parametros.toString()}`;
  return verificarConsulta(url);
}

function entero(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(String(valor).trim());
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

// Campos del registro normalizado, en el orden en que los arma `normalizarFila`. Es la
// selección positiva: lo que `emparejar` conserva y lo que se publica son estos campos
// y ningún otro, venga el registro de la descarga o de un JSON de entrada.
export const CAMPOS_FUENTE = Object.freeze([
  'rnt', 'codDpto', 'departamento', 'codMun', 'municipio', 'estado', 'tipoRnt', 'nombre', 'categoria',
  'subCategoria', 'direccion', 'habitaciones', 'camas', 'ano', 'periodo',
]);

// Código Divipola de departamento: cadena de exactamente dos dígitos, con el cero a la
// izquierda (05 Antioquia, 08 Atlántico). Un número perdería ese cero, por eso no vale.
export function esCodDpto(valor) {
  return typeof valor === 'string' && /^\d{2}$/.test(valor);
}

// Se revisan todos los registros antes de la primera escritura: si uno solo trae un
// codDpto inválido se lanza un error y no se escribe ningún archivo. El código da nombre
// al archivo por departamento (`<codDpto>-<departamento>.json`), así que no puede faltar
// ni sustituirse por un valor por defecto.
export function validarCodDpto(registros) {
  for (const registro of registros) {
    if (!esCodDpto(registro.codDpto)) {
      throw new Error(`codDpto invalido en el registro ${registro.rnt ?? '?'}: se esperan exactamente dos digitos `
        + `y llego ${JSON.stringify(registro.codDpto ?? null)}`);
    }
  }
}

export function normalizarFila(fila) {
  return {
    rnt: String(fila.codigo_rnt ?? '').trim(),
    codDpto: String(fila.cod_dpto ?? '').trim(),
    departamento: repararTexto(fila.departamento ?? '').trim(),
    codMun: String(fila.cod_mun ?? '').trim(),
    municipio: repararTexto(fila.municipio ?? '').trim(),
    estado: repararTexto(fila.estado_rnt ?? '').trim().toUpperCase(),
    tipoRnt: repararTexto(fila.tipo_rnt ?? '').trim().toUpperCase(),
    nombre: repararTexto(fila.razon_social_establecimiento ?? '').trim().replace(/\s+/g, ' '),
    categoria: repararTexto(fila.categoria ?? '').trim().toUpperCase(),
    subCategoria: repararTexto(fila.sub_categoria ?? '').trim().toUpperCase(),
    direccion: repararTexto(fila.direcci_n_comercial_establecimiento ?? '').trim().replace(/\s+/g, ' '),
    habitaciones: entero(fila.habitaciones),
    camas: entero(fila.camas),
    ano: repararTexto(fila.ano ?? '').trim(),
    periodo: repararTexto(fila.periodo ?? '').trim(),
  };
}

// Una fila es vivienda turística si su categoría o subcategoría lo dice (con la clave
// normalizada, para que tildes, paréntesis o doble codificación no la escondan), o si
// el registro es de tipo INMUEBLE (vivienda de uso turístico). Se excluye. La finca
// turística (alojamiento rural) es un establecimiento: no es vivienda.
export function esVivienda(registro) {
  if (/VIVIENDA/.test(repararTexto(registro.categoria || '').toUpperCase())) return true;
  const sub = claveSubCategoria(registro.subCategoria);
  if (sub && (/\bVIVIENDA/.test(sub) || CLAVES_VIVIENDA.has(sub))) return true;
  if (repararTexto(registro.tipoRnt || '').trim().toUpperCase() === 'INMUEBLE') return true;
  return false;
}

// La subcategoría del registro está en la lista de establecimientos que se conservan.
export function esSubCategoriaAdmitida(registro) {
  return CLAVES_SUBCATEGORIAS.has(claveSubCategoria(registro.subCategoria));
}

// Descarga solo las columnas permitidas, página por página, y devuelve los
// registros de establecimientos ya normalizados. No escribe nada por sí sola.
export async function descargarRnt({
  departamento = null,
  codDpto = null,
  pagina = 1000,
  maximo = 50000,
  direccionBase = API_RNT,
  buscar = fetch,
} = {}) {
  const registros = [];
  const vistos = new Set();
  let excluidas = 0;
  let noAdmitidas = 0;
  let duplicadas = 0;
  let filasLeidas = 0;
  for (let desplazamiento = 0; desplazamiento < maximo; desplazamiento += pagina) {
    const consulta = construirConsulta({ departamento, codDpto, limite: pagina, desplazamiento });
    const url = direccionBase === API_RNT ? consulta.url : consulta.url.replace(API_RNT, direccionBase);
    verificarConsulta(url);
    const respuesta = await buscar(url, { headers: { Accept: 'application/json' } });
    if (!respuesta.ok) throw new Error(`datos.gov.co respondio ${respuesta.status}`);
    const lote = await respuesta.json();
    if (!Array.isArray(lote)) throw new Error('respuesta inesperada de datos.gov.co');
    for (const fila of lote) {
      filasLeidas += 1;
      for (const clave of Object.keys(fila)) {
        if (!COLUMNAS_PERMITIDAS.includes(clave)) throw new Error(`columna inesperada en la respuesta: ${clave}`);
      }
      const registro = normalizarFila(fila);
      if (esVivienda(registro)) { excluidas += 1; continue; }
      // Solo establecimientos de una subcategoría admitida entran a la lista.
      if (!esSubCategoriaAdmitida(registro)) { noAdmitidas += 1; continue; }
      if (!registro.rnt) { excluidas += 1; continue; }
      if (vistos.has(registro.rnt)) { duplicadas += 1; continue; }
      vistos.add(registro.rnt);
      registros.push(registro);
      if (registros.length >= maximo) break;
    }
    if (lote.length < pagina) break;
  }
  return { registros, excluidas, noAdmitidas, duplicadas, filasLeidas };
}

export function documentoRnt(registros, { departamento = null, descargado = new Date().toISOString().slice(0, 10) } = {}) {
  validarCodDpto(registros);
  return {
    bron: FUENTE_RNT,
    licentie: LICENCIA_RNT,
    autor: AUTOR_RNT,
    fuente: FUENTE_RNT,
    fecha: FECHA_RNT,
    descargado,
    licencia: LICENCIA_RNT,
    atribucion: ATRIBUCION_RNT,
    alcance: 'Establecimientos de alojamiento turístico activos. Viviendas turísticas excluidas.',
    departamento: departamento || 'COLOMBIA',
    campos: [...COLUMNAS_PERMITIDAS],
    registros,
  };
}

async function principal(argv) {
  const opciones = { salida: null, departamento: null, codDpto: null, pagina: 1000, maximo: 50000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--salida') opciones.salida = argv[++i];
    else if (a === '--departamento') opciones.departamento = argv[++i];
    else if (a === '--cod-dpto') opciones.codDpto = argv[++i];
    else if (a === '--pagina') opciones.pagina = Number(argv[++i]);
    else if (a === '--maximo') opciones.maximo = Number(argv[++i]);
    else throw new Error(`argumento desconocido: ${a}`);
  }
  if (!opciones.salida) throw new Error('falta --salida');
  const resultado = await descargarRnt(opciones);
  const documento = documentoRnt(resultado.registros, { departamento: opciones.departamento });
  documento.filasLeidas = resultado.filasLeidas;
  documento.excluidasViviendas = resultado.excluidas;
  documento.noAdmitidas = resultado.noAdmitidas;
  documento.duplicadas = resultado.duplicadas;
  writeFileSync(opciones.salida, JSON.stringify(documento) + '\n');
  console.log(JSON.stringify({
    salida: opciones.salida,
    registros: resultado.registros.length,
    excluidas: resultado.excluidas,
    noAdmitidas: resultado.noAdmitidas,
    duplicadas: resultado.duplicadas,
    filasLeidas: resultado.filasLeidas,
    bytes: Buffer.byteLength(JSON.stringify(documento)),
  }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  principal(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
