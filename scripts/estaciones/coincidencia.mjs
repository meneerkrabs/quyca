import { FUENTE_PRI, claveEstacion } from './pri_historico.mjs';

export const AVISO_LICENCIAS =
  'Comparación local en memoria. No publicar ni redistribuir como base fusionada. '
  + 'PRI histórico: CC BY-SA 4.0 (Ministerio de Minas y Energía - MinEnergía, datos.gov.co gjy9-tpph). '
  + 'OpenStreetMap: ODbL 1.0, © OpenStreetMap contributors.';

export const FUENTE_OSM = Object.freeze({
  url: 'https://www.openstreetmap.org/copyright',
  autor: 'OpenStreetMap contributors',
  atribucion: '© OpenStreetMap contributors',
  licencia: 'ODbL 1.0',
  licencia_url: 'https://www.openstreetmap.org/copyright',
  filtro: 'amenity=fuel',
});

// Límite de Bogotá, Distrito Capital, en OpenStreetMap. El extracto debe reconstruirlo
// desde esta relación exacta; un límite ausente o de otra relación invalida el vínculo.
export const RELACION_BOGOTA = 12893646;
export const WIKIDATA_BOGOTA = 'Q2841';
// El vínculo solo compara estaciones históricas del municipio 11001 (Bogotá D.C.);
// cualquier registro PRI de otro municipio se rechaza en lugar de buscar coincidencias.
export const CODIGO_MUNICIPIO_BOGOTA = '11001';
export const AREA_LIMITE_KM2 = Object.freeze({ min: 1000, max: 2500 });
const TIPOS_OSM = new Set(['node', 'way', 'relation']);
const BBOX_COLOMBIA = Object.freeze({ lonMin: -82, lonMax: -66, latMin: -5, latMax: 16 });
const RADIO_TIERRA_M = 6371008.8;

const MARCAS = new Set([
  'TERPEL', 'BIOMAX', 'TEXACO', 'ESSO', 'MOBIL', 'PRIMAX', 'PETROBRAS', 'PETROMIL',
  'OCTANO', 'PUMA', 'ZEUSS', 'BRIO', 'SHELL', 'GAZEL', 'ECOS',
]);

const GENERICOS = new Set([
  'DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS', 'Y', 'E', 'EN', 'SAS', 'SA', 'LTDA', 'LIMITADA',
  'ESTACION', 'SERVICIO', 'SERVICIOS', 'COMBUSTIBLES', 'COMBUSTIBLE', 'LUBRICANTES',
  'EDS', 'ESE', 'DISTRIBUIDORA', 'COMERCIAL', 'MULTINACIONAL', 'TRANSPORTE', 'MASIVO',
  'CONNEXION', 'NO', 'NUM', 'NUMERO', 'INTERIOR', 'LOCAL', 'BOGOTA', 'D', 'C', 'A', 'S',
]);

const DEBILES = new Set([
  'CALLE', 'CARRERA', 'AVENIDA', 'DIAGONAL', 'TRANSVERSAL', 'SUR', 'NORTE', 'ORIENTE',
  'OCCIDENTE', 'ESTE', 'OESTE', 'AUTOPISTA', 'AUTOP', 'BIS', 'GAS', 'CIUDAD', 'PRINCIPAL',
  'SAN', 'SANTA', 'COMPANIA',
]);

const ABREV = {
  AVENIDA: 'AV', AVDA: 'AV', AV: 'AV',
  CARRERA: 'CRA', CRA: 'CRA', KRA: 'CRA', KR: 'CRA',
  CALLE: 'CL', CL: 'CL', CLL: 'CL',
  DIAGONAL: 'DG', DG: 'DG', DIAG: 'DG',
  TRANSVERSAL: 'TV', TRANSV: 'TV', TV: 'TV',
  AUTOPISTA: 'AUTOP', AUTOP: 'AUTOP',
};

export function normalizar(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export function tokensNombre(texto) {
  return normalizar(texto).split(' ').filter(x => x && x.length > 1 && !GENERICOS.has(x));
}

export function tokensDireccion(texto) {
  return normalizar(texto).split(' ').filter(Boolean).map(x => ABREV[x] ?? x)
    .filter(x => x !== 'NO' && x !== 'NUM' && x !== 'NUMERO');
}

export function numerosDireccion(tokens) {
  return new Set(tokens.filter(x => /^[0-9]+[A-Z]?$/.test(x)).map(x => x.replace(/[A-Z]$/, '')));
}

function marcasDe(...valores) {
  const salida = new Set();
  for (const valor of valores) {
    for (const token of normalizar(valor).split(' ')) if (token) salida.add(token);
  }
  return salida;
}

function exigir(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

// Las licencias y las fuentes se comprueban de forma exacta: CC BY-SA 4.0 para el PRI
// histórico y ODbL 1.0 para OpenStreetMap, cada una en su archivo, sin mezclarlas.
export function validarFuentes(pri, osm) {
  exigir(pri && typeof pri === 'object', 'Falta la fuente PRI histórica');
  exigir(pri.bron === FUENTE_PRI.url, `El campo bron del PRI debe ser exactamente ${FUENTE_PRI.url}, no ${JSON.stringify(pri.bron)}`);
  exigir(pri.licencia === FUENTE_PRI.licencia, `La licencia del PRI debe ser exactamente ${FUENTE_PRI.licencia}, no ${JSON.stringify(pri.licencia)}`);
  exigir(pri.licencia_url === FUENTE_PRI.licencia_url, `La licencia_url del PRI debe ser ${FUENTE_PRI.licencia_url}`);
  exigir(pri.autor === FUENTE_PRI.autor, `El autor institucional del PRI debe ser ${FUENTE_PRI.autor}`);
  exigir(pri.atribucion === FUENTE_PRI.atribucion, 'La atribución del PRI no corresponde a la fuente declarada');
  exigir(pri.endpoint === FUENTE_PRI.endpoint, 'El endpoint del PRI no corresponde con la fuente declarada');
  exigir(pri.licencia_comprobada_a_mano?.licenseId === FUENTE_PRI.licencia_comprobada_a_mano.licenseId,
    'La licencia del PRI debe constar como comprobada a mano (licenseId CC_40_BY_SA)');
  exigir(osm && typeof osm === 'object', 'Falta el extracto OSM');
  exigir(osm.url === FUENTE_OSM.url, `La url de la fuente OSM debe ser ${FUENTE_OSM.url}, no ${JSON.stringify(osm.url)}`);
  exigir(osm.licencia === FUENTE_OSM.licencia, `La licencia del extracto OSM debe ser exactamente ${FUENTE_OSM.licencia}, no ${JSON.stringify(osm.licencia)}`);
  exigir(osm.atribucion === FUENTE_OSM.atribucion, `La atribución del extracto OSM debe ser ${FUENTE_OSM.atribucion}`);
  exigir(osm.filtro === FUENTE_OSM.filtro, `El filtro del extracto OSM debe ser ${FUENTE_OSM.filtro}`);
  exigir(pri.licencia !== osm.licencia, 'Cada fuente debe conservar su propia licencia; no se mezclan');
  return true;
}

function rad(grados) {
  return (grados * Math.PI) / 180;
}

// Área geodésica aproximada de un anillo en metros cuadrados (fórmula de tur area).
function areaAnilloM2(anillo) {
  let total = 0;
  for (let i = 0; i < anillo.length - 1; i++) {
    const [lon1, lat1] = anillo[i];
    const [lon2, lat2] = anillo[i + 1];
    total += (rad(lon2) - rad(lon1)) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)));
  }
  return Math.abs((total * RADIO_TIERRA_M * RADIO_TIERRA_M) / 2);
}

export function areaKm2(geometria) {
  if (!geometria || !Array.isArray(geometria.coordinates)) return 0;
  const poligonos = geometria.type === 'Polygon' ? [geometria.coordinates]
    : geometria.type === 'MultiPolygon' ? geometria.coordinates : [];
  let metros = 0;
  for (const [exterior, ...huecos] of poligonos) {
    if (!Array.isArray(exterior)) continue;
    metros += areaAnilloM2(exterior) - huecos.reduce((suma, hueco) => suma + areaAnilloM2(hueco), 0);
  }
  return metros / 1e6;
}

function enAnillo(lon, lat, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if (((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)) dentro = !dentro;
  }
  return dentro;
}

export function enPoligono(lon, lat, geometria) {
  if (!geometria || lat == null || lon == null || !Number.isFinite(lon) || !Number.isFinite(lat)) return false;
  if (geometria.type === 'Polygon') {
    const [exterior, ...huecos] = geometria.coordinates;
    return enAnillo(lon, lat, exterior) && !huecos.some(hueco => enAnillo(lon, lat, hueco));
  }
  if (geometria.type === 'MultiPolygon') {
    return geometria.coordinates.some(poligono => enPoligono(lon, lat, { type: 'Polygon', coordinates: poligono }));
  }
  return false;
}

export function validarLimiteBogota(limite) {
  if (!limite || typeof limite !== 'object') {
    throw new Error(`Falta el límite de Bogotá: el extracto OSM debe traer limite_bogota de la relación ${RELACION_BOGOTA}`);
  }
  if (limite.relacion_id !== RELACION_BOGOTA) {
    throw new Error(`El límite de Bogotá debe venir de la relación OSM ${RELACION_BOGOTA}, no de ${JSON.stringify(limite.relacion_id)}`);
  }
  if (limite.wikidata !== WIKIDATA_BOGOTA) {
    throw new Error(`El límite de Bogotá debe tener wikidata exactamente ${WIKIDATA_BOGOTA}, no ${JSON.stringify(limite.wikidata)}`);
  }
  const geometria = limite.geometria;
  const poligonos = !geometria || !Array.isArray(geometria.coordinates) ? null
    : geometria.type === 'Polygon' ? [geometria.coordinates]
      : geometria.type === 'MultiPolygon' ? geometria.coordinates : null;
  if (!poligonos || !poligonos.length) {
    throw new Error('La geometría del límite de Bogotá debe ser un Polygon o MultiPolygon con coordenadas');
  }
  let vertices = 0;
  for (const anillos of poligonos) {
    exigir(Array.isArray(anillos) && anillos.length > 0, 'El polígono del límite de Bogotá no tiene anillos');
    exigir(anillos.length === 1, 'El límite de Bogotá no admite anillos interiores (huecos); se rechazan explícitamente');
    for (const anillo of anillos) {
      exigir(Array.isArray(anillo) && anillo.length >= 4, 'Un anillo del límite de Bogotá tiene menos de cuatro puntos');
      exigir(anillo.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), 'Un anillo del límite de Bogotá tiene coordenadas no finitas');
      const [x0, y0] = anillo[0];
      const [x1, y1] = anillo[anillo.length - 1];
      exigir(x0 === x1 && y0 === y1, 'Un anillo del límite de Bogotá no está cerrado');
      vertices += anillo.length;
    }
  }
  const area = areaKm2(geometria);
  if (!(area >= AREA_LIMITE_KM2.min && area <= AREA_LIMITE_KM2.max)) {
    throw new Error(`El área del límite de Bogotá (${Math.round(area)} km²) queda fuera de ${AREA_LIMITE_KM2.min} a ${AREA_LIMITE_KM2.max} km²: `
      + `la relación ${RELACION_BOGOTA} no se reconstruyó bien`);
  }
  return {
    relacion_id: RELACION_BOGOTA,
    nombre: typeof limite.nombre === 'string' ? limite.nombre : null,
    wikidata: limite.wikidata,
    area_km2: Math.round(area),
    vertices,
  };
}

export function validarEstacionOsm(estacion) {
  const e = estacion;
  exigir(e && TIPOS_OSM.has(e.tipo), `Tipo de elemento OSM inválido: ${JSON.stringify(e?.tipo)}; debe ser node, way o relation`);
  exigir(Number.isInteger(e.id) && e.id > 0, `Identificador OSM inválido para ${e.tipo}: ${JSON.stringify(e.id)}`);
  if (e.etiquetas !== undefined) {
    exigir(e.etiquetas !== null && typeof e.etiquetas === 'object' && !Array.isArray(e.etiquetas),
      `Las etiquetas de ${e.tipo} ${e.id} deben ser un objeto`);
  }
  if (e.lat == null && e.lon == null) {
    exigir(e.tipo === 'relation', `Coordenadas ausentes en ${e.tipo} ${e.id}`);
    return;
  }
  exigir(Number.isFinite(e.lat) && Number.isFinite(e.lon), `Coordenadas inválidas en ${e.tipo} ${e.id}: ${JSON.stringify(e.lat)}, ${JSON.stringify(e.lon)}`);
  exigir(e.lon >= BBOX_COLOMBIA.lonMin && e.lon <= BBOX_COLOMBIA.lonMax
    && e.lat >= BBOX_COLOMBIA.latMin && e.lat <= BBOX_COLOMBIA.latMax,
  `Coordenadas fuera de Colombia en ${e.tipo} ${e.id}: ${e.lat}, ${e.lon}`);
}

export function agruparEstacionesPri(pri) {
  const registros = Array.isArray(pri) ? pri : pri?.registros;
  if (!Array.isArray(registros)) throw new Error('El archivo PRI debe incluir registros agregados');
  const mapa = new Map();
  for (const r of registros) {
    const codigoMunicipio = String(r.codigo_municipio ?? '').trim();
    if (codigoMunicipio !== CODIGO_MUNICIPIO_BOGOTA) {
      throw new Error(`El vínculo solo admite estaciones históricas del municipio ${CODIGO_MUNICIPIO_BOGOTA} (Bogotá D.C.); `
        + `se encontró codigo_municipio ${JSON.stringify(r.codigo_municipio)}`);
    }
    const clave = claveEstacion(r);
    if (r.clave !== undefined && r.clave !== clave) throw new Error(`La clave de estación ${r.clave} no corresponde a sus campos (${clave})`);
    const bandera = textoObligatorio(r.bandera_historica ?? r.bandera, 'bandera_historica');
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        clave,
        nombre_comercial: r.nombre_comercial.trim(),
        direccion: r.direccion.trim(),
        municipio: r.municipio.trim(),
        departamento: r.departamento.trim(),
        codigo_municipio: String(r.codigo_municipio).trim(),
        codigo_departamento: String(r.codigo_departamento).trim(),
        banderas_historicas: [],
        periodo_min: r.periodo,
        periodo_max: r.periodo,
        precios_historicos: [],
      });
    }
    const estacion = mapa.get(clave);
    if (!estacion.banderas_historicas.includes(bandera)) estacion.banderas_historicas.push(bandera);
    estacion.periodo_min = Math.min(estacion.periodo_min, r.periodo);
    estacion.periodo_max = Math.max(estacion.periodo_max, r.periodo);
    estacion.precios_historicos.push({
      producto: r.producto,
      periodo: r.periodo,
      mes: r.mes,
      precio_min_historico: r.precio_min_historico ?? r.precio_min,
      precio_max_historico: r.precio_max_historico ?? r.precio_max,
      precio_promedio_historico: r.precio_promedio_historico ?? r.precio_promedio,
      filas_originales: r.filas_originales ?? r.filas,
    });
  }
  for (const estacion of mapa.values()) {
    estacion.banderas_historicas.sort();
    estacion.bandera_historica = estacion.banderas_historicas.join(' / ');
  }
  return [...mapa.values()];
}

function textoObligatorio(valor, campo) {
  if (typeof valor !== 'string' || !valor.trim()) throw new Error(`Campo de texto vacío: ${campo}`);
  return valor.trim();
}

function prepararPri(estacion) {
  const tokensNom = tokensNombre(estacion.nombre_comercial);
  const tokensDir = tokensDireccion(estacion.direccion);
  const marcasNormalizadas = new Set(estacion.banderas_historicas.map(normalizar).filter(Boolean));
  return {
    ...estacion,
    marcasNormalizadas,
    tokensNombre: tokensNom,
    setTokensNombre: new Set(tokensNom),
    tokensDir,
    numsDir: numerosDireccion(tokensDir),
  };
}

function prepararOsm(estacion, geometria) {
  const t = estacion.etiquetas ?? {};
  const nombre = t.name ?? '';
  const alterno = t.alt_name ?? '';
  const marca = t.brand ?? '';
  const operador = t.operator ?? '';
  const ciudad = t['addr:city'] ?? '';
  const calle = [t['addr:street'] ?? '', t['addr:housenumber'] ?? ''].join(' ');
  const tokensNom = tokensNombre([nombre, alterno].join(' '));
  const tokensDir = tokensDireccion(calle);
  return {
    tipo: estacion.tipo,
    id: estacion.id,
    lat: estacion.lat,
    lon: estacion.lon,
    nombre,
    marca,
    operador,
    direccion: calle.trim(),
    ciudad,
    geometria: estacion.geometria ?? 'punto_o_centroide',
    etiquetas: t,
    enBogota: enPoligono(estacion.lon, estacion.lat, geometria),
    tokensNombre: new Set(tokensNom),
    numsDir: numerosDireccion(tokensDir),
    marcas: marcasDe(nombre, marca, operador),
    tokensMarca: new Set(tokensNombre([marca, operador].join(' '))),
  };
}

function similitudNombre(pri, osm) {
  const a = pri.tokensNombre;
  const b = osm.tokensNombre;
  if (!a.length || !b.size) return { score: 0, comunes: [], discriminativos: [] };
  const comunes = [...pri.setTokensNombre].filter(x => b.has(x));
  if (!comunes.length) return { score: 0, comunes: [], discriminativos: [] };
  const discA = a.filter(x => !MARCAS.has(x) && !DEBILES.has(x));
  const discComunes = discA.filter(x => b.has(x));
  const iguales = a.length === b.size && a.every(x => b.has(x));
  if (iguales && a.length >= 2) return { score: 1, comunes, discriminativos: discComunes };
  if (discComunes.length) {
    const proporcion = discComunes.length / Math.max(1, discA.length);
    return { score: Math.min(0.9, 0.4 + 0.4 * proporcion), comunes, discriminativos: discComunes };
  }
  const utiles = comunes.filter(x => !MARCAS.has(x) && !DEBILES.has(x));
  if (utiles.length >= 2) return { score: 0.35, comunes, discriminativos: utiles };
  return { score: 0, comunes: [], discriminativos: [] };
}

function similitudDireccion(pri, osm) {
  if (!pri.numsDir.size || !osm.numsDir.size) return { score: 0, comunes: [] };
  const comunes = [...pri.numsDir].filter(x => osm.numsDir.has(x));
  if (!comunes.length) return { score: 0, comunes: [] };
  if (comunes.length >= 3) return { score: 0.95, comunes };
  if (comunes.length === 2) return { score: 0.75, comunes };
  return { score: 0.25, comunes };
}

function confianzaRelativa(puntaje) {
  if (puntaje >= 70) return 'alta';
  if (puntaje >= 45) return 'media';
  return 'baja';
}

function candidatoEntre(pri, osm) {
  const nombre = similitudNombre(pri, osm);
  const direccion = similitudDireccion(pri, osm);
  const marca = [...pri.marcasNormalizadas].some(m => osm.marcas.has(m) || osm.tokensMarca.has(m));
  const aceptar = nombre.score >= 0.5 || direccion.score >= 0.75 ||
    (marca && direccion.score >= 0.25) || (nombre.score >= 0.35 && marca);
  if (!aceptar) return null;
  const puntaje = Math.round(100 * Math.min(1, 0.6 * nombre.score + 0.3 * direccion.score + 0.1 * (marca ? 1 : 0)));
  const advertencias = [];
  if (!marca && pri.banderas_historicas.length) {
    advertencias.push(`La bandera histórica (${pri.bandera_historica}) no coincide con la marca u operador del extracto OSM; puede ser un cambio de marca o de estación.`);
  }
  if (nombre.score < 0.5) advertencias.push('El nombre OSM no confirma el nombre histórico; la coincidencia textual es parcial.');
  if (direccion.score < 0.75) advertencias.push('La dirección OSM no confirma el número de dirección histórico.');
  if (!osm.direccion) advertencias.push('El extracto OSM no trae dirección estructurada.');
  if (osm.geometria === 'centroide_aproximado') advertencias.push('La geometría de la relación OSM se resumió en un centroide aproximado.');
  return {
    estado_confirmacion: 'por confirmar',
    requiere_confirmacion: true,
    solo_historico: true,
    puntaje_relativo: puntaje,
    confianza_relativa: confianzaRelativa(puntaje),
    evidencia: {
      tokens_nombre_comunes: nombre.comunes,
      tokens_direccion_comunes: direccion.comunes,
      marca_historica_coincide: marca,
      ubicacion: 'dentro del límite de Bogotá del extracto OSM',
    },
    advertencias,
    pri_historico: {
      clave: pri.clave,
      nombre_comercial: pri.nombre_comercial,
      bandera_historica: pri.bandera_historica,
      banderas_historicas: pri.banderas_historicas,
      direccion: pri.direccion,
      municipio: pri.municipio,
      departamento: pri.departamento,
      periodo_min: pri.periodo_min,
      periodo_max: pri.periodo_max,
      precios_historicos: pri.precios_historicos,
    },
    osm: {
      tipo: osm.tipo,
      id: osm.id,
      lat: osm.lat,
      lon: osm.lon,
      nombre: osm.nombre,
      marca: osm.marca,
      operador: osm.operador,
      direccion: osm.direccion,
      ciudad: osm.ciudad,
      geometria: osm.geometria,
    },
    _orden: `${String(puntaje).padStart(3, '0')}|${osm.tipo}/${osm.id}`,
  };
}

function resumenPri(estacionPri) {
  return {
    clave: estacionPri.clave,
    nombre_comercial: estacionPri.nombre_comercial,
    bandera_historica: estacionPri.bandera_historica,
    banderas_historicas: estacionPri.banderas_historicas,
    direccion: estacionPri.direccion,
    municipio: estacionPri.municipio,
    departamento: estacionPri.departamento,
    periodo_min: estacionPri.periodo_min,
    periodo_max: estacionPri.periodo_max,
    precios_historicos: estacionPri.precios_historicos,
  };
}

// Compara en memoria dos archivos de fuentes distintas. Devuelve los candidatos para
// revisión en memoria; solo el informe agregado es admisible para publicar.
export function vincularEstaciones(pri, osm) {
  validarFuentes(pri, osm);
  exigir(osm && Array.isArray(osm.estaciones), 'El archivo OSM debe incluir estaciones');
  for (const estacion of osm.estaciones) validarEstacionOsm(estacion);
  exigir(Number.isInteger(osm.estadisticas?.en_bogota), 'El extracto OSM debe traer estadisticas.en_bogota del conteo hecho en Python');
  const limite = validarLimiteBogota(osm.limite_bogota);
  const geometria = osm.limite_bogota.geometria;
  const estacionesPri = agruparEstacionesPri(pri).map(prepararPri);
  const estacionesOsm = osm.estaciones.map(estacion => prepararOsm(estacion, geometria));
  const enBogota = estacionesOsm.filter(e => e.enBogota).length;
  if (enBogota !== osm.estadisticas.en_bogota) {
    throw new Error(`El conteo dentro de Bogotá difiere entre el extracto Python (${osm.estadisticas.en_bogota}) y el vínculo (${enBogota})`);
  }
  const candidatos = [];
  const sinCandidato = [];
  const conteoPorEstacion = new Map();

  for (const estacionPri of estacionesPri) {
    const encontrados = [];
    for (const estacionOsm of estacionesOsm) {
      if (!estacionOsm.enBogota) continue;
      const candidato = candidatoEntre(estacionPri, estacionOsm);
      if (candidato) encontrados.push(candidato);
    }
    encontrados.sort((a, b) => b.puntaje_relativo - a.puntaje_relativo || a._orden.localeCompare(b._orden));
    if (!encontrados.length) {
      sinCandidato.push({ estado_vinculo: 'sin candidato', solo_historico: true, pri_historico: resumenPri(estacionPri) });
      continue;
    }
    for (const candidato of encontrados) {
      if (encontrados.length > 1) {
        candidato.advertencias.push(`La estación histórica tiene ${encontrados.length} candidatos en OSM; hay ambigüedad y se requiere revisión.`);
      }
      delete candidato._orden;
      candidatos.push(candidato);
    }
    conteoPorEstacion.set(estacionPri.clave, encontrados.length);
  }

  const conCandidato = estacionesPri.length - sinCandidato.length;
  const ambiguas = [...conteoPorEstacion.values()].filter(n => n > 1).length;
  const maxCandidatos = Math.max(0, ...conteoPorEstacion.values());
  const confianza = { alta: 0, media: 0, baja: 0 };
  const coberturaConfianza = new Map();
  for (const estacionPri of estacionesPri) {
    const propios = candidatos.filter(c => c.pri_historico.clave === estacionPri.clave);
    if (!propios.length) {
      coberturaConfianza.set(estacionPri.clave, 'sin candidato');
      continue;
    }
    const mejor = propios.reduce((a, b) => b.puntaje_relativo > a.puntaje_relativo ? b : a);
    confianza[mejor.confianza_relativa]++;
    coberturaConfianza.set(estacionPri.clave, mejor.confianza_relativa);
  }
  const conConfianzaMediaOAlta = [...coberturaConfianza.values()].filter(v => v === 'media' || v === 'alta').length;
  const pct = (n, d) => d ? Math.round((1000 * n) / d) / 10 : 0;
  const mesesPri = pri.cobertura?.meses?.join(', ') ?? 'sin datos';
  const departamentosPri = pri.cobertura?.departamentos?.join(', ') ?? 'sin datos';
  const notaCoberturaPri = `La consulta agregada devolvió ${pri.cobertura?.estaciones ?? 0} estaciones, periodos ${mesesPri}, departamentos ${departamentosPri}; esta vista no aporta otra historia.`;

  const informe = {
    estado: 'candidatos por confirmar en memoria, sin publicar base fusionada',
    aviso_licencias: AVISO_LICENCIAS,
    candidatos_en_memoria: `La comparación se hace en memoria: los ${candidatos.length} pares candidatos y las ${sinCandidato.length} estaciones sin candidato no se escriben en ningún archivo. `
      + 'Para revisarlos, importa vincularEstaciones desde el módulo coincidencia.mjs; no se publica ninguna base fusionada.',
    fuentes: {
      pri: {
        bron: pri.bron,
        endpoint: pri.endpoint,
        titulo_conjunto: pri.titulo_conjunto ?? null,
        autor: pri.autor,
        atribucion: pri.atribucion,
        licencia: pri.licencia,
        licencia_url: pri.licencia_url,
        licencia_comprobada_a_mano: pri.licencia_comprobada_a_mano,
        fecha_consulta: pri.fecha_consulta,
        metodo_consulta: pri.metodo_consulta,
        consulta: pri.consulta,
        respuesta: pri.respuesta ?? null,
        cobertura: pri.cobertura,
        nota_historica: pri.nota_historica,
      },
      osm: {
        bron: osm.bron ?? null,
        url: osm.url ?? FUENTE_OSM.url,
        autor: osm.atribucion ?? FUENTE_OSM.atribucion,
        licencia: osm.licencia,
        licencia_url: osm.licencia_url ?? null,
        fecha_extraccion: osm.fecha_extraccion,
        pbf: osm.pbf ?? null,
        contenido_sha256: osm.contenido_sha256 ?? null,
        herramientas: osm.herramientas ?? null,
        filtro: osm.filtro ?? FUENTE_OSM.filtro,
        campos_seleccionados: osm.campos_seleccionados ?? null,
        nota_privacidad: osm.nota_privacidad ?? null,
        estadisticas: osm.estadisticas ?? null,
        en_bogota_python: osm.estadisticas.en_bogota,
      },
    },
    limite_bogota: limite,
    resumen: {
      estaciones_pri: estacionesPri.length,
      osm_en_bogota: enBogota,
      estaciones_con_candidato: conCandidato,
      estaciones_sin_candidato: sinCandidato.length,
      cobertura_porcentaje: pct(conCandidato, estacionesPri.length),
      estaciones_ambiguas: ambiguas,
      max_candidatos_por_estacion: maxCandidatos,
      pares_candidatos: candidatos.length,
      confianza_relativa_mejor_candidato: confianza,
      estaciones_con_confianza_media_o_alta: conConfianzaMediaOAlta,
      cobertura_media_o_alta_porcentaje: pct(conConfianzaMediaOAlta, estacionesPri.length),
    },
    incertidumbre: [
      notaCoberturaPri,
      'La fuente histórica no incluye coordenadas; el vínculo es textual y ningún candidato se considera confirmado.',
      'Los puntajes y la confianza relativa son heurísticos, no probabilidades calibradas.',
      'Nombres genéricos de marca, direcciones ausentes en OSM y objetos OSM duplicados producen ambigüedad.',
      'La comparación cubre solo estaciones OSM dentro del límite administrativo de Bogotá porque la fuente consultada solo trae Bogotá D.C.',
      'Los candidatos quedan en memoria y no se escriben como base fusionada; solo este informe agregado es admisible.',
    ],
  };
  return { informe, candidatos, sinCandidato, limite };
}
