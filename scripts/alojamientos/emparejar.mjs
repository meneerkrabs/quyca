// Empareja el Registro Nacional de Turismo (CC BY-SA 4.0) con los alojamientos de
// OpenStreetMap (ODbL 1.0). La comparación ocurre en memoria sobre dos archivos
// separados. El enlace entre un registro y un objeto de OSM (identificador, confianza,
// duplicados y candidatos) vive solo en el resultado de `emparejar`: lo que se escribe
// en disco son los archivos de cada fuente por separado y agregados sin identificadores.
// Así los archivos CC BY-SA no llevan identificadores de OSM y no se fusionan las bases.
//
// Uso:
//   node scripts/alojamientos/emparejar.mjs --rnt rnt.json --osm osm.json --salida carpeta

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compararDireccion, distanciaMetros, municipiosIguales, normalizar, normalizarMunicipio,
  nucleoNombre, repararTexto, redondear,
} from './normalizar.mjs';
import {
  FUENTE_RNT, AUTOR_RNT, LICENCIA_RNT, FECHA_RNT, ATRIBUCION_RNT, COLUMNAS_PERMITIDAS, CAMPOS_FUENTE,
  SUBCATEGORIAS, claveSubCategoria, esSubCategoriaAdmitida, esVivienda, validarCodDpto,
} from './rnt.mjs';

export const TIPOS_OSM = Object.freeze([
  'hotel', 'hostel', 'guest_house', 'camp_site', 'chalet', 'alpine_hut', 'wilderness_hut',
]);

// tourism=apartment es una vivienda particular que se alquila. tourism=motel son
// los moteles por horas, que van en #93. Ninguno entra al emparejamiento.
export const TIPOS_OSM_EXCLUIDOS = Object.freeze({
  apartment: 'vivienda',
  motel: 'fuera_de_alcance',
});

// Tipos de OSM compatibles con cada subcategoría admitida del RNT. Las claves se
// normalizan igual que la subcategoría del registro (claveSubCategoria): con la clave
// escrita a mano, "FINCA TURISTICA (ALOJAMIENTO RURAL)" nunca coincidía con la clave
// normalizada del registro y ninguna finca alcanzaba la unión.
const COMPATIBILIDAD_BASE = Object.freeze({
  'HOTEL': ['hotel', 'guest_house', 'chalet'],
  'HOSTAL': ['hostel', 'guest_house', 'chalet'],
  'APARTAHOTEL': ['hotel', 'hostel', 'guest_house', 'chalet'],
  'GLAMPING': ['camp_site', 'chalet', 'alpine_hut', 'wilderness_hut'],
  'CAMPAMENTO': ['camp_site'],
  'CENTRO VACACIONAL': ['camp_site', 'hotel', 'guest_house'],
  'ALBERGUE': ['hostel', 'camp_site', 'alpine_hut'],
  'REFUGIO': ['alpine_hut', 'wilderness_hut', 'camp_site'],
  'FINCA TURISTICA (ALOJAMIENTO RURAL)': ['guest_house', 'chalet', 'camp_site', 'hotel'],
});

export const COMPATIBILIDAD = Object.freeze(Object.fromEntries(
  Object.entries(COMPATIBILIDAD_BASE)
    .map(([subCategoria, tipos]) => [claveSubCategoria(subCategoria), Object.freeze([...tipos])])
    .sort((a, b) => a[0].localeCompare(b[0])),
));

// Selección positiva: del registro solo salen los campos de la fuente (`CAMPOS_FUENTE`,
// en ese orden). Cualquier otra clave se queda fuera: los enlaces de una corrida anterior
// (`union`, `duplicados`, `candidato`...), un dato personal que colara en un JSON de
// entrada o una etiqueta de OpenStreetMap. A diferencia de una lista de exclusión, un
// campo nuevo e imprevisto nunca pasa. Los campos que faltan en la entrada no se inventan.
export function registroFuente(registro) {
  const salida = {};
  for (const campo of CAMPOS_FUENTE) salida[campo] = registro[campo];
  return salida;
}

export const UMBRAL_UNION = 0.72;
export const UMBRAL_DEBIL = 0.45;
export const DIFERENCIA_MINIMA = 0.1;
export const RADIO_DUPLICADO = 60;

const PESOS_CON_DIRECCION = { nombre: 0.6, direccion: 0.3, tipo: 0.1 };
const PESOS_SIN_DIRECCION = { nombre: 0.78, direccion: 0, tipo: 0.22 };
const TOPE_INCOMPATIBLE = 0.65;
const TOPE_DIRECCION_CONTRADICTORIA = 0.65;

export function puntuarNombre(a, b, ignoradas = null) {
  const na = normalizar(a);
  const nb = normalizar(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ca = nucleoNombre(a, ignoradas);
  const cb = nucleoNombre(b, ignoradas);
  if (!ca.length || !cb.length) return 0;
  const fa = ca.join(' ');
  const fb = cb.join(' ');
  if (fa === fb || [...ca].sort().join(' ') === [...cb].sort().join(' ')) return 0.85;
  const [menor, mayor] = ca.length <= cb.length ? [ca, cb] : [cb, ca];
  if (menor.every((w) => mayor.includes(w))) {
    const extra = mayor.length - menor.length;
    if (extra === 1) return menor.length >= 2 ? 0.8 : 0.75;
    if (extra === 2) return menor.length >= 2 ? 0.65 : 0.5;
    return menor.length >= 2 ? 0.35 : 0.2;
  }
  const comunes = ca.filter((w) => cb.includes(w)).length;
  const union = new Set([...ca, ...cb]).size;
  const jaccard = comunes / union;
  if (jaccard >= 0.75) return 0.6;
  if (jaccard >= 0.5) return 0.45;
  return 0;
}

// Tipos de OSM compatibles con la subcategoría, o null si la subcategoría no es una
// de las admitidas. La clave se normaliza: tildes, paréntesis, espacios y doble
// codificación de la fuente dan la misma clave.
export function tiposCompatibles(subCategoria) {
  return COMPATIBILIDAD[claveSubCategoria(subCategoria)] || null;
}

export function compatibilidadTipo(subCategoria, tourism) {
  const lista = tiposCompatibles(subCategoria);
  if (!lista) return 0;
  return lista.includes(tourism) ? 1 : 0;
}

export function direccionOsm(objeto) {
  return [objeto.calle, objeto.numero].filter((p) => typeof p === 'string' && p.trim()).join(' ');
}

// Puntúa un par registro de RNT y objeto de OSM. Devuelve null si no son
// candidatos (municipio distinto o nombre sin ninguna coincidencia).
export function puntuar(registro, objeto, ignoradas = null) {
  if (!municipiosIguales(registro.municipio, objeto.municipio)) return null;
  const nombre = puntuarNombre(registro.nombre, objeto.nombre, ignoradas);
  if (nombre <= 0) return null;
  const direccion = compararDireccion(registro.direccion, direccionOsm(objeto));
  const tipo = compatibilidadTipo(registro.subCategoria, objeto.tourism);
  const pesos = direccion === null ? PESOS_SIN_DIRECCION : PESOS_CON_DIRECCION;
  let confianza = pesos.nombre * nombre + pesos.direccion * (direccion ?? 0) + pesos.tipo * tipo;
  let tope = 1;
  if (tipo === 0) tope = Math.min(tope, TOPE_INCOMPATIBLE);
  if (direccion !== null && direccion < 0.3) tope = Math.min(tope, TOPE_DIRECCION_CONTRADICTORIA);
  confianza = Math.min(confianza, tope);
  const señales = ['nombre'];
  if (direccion !== null && direccion >= 0.75) señales.push('direccion');
  else if (direccion !== null && direccion >= 0.3) señales.push('direccion-parcial');
  if (tipo === 1) señales.push('tipo');
  return { confianza: redondear(confianza, 3), nombre, direccion, tipo, señales };
}

function tipoNumero(osm) {
  if (typeof osm !== 'string') return 'n';
  return osm[0];
}

function preferenciaOsm(a, b) {
  const rango = (o) => (tipoNumero(o.osm) === 'n' ? 0 : 1);
  if (rango(a) !== rango(b)) return rango(b) - rango(a);
  const datos = (o) => (o.edificio ? 1 : 0) + (Number.isFinite(o.habitaciones) ? 1 : 0) + (o.calle ? 1 : 0);
  if (datos(a) !== datos(b)) return datos(b) - datos(a);
  return String(a.osm).localeCompare(String(b.osm));
}

// Agrupa objetos de OSM que son el mismo lugar (mismo nombre normalizado en el
// mismo municipio y a menos de RADIO_DUPLICADO metros). Conserva un representante
// y anota los demás en `duplicados`.
export function deduplicarOsm(objetos, { radio = RADIO_DUPLICADO } = {}) {
  const grupos = [];
  const orden = [...objetos].sort(preferenciaOsm);
  const usados = new Set();
  for (const objeto of orden) {
    if (usados.has(objeto.osm)) continue;
    const nombreNorm = normalizar(objeto.nombre);
    const municipioNorm = normalizarMunicipio(objeto.municipio);
    const grupo = [objeto];
    if (nombreNorm && municipioNorm) {
      for (const otro of orden) {
        if (otro.osm === objeto.osm || usados.has(otro.osm)) continue;
        if (normalizar(otro.nombre) !== nombreNorm) continue;
        if (normalizarMunicipio(otro.municipio) !== municipioNorm) continue;
        if (distanciaMetros(objeto, otro) > radio) continue;
        grupo.push(otro);
      }
    }
    for (const o of grupo) usados.add(o.osm);
    const [representante, ...resto] = grupo;
    grupos.push({ ...representante, duplicados: resto.map((o) => o.osm) });
  }
  return grupos.sort((a, b) => String(a.osm).localeCompare(String(b.osm)));
}

// Calcula la unión de un registro con los objetos candidatos ya puntuados.
function decidir(puntuados, opciones) {
  const { umbralUnion, umbralDebil, diferenciaMinima, radio } = opciones;
  if (!puntuados.length) return { ubicacion: 'municipio', motivo: 'sin_candidato' };
  const orden = [...puntuados].sort((a, b) => b.puntaje.confianza - a.puntaje.confianza ||
    String(a.objeto.osm).localeCompare(String(b.objeto.osm)));
  const mejor = orden[0];
  if (mejor.puntaje.confianza < umbralDebil) {
    return { ubicacion: 'municipio', motivo: 'baja_confianza' };
  }
  const fuertes = orden.filter((p) => p.puntaje.confianza >= umbralUnion);
  if (!fuertes.length) {
    return {
      ubicacion: 'municipio',
      motivo: mejor.puntaje.tipo === 0 ? 'tipo_incompatible' : 'baja_confianza',
      candidato: { osm: mejor.objeto.osm, confianza: mejor.puntaje.confianza },
    };
  }
  if (fuertes.length === 1) {
    return { ubicacion: 'union', ganador: mejor };
  }
  const [primero, segundo] = fuertes;
  // Duplicados del mismo lugar: mismo nombre normalizado y cerca.
  const mismoNombre = normalizar(primero.objeto.nombre) === normalizar(segundo.objeto.nombre);
  const cerca = distanciaMetros(primero.objeto, segundo.objeto) <= radio;
  if (mismoNombre && cerca) {
    const preferido = [primero, ...fuertes.slice(1)].sort((a, b) => preferenciaOsm(a.objeto, b.objeto))[0];
    return { ubicacion: 'union', ganador: preferido, duplicados: fuertes.map((f) => f.objeto.osm).filter((id) => id !== preferido.objeto.osm) };
  }
  if (primero.puntaje.confianza - segundo.puntaje.confianza >= diferenciaMinima) {
    return { ubicacion: 'union', ganador: primero };
  }
  return {
    ubicacion: 'municipio',
    motivo: 'empate',
    ambiguos: fuertes.map((f) => f.objeto.osm),
  };
}

export function emparejar(registrosRnt, objetosOsm, opciones = {}) {
  const op = {
    umbralUnion: UMBRAL_UNION,
    umbralDebil: UMBRAL_DEBIL,
    diferenciaMinima: DIFERENCIA_MINIMA,
    radio: RADIO_DUPLICADO,
    ...opciones,
  };
  const excluidosOsm = {};
  for (const tipo of Object.keys(TIPOS_OSM_EXCLUIDOS)) excluidosOsm[tipo] = 0;
  const utiles = [];
  let osmSinMunicipio = 0;
  for (const objeto of objetosOsm) {
    if (Object.prototype.hasOwnProperty.call(TIPOS_OSM_EXCLUIDOS, objeto.tourism)) {
      excluidosOsm[objeto.tourism] += 1;
      continue;
    }
    if (!TIPOS_OSM.includes(objeto.tourism)) continue;
    if (!objeto.nombre || !String(objeto.nombre).trim()) continue;
    if (!municipioIgual(objeto.municipio)) { osmSinMunicipio += 1; continue; }
    utiles.push(objeto);
  }
  const osm = deduplicarOsm(utiles, { radio: op.radio }).map((o) => ({
    ...o,
    nombre: repararTexto(o.nombre).trim(),
  }));
  const indice = new Map();
  for (const objeto of osm) {
    const clave = normalizarMunicipio(objeto.municipio);
    if (!indice.has(clave)) indice.set(clave, []);
    indice.get(clave).push(objeto);
  }
  // Palabras geográficas que no distinguen un alojamiento de otro: el municipio
  // y el departamento del registro, más las variantes del municipio en el índice.
  const ignoradasPorClave = new Map();
  for (const clave of indice.keys()) {
    ignoradasPorClave.set(clave, new Set(clave.split(' ').filter((w) => w.length >= 3)));
  }
  const ignoradasPara = (registro, clave) => {
    const conjunto = new Set(ignoradasPorClave.get(clave) || []);
    for (const w of normalizar(registro.municipio).split(' ')) if (w.length >= 3) conjunto.add(w);
    for (const w of normalizar(registro.departamento).split(' ')) if (w.length >= 3) conjunto.add(w);
    return conjunto;
  };
  const registros = [];
  const usados = new Map();
  let excluidasViviendas = 0;
  let noAdmitidas = 0;
  for (const registro of registrosRnt) {
    if (esVivienda(registro)) { excluidasViviendas += 1; continue; }
    // La entrada directa (un JSON dado a `emparejar`) no pasa por `descargarRnt`: aquí
    // también solo entra un establecimiento de una subcategoría admitida.
    if (!esSubCategoriaAdmitida(registro)) { noAdmitidas += 1; continue; }
    const clave = normalizarMunicipio(registro.municipio);
    const candidatos = indice.get(clave) || [];
    const ignoradas = ignoradasPara(registro, clave);
    const puntuados = [];
    for (const objeto of candidatos) {
      if (!municipiosIguales(registro.municipio, objeto.municipio)) continue;
      const puntaje = puntuar(registro, objeto, ignoradas);
      if (puntaje) puntuados.push({ objeto, puntaje });
    }
    const decision = decidir(puntuados, op);
    // El nombre se conserva tal como viene de la fuente, sin filtro ni marcado.
    const salida = {
      ...registroFuente(registro),
      ubicacion: decision.ubicacion,
      union: null,
      motivo: null,
    };
    if (decision.ubicacion === 'union') {
      const g = decision.ganador;
      salida.union = {
        osm: g.objeto.osm,
        confianza: g.puntaje.confianza,
        metodo: g.puntaje.señales.join('+'),
      };
      const duplicados = [...new Set([...(decision.duplicados || []), ...(g.objeto.duplicados || [])])];
      if (duplicados.length) salida.duplicados = duplicados;
      usados.set(g.objeto.osm, (usados.get(g.objeto.osm) || 0) + 1);
    } else {
      salida.motivo = decision.motivo;
      if (decision.ambiguos) salida.ambiguos = decision.ambiguos;
      if (decision.candidato) salida.candidato = decision.candidato;
    }
    registros.push(salida);
  }
  const osmFinal = osm.map((o) => ({ ...o, conUnion: usados.has(o.osm) }));
  const resultado = {
    registros, osm: osmFinal,
    totales: { excluidasViviendas, noAdmitidas, excluidosOsm, osmSinMunicipio, osmConUnion: usados.size },
  };
  resultado.informe = construirInforme(resultado, { opciones: op });
  return resultado;
}

function municipioIgual(valor) {
  return !!normalizarMunicipio(valor);
}

function slug(texto) {
  return normalizar(texto).toLowerCase().replace(/\s+/g, '-') || 'sin-nombre';
}

function resumenDepartamentos(registros) {
  const mapa = new Map();
  for (const r of registros) {
    const clave = r.codDpto || '??';
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        codDpto: clave, departamento: r.departamento || 'SIN DEPARTAMENTO',
        rnt: 0, conUnion: 0, ambiguos: 0, soloMunicipio: 0,
      });
    }
    const d = mapa.get(clave);
    d.rnt += 1;
    if (r.ubicacion === 'union') d.conUnion += 1;
    else d.soloMunicipio += 1;
    if (r.motivo === 'empate') d.ambiguos += 1;
  }
  return [...mapa.values()]
    .map((d) => ({ ...d, porcentajeUbicado: redondear((d.conUnion / d.rnt) * 100, 1) }))
    // Como texto: un JSON de entrada puede traer el código como número, y eso lo rechaza
    // `validarCodDpto` antes de escribir, no aquí.
    .sort((a, b) => String(a.codDpto).localeCompare(String(b.codDpto)));
}

// Agregado por subcategoría admitida del RNT (sin identificadores). Todas las
// subcategorías aparecen, también las que no tienen registros, para que el informe
// muestre el alcance completo.
export function resumenSubCategorias(registros) {
  const conteo = new Map(SUBCATEGORIAS.map((s) => [claveSubCategoria(s), { subCategoria: s, rnt: 0, conUnion: 0 }]));
  for (const r of registros) {
    const entrada = conteo.get(claveSubCategoria(r.subCategoria));
    if (!entrada) continue;
    entrada.rnt += 1;
    if (r.ubicacion === 'union') entrada.conUnion += 1;
  }
  return [...conteo.values()]
    .map((c) => ({ ...c, porcentajeUbicado: c.rnt ? redondear((c.conUnion / c.rnt) * 100, 1) : 0 }))
    .sort((a, b) => a.subCategoria.localeCompare(b.subCategoria));
}

export function construirInforme(resultado, { rntMeta = {}, osmMeta = {}, opciones = {} } = {}) {
  const { registros, osm, totales } = resultado;
  const departamentos = resumenDepartamentos(registros);
  const subCategorias = resumenSubCategorias(registros);
  const suma = (campo) => departamentos.reduce((s, d) => s + d[campo], 0);
  return {
    fecha: new Date().toISOString().slice(0, 10),
    fuentes: {
      rnt: {
        url: FUENTE_RNT, autor: AUTOR_RNT, fecha: rntMeta.fecha || FECHA_RNT,
        licencia: LICENCIA_RNT, atribucion: ATRIBUCION_RNT, archivo: rntMeta.archivo || null,
      },
      osm: {
        url: 'https://www.openstreetmap.org', autor: '© OpenStreetMap contributors',
        fecha: osmMeta.fecha || null, licencia: 'ODbL 1.0',
        atribucion: '© OpenStreetMap contributors, ODbL 1.0', archivo: osmMeta.archivo || null,
      },
    },
    // Solo agregados: ninguno lleva identificadores de OSM ni de registros.
    umbrales: {
      union: opciones.umbralUnion ?? UMBRAL_UNION,
      debil: opciones.umbralDebil ?? UMBRAL_DEBIL,
      diferenciaMinima: opciones.diferenciaMinima ?? DIFERENCIA_MINIMA,
      radioDuplicado: opciones.radio ?? RADIO_DUPLICADO,
    },
    totales: {
      rnt: registros.length,
      conUnion: suma('conUnion'),
      ambiguos: suma('ambiguos'),
      soloMunicipio: suma('soloMunicipio'),
      porcentajeUbicado: registros.length ? redondear((suma('conUnion') / registros.length) * 100, 1) : 0,
      excluidasViviendas: totales.excluidasViviendas,
      noAdmitidas: totales.noAdmitidas,
      osmObjetos: osm.length,
      osmConUnion: totales.osmConUnion,
      osmDuplicados: osm.reduce((s, o) => s + (o.duplicados ? o.duplicados.length : 0), 0),
      osmSinMunicipio: totales.osmSinMunicipio,
      osmExcluidos: totales.excluidosOsm,
    },
    departamentos,
    subCategorias,
  };
}

// Registro del RNT tal como se publica en el archivo CC BY-SA: los campos de la
// fuente, más el resultado del emparejamiento sin ningún identificador de OSM (la
// unión, los duplicados, los ambiguos y el candidato se quedan en memoria). El enlace
// se reconstruye en memoria volviendo a ejecutar `emparejar` sobre los dos archivos.
export function registroPublicado(registro) {
  const salida = registroFuente(registro);
  salida.ubicacion = registro.ubicacion === 'union' ? 'union' : 'municipio';
  salida.motivo = typeof registro.motivo === 'string' ? registro.motivo : null;
  if (salida.ubicacion === 'union') {
    // Viniendo de `emparejar` la confianza está en `union`; viniendo de un archivo ya
    // publicado, en `confianza`. Publicar dos veces da el mismo registro.
    const confianza = registro.union ? registro.union.confianza : registro.confianza;
    const metodo = registro.union ? registro.union.metodo : registro.metodo;
    if (Number.isFinite(confianza)) salida.confianza = confianza;
    if (typeof metodo === 'string') salida.metodo = metodo;
  }
  const ambiguos = Array.isArray(registro.ambiguos) ? registro.ambiguos.length : registro.ambiguos;
  if (Number.isInteger(ambiguos) && ambiguos > 0) salida.ambiguos = ambiguos;
  const candidatoConfianza = registro.candidato ? registro.candidato.confianza : registro.candidatoConfianza;
  if (Number.isFinite(candidatoConfianza)) salida.candidatoConfianza = candidatoConfianza;
  return salida;
}

export function documentoRntSalida(registros, meta = {}) {
  return {
    bron: FUENTE_RNT,
    licentie: LICENCIA_RNT,
    autor: AUTOR_RNT,
    fuente: FUENTE_RNT,
    fecha: meta.fecha || FECHA_RNT,
    licencia: LICENCIA_RNT,
    atribucion: ATRIBUCION_RNT,
    alcance: 'Establecimientos de alojamiento turístico activos del RNT. Viviendas turísticas excluidas. '
      + 'Sin identificadores, geometría ni etiquetas de OpenStreetMap: el enlace con OSM (ODbL 1.0) '
      + 'se calcula en memoria comparando este archivo con el archivo osm aparte.',
    campos: [...COLUMNAS_PERMITIDAS],
    registros: registros.map(registroPublicado),
  };
}

const LIMITE_BYTES = 4_500_000;

export function escribirResultado(carpeta, resultado, meta = {}) {
  // Antes de crear la carpeta o el primer archivo: el código nombra cada archivo por
  // departamento, así que un codDpto que no sean dos dígitos detiene toda la escritura.
  validarCodDpto(resultado.registros);
  mkdirSync(join(carpeta, 'rnt'), { recursive: true });
  const porDepartamento = new Map();
  for (const r of resultado.registros) {
    const clave = r.codDpto;
    if (!porDepartamento.has(clave)) porDepartamento.set(clave, []);
    porDepartamento.get(clave).push(r);
  }
  const archivos = [];
  for (const [codDpto, filas] of [...porDepartamento.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    // Tamaño por acumulación: el documento sin registros más cada registro serializado
    // y su coma. Así el corte no vuelve a serializar el lote completo por cada fila.
    const bytesVacio = () => Buffer.byteLength(JSON.stringify(documentoRntSalida([], meta))) + 2;
    let bytes = bytesVacio();
    let parte = 1;
    let actual = [];
    const emitir = (lote) => {
      const nombre = `${codDpto}-${slug(filas[0].departamento)}${parte > 1 ? `-${parte}` : ''}.json`;
      const ruta = join(carpeta, 'rnt', nombre);
      const documento = documentoRntSalida(lote, meta);
      writeFileSync(ruta, JSON.stringify(documento) + '\n');
      archivos.push({ archivo: ruta, registros: lote.length });
    };
    for (const fila of filas) {
      const bytesFila = Buffer.byteLength(JSON.stringify(registroPublicado(fila))) + 1;
      if (actual.length && bytes + bytesFila > LIMITE_BYTES) {
        emitir(actual);
        actual = [];
        bytes = bytesVacio();
        parte += 1;
      }
      actual.push(fila);
      bytes += bytesFila;
    }
    if (actual.length) emitir(actual);
  }
  const informe = resultado.informe;
  writeFileSync(join(carpeta, 'informe.json'), JSON.stringify(informe, null, 1) + '\n');
  archivos.push({ archivo: join(carpeta, 'informe.json') });
  return archivos;
}

export function emparejarDocumentos(documentoRnt, documentoOsm, opciones = {}) {
  const resultado = emparejar(documentoRnt.registros, documentoOsm.objetos, opciones);
  const informe = construirInforme(resultado, {
    rntMeta: { fecha: documentoRnt.fecha, archivo: documentoRnt.fuente || documentoRnt.bron },
    osmMeta: { fecha: documentoOsm.fecha, archivo: documentoOsm.fuente || documentoOsm.bron },
    opciones,
  });
  return { ...resultado, informe };
}

function leerJson(ruta) {
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

async function principal(argv) {
  const opciones = { rnt: null, osm: null, salida: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--rnt') opciones.rnt = argv[++i];
    else if (a === '--osm') opciones.osm = argv[++i];
    else if (a === '--salida') opciones.salida = argv[++i];
    else throw new Error(`argumento desconocido: ${a}`);
  }
  if (!opciones.rnt || !opciones.osm || !opciones.salida) throw new Error('use --rnt ARCHIVO --osm ARCHIVO --salida CARPETA');
  const documentoRnt = leerJson(opciones.rnt);
  const documentoOsm = leerJson(opciones.osm);
  const resultado = emparejarDocumentos(documentoRnt, documentoOsm);
  const archivos = escribirResultado(opciones.salida, resultado, { fecha: documentoRnt.fecha });
  console.log(JSON.stringify({ informe: resultado.informe.totales, archivos }, null, 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  principal(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
