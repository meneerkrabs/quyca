import { createHash } from 'node:crypto';
import { existsSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Fuente histórica de precios por estación. La licencia se comprobó a mano en la página
// del conjunto; los scripts no consultan la API de metadatos porque incluye datos de
// contacto de personas. Solo se piden columnas no personales y siempre agregadas.
export const FUENTE_PRI = Object.freeze({
  id: 'gjy9-tpph',
  titulo: 'precio mes combustible',
  url: 'https://www.datos.gov.co/d/gjy9-tpph',
  endpoint: 'https://www.datos.gov.co/resource/gjy9-tpph.json',
  autor: 'Ministerio de Minas y Energía - MinEnergía',
  atribucion: 'Ministerio de Minas y Energía - MinEnergía, datos.gov.co, conjunto gjy9-tpph',
  licencia: 'CC BY-SA 4.0',
  licencia_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  licencia_comprobada_a_mano: Object.freeze({
    licenseId: 'CC_40_BY_SA',
    fecha: '2027-01-01',
    metodo: 'Comprobación manual de la página del conjunto gjy9-tpph: licenseId y atribución '
      + 'institucional visibles. Los scripts no consultan la API de metadatos ni descargan '
      + 'campos de contacto de personas.',
  }),
});

// Socrata recorta la respuesta en el límite de la página. Una página llena puede venir
// truncada, así que se rechaza en lugar de seguir con datos incompletos.
export const LIMITE_FILAS = 20000;

export const CAMPOS_ESTACION = Object.freeze([
  'departamento',
  'codigo_departamento',
  'municipio',
  'codigo_municipio',
  'nombre_comercial',
  'bandera',
  'direccion',
]);

export const CAMPOS_AGGREGADOS = Object.freeze([
  ...CAMPOS_ESTACION,
  'producto',
  'periodo',
  'mes',
  'filas',
  'precio_min',
  'precio_max',
  'precio_promedio',
]);

export function crearConsultaAgregada() {
  return {
    $select: [
      ...CAMPOS_ESTACION,
      'producto',
      'periodo',
      'mes',
      'count(*) as filas',
      'min(precio) as precio_min',
      'max(precio) as precio_max',
      'avg(precio) as precio_promedio',
    ].join(','),
    $where: 'periodo <= 2022',
    $group: [...CAMPOS_ESTACION, 'producto', 'periodo', 'mes'].join(','),
    // Orden total: cubre exactamente todos los campos agrupados para que la
    // respuesta y su sha256 no dependan del orden que elija la fuente.
    $order: [...CAMPOS_ESTACION, 'producto', 'periodo', 'mes'].join(','),
    $limit: String(LIMITE_FILAS),
  };
}

export function urlConsultaAgregada(consulta = crearConsultaAgregada()) {
  const url = new URL(FUENTE_PRI.endpoint);
  for (const [clave, valor] of Object.entries(consulta)) url.searchParams.set(clave, String(valor));
  return url;
}

function entero(valor, campo) {
  const n = Number(valor);
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new Error(`Campo numérico inválido: ${campo}`);
  return n;
}

function texto(valor, campo) {
  if (typeof valor !== 'string' || !valor.trim()) throw new Error(`Campo de texto vacío: ${campo}`);
  return valor.trim();
}

export function validarCodigoDepartamento(valor) {
  const codigo = String(valor ?? '').trim();
  if (!/^\d{2}$/.test(codigo)) throw new Error(`Campo codigo_departamento inválido: ${JSON.stringify(valor)}`);
  return codigo;
}

export function validarCodigoMunicipio(valor, codigoDepartamento) {
  const codigo = String(valor ?? '').trim();
  if (!/^\d{5}$/.test(codigo)) throw new Error(`Campo codigo_municipio inválido: ${JSON.stringify(valor)}`);
  if (codigoDepartamento && !codigo.startsWith(codigoDepartamento)) {
    throw new Error(`El codigo_municipio ${codigo} no corresponde al codigo_departamento ${codigoDepartamento}`);
  }
  return codigo;
}

// La clave identifica una estación por nombre comercial, dirección y código DIVIPOLA.
// La bandera no entra porque las marcas cambian de dueño y llevan su propia fecha.
export function claveEstacion({ nombre_comercial, direccion, codigo_municipio }) {
  const nombre = texto(nombre_comercial, 'nombre_comercial').replace(/\s+/g, ' ');
  const dir = texto(direccion, 'direccion').replace(/\s+/g, ' ');
  const codigo = validarCodigoMunicipio(codigo_municipio);
  return `${nombre}|${dir}|${codigo}`;
}

export function procesarFilasPri(filas, opciones = {}) {
  if (!Array.isArray(filas)) throw new Error('La consulta agregada debe devolver una lista');
  const fechaConsulta = opciones.fechaConsulta ?? new Date().toISOString();
  const registros = [];
  let filasOriginales = 0;
  const estaciones = new Set();
  const meses = new Set();
  const departamentos = new Set();
  const municipios = new Set();
  const codigosMunicipio = new Set();
  const productos = new Set();
  let periodoMin = Infinity;
  let periodoMax = -Infinity;

  for (const fila of filas) {
    if (!fila || typeof fila !== 'object') throw new Error('Cada fila agregada debe ser un objeto');
    for (const campo of CAMPOS_AGGREGADOS) {
      if (fila[campo] === undefined || fila[campo] === null || fila[campo] === '') {
        throw new Error(`Falta el campo agregado ${campo}`);
      }
    }
    const periodo = entero(fila.periodo, 'periodo');
    const mes = entero(fila.mes, 'mes');
    if (periodo > 2022) throw new Error(`Periodo posterior a 2022 en la fuente: ${periodo}`);
    if (mes < 1 || mes > 12) throw new Error(`Mes inválido: ${mes}`);
    const filasFila = entero(fila.filas, 'filas');
    if (filasFila < 1) throw new Error('Cada agregado debe tener al menos una fila original');
    const precioMin = Number(fila.precio_min);
    const precioMax = Number(fila.precio_max);
    const precioPromedio = Number(fila.precio_promedio);
    if (![precioMin, precioMax, precioPromedio].every(Number.isFinite)) {
      throw new Error('Precio histórico no numérico');
    }
    const nombre = texto(fila.nombre_comercial, 'nombre_comercial');
    const bandera = texto(fila.bandera, 'bandera');
    const direccion = texto(fila.direccion, 'direccion');
    const municipio = texto(fila.municipio, 'municipio');
    const departamento = texto(fila.departamento, 'departamento');
    const producto = texto(fila.producto, 'producto');
    const codigoDepartamento = validarCodigoDepartamento(fila.codigo_departamento);
    const codigoMunicipio = validarCodigoMunicipio(fila.codigo_municipio, codigoDepartamento);
    const clave = claveEstacion({ nombre_comercial: nombre, direccion, codigo_municipio: codigoMunicipio });
    estaciones.add(clave);
    meses.add(`${periodo}-${String(mes).padStart(2, '0')}`);
    departamentos.add(departamento);
    municipios.add(municipio);
    codigosMunicipio.add(codigoMunicipio);
    productos.add(producto);
    periodoMin = Math.min(periodoMin, periodo);
    periodoMax = Math.max(periodoMax, periodo);
    filasOriginales += filasFila;
    registros.push({
      clave,
      nombre_comercial: nombre,
      bandera_historica: bandera,
      direccion,
      municipio,
      codigo_municipio: codigoMunicipio,
      departamento,
      codigo_departamento: codigoDepartamento,
      producto,
      periodo,
      mes,
      precio_min_historico: precioMin,
      precio_max_historico: precioMax,
      precio_promedio_historico: precioPromedio,
      filas_originales: filasFila,
    });
  }

  return {
    bron: FUENTE_PRI.url,
    endpoint: FUENTE_PRI.endpoint,
    titulo_conjunto: FUENTE_PRI.titulo,
    autor: FUENTE_PRI.autor,
    atribucion: FUENTE_PRI.atribucion,
    licencia: FUENTE_PRI.licencia,
    licencia_url: FUENTE_PRI.licencia_url,
    licencia_comprobada_a_mano: FUENTE_PRI.licencia_comprobada_a_mano,
    fecha_consulta: fechaConsulta,
    metodo_consulta: 'SoQL agregado con group by y límite acotado; no se descargan filas crudas ni metadatos',
    consulta: crearConsultaAgregada(),
    nota_historica: 'Solo contiene promedios mensuales históricos hasta 2022. No describe apertura ni tarifas de hoy.',
    cobertura: {
      registros_agregados: registros.length,
      filas_originales_sumadas: filasOriginales,
      estaciones: estaciones.size,
      periodo_min: registros.length ? periodoMin : null,
      periodo_max: registros.length ? periodoMax : null,
      meses: [...meses].sort(),
      departamentos: [...departamentos].sort(),
      municipios: [...municipios].sort(),
      codigos_municipio: [...codigosMunicipio].sort(),
      productos: [...productos].sort(),
    },
    registros,
  };
}

export async function obtenerPriHistorico({ fetchImpl = fetch, fechaConsulta, timeoutMs = 30000 } = {}) {
  const url = urlConsultaAgregada();
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), timeoutMs);
  let textoRespuesta;
  let estado;
  try {
    const respuesta = await fetchImpl(url.toString(), {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controlador.signal,
    });
    estado = respuesta.status;
    const es2xx = Number.isInteger(estado) && estado >= 200 && estado < 300;
    if (!respuesta.ok || !es2xx) {
      throw new Error(`La consulta a datos.gov.co falló con estado ${respuesta.status} ${respuesta.statusText ?? ''}`.trim());
    }
    textoRespuesta = await respuesta.text();
  } finally {
    clearTimeout(temporizador);
  }

  let filas;
  try {
    filas = JSON.parse(textoRespuesta);
  } catch {
    throw new Error('La respuesta de datos.gov.co no es JSON válido');
  }
  if (!Array.isArray(filas)) throw new Error('La consulta agregada debe devolver una lista');
  if (filas.length >= LIMITE_FILAS) {
    throw new Error(`La consulta agregada devolvió ${filas.length} filas y llenó el límite de la página; `
      + `el resultado puede estar truncado. Acota la consulta o reduce el grupo.`);
  }
  if (filas.length === 0) {
    throw new Error('La consulta agregada no devolvió filas; revisa la fuente o el filtro de periodo');
  }
  const datos = procesarFilasPri(filas, { fechaConsulta });
  return {
    ...datos,
    respuesta: {
      url: url.toString(),
      estado,
      filas: filas.length,
      bytes: Buffer.byteLength(textoRespuesta),
      sha256: createHash('sha256').update(textoRespuesta).digest('hex'),
    },
  };
}

const USO = 'Uso: node scripts/estaciones/pri_historico.mjs <estaciones-pri.json> [--ayuda]';

export function esCli() {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

export async function main(argv) {
  const args = argv.filter(a => !a.startsWith('--'));
  const banderas = argv.filter(a => a.startsWith('--'));
  if (banderas.includes('--ayuda')) {
    console.log(USO);
    return 0;
  }
  if (args.length !== 1 || banderas.length) {
    console.error(USO);
    return 2;
  }
  const salida = args[0];
  if (!existsSync(dirname(salida))) {
    throw new Error(`La carpeta de salida no existe: ${dirname(salida)}`);
  }
  const datos = await obtenerPriHistorico();
  writeFileSync(salida, JSON.stringify(datos, null, 2) + '\n');
  console.log(JSON.stringify({ salida, respuesta: datos.respuesta, cobertura: datos.cobertura }));
  return 0;
}

if (esCli()) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  }
}
