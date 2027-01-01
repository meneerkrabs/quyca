// Funciones puras para comparar nombres, municipios y direcciones de alojamientos.
// Sin dependencias externas. Todo el texto va en español y sin raya larga.
// Estos ayudantes no leen archivos ni la red: solo transforman cadenas.

// El registro abierto de datos.gov.co guarda algunos textos con doble codificación
// (UTF-8 leído como latin1 o como Windows-1252): "TURÍSTICO" llega como "TURÃ\u008dSTICO"
// y "SOLEDÉN" como "SOLEDÃ‰N" (0x89 se convirtió en el signo de mil). Se repara antes
// de comparar.
const CP1252_A_BYTE = new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85],
  [0x2020, 0x86], [0x2021, 0x87], [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a],
  [0x2039, 0x8b], [0x0152, 0x8c], [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92],
  [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b], [0x0153, 0x9c],
  [0x017e, 0x9e], [0x0178, 0x9f],
]);

export function repararTexto(valor) {
  if (valor === null || valor === undefined) return '';
  let s = String(valor).normalize('NFC');
  if (/[\u00c2\u00c3\u00e2][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u203a\u20ac\u2122]/.test(s)) {
    const bytes = [];
    let posible = true;
    for (const caracter of s) {
      const codigo = caracter.codePointAt(0);
      if (codigo <= 0xff) bytes.push(codigo);
      else if (CP1252_A_BYTE.has(codigo)) bytes.push(CP1252_A_BYTE.get(codigo));
      else { posible = false; break; }
    }
    if (posible) {
      const intento = Buffer.from(bytes).toString('utf8');
      if (!intento.includes('\ufffd')) s = intento.normalize('NFC');
    }
  }
  return s;
}

// Mayúsculas, sin tildes ni puntuación, espacios simples.
export function normalizar(valor) {
  return repararTexto(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const SUFIJOS_LEGALES = new Set(['SA', 'SAS', 'LTDA', 'LIMITADA', 'EU', 'SCS', 'CIA', 'SOC', 'SOCIEDAD', 'ANONIMA']);

// Palabras que dicen qué clase de alojamiento es, no cómo se distingue de otros.
const PALABRAS_GENERICAS = new Set([
  'HOTEL', 'HOTELES', 'HOSTAL', 'HOSTALES', 'HOSTEL', 'HOSTELS', 'POSADA', 'POSADAS', 'CASA', 'CASAS', 'FINCA',
  'CAMPING', 'CAMPAMENTO', 'CAMPAMENTOS', 'GLAMPING', 'GLAMPINGS', 'CABANA', 'CABANAS', 'ALOJAMIENTO',
  'ALBERGUE', 'REFUGIO', 'HOSPEDAJE', 'HOSTERIA', 'HOSTERIAS', 'RESORT', 'INN', 'LODGE', 'SUITES', 'SUITE',
  'APARTAHOTEL', 'APARTAHOTELES', 'APARTAMENTO', 'APARTAMENTOS', 'APTO', 'ESTANCIA', 'VILLA', 'VILLAS',
  'HABITACIONES', 'HABITACION', 'TURISTICO', 'TURISTICA', 'RURAL', 'CAMPESTRE', 'ECO', 'ECOALDEA',
  'PARADOR', 'HOSPEDERIA', 'BOUTIQUE', 'CAFE', 'CAFETERO', 'CAFETERA',
]);

const CONECTORES = new Set(['EL', 'LA', 'LOS', 'LAS', 'DE', 'DEL', 'Y', 'E', 'EN', 'AL', 'A', 'LO', 'UN', 'UNA']);

export function palabrasNombre(nombre) {
  const limpio = repararTexto(nombre)
    .replace(/\bS\.?\s*A\.?\s*S\.?\b/gi, ' ')
    .replace(/\bS\.?\s*A\.?\b/gi, ' ')
    .replace(/\bLTDA\.?\b/gi, ' ');
  return normalizar(limpio).split(' ').filter(Boolean).filter((w) => !SUFIJOS_LEGALES.has(w));
}

// Parte distintiva del nombre: sin palabras genéricas, conectores ni palabras
// ignoradas (por ejemplo, el nombre del municipio o del departamento).
export function nucleoNombre(nombre, ignoradas = null) {
  return palabrasNombre(nombre).filter((w) => !PALABRAS_GENERICAS.has(w) && !CONECTORES.has(w) &&
    !(ignoradas && ignoradas.has(w)));
}

// Los nombres se usan tal como aparecen en la fuente, también cuando son de personas
// (decisión de Sander, 1 de enero de 2027, issue 176). No hay detección de nombres de
// persona ni filtro de nombres: la privacidad se garantiza pidiendo solo las columnas
// no personales del recurso (ver rnt.mjs) y copiando solo etiquetas permitidas de OSM
// (ver osm.py). Una heurística sobre el nombre no sustituye esa selección de campos.

// Variantes oficiales frecuentes en DANE frente a OpenStreetMap.
const ALIAS_MUNICIPIO = {
  'BOGOTA D C': 'BOGOTA',
  'SANTAFE DE BOGOTA': 'BOGOTA',
  'SANTAFE DE BOGOTA D C': 'BOGOTA',
  'SANTIAGO DE CALI': 'CALI',
  'SAN JOSE DE CUCUTA': 'CUCUTA',
  'SAN JUAN DE PASTO': 'PASTO',
  'SANTIAGO DE TOLU': 'TOLU',
  'CARTAGENA DE INDIAS': 'CARTAGENA',
  'CARTAGENA DE INDIAS D T Y C': 'CARTAGENA',
  'DISTRITO TURISTICO Y CULTURAL DE CARTAGENA DE INDIAS': 'CARTAGENA',
  'BARRANQUILLA': 'BARRANQUILLA',
  'DISTRITO ESPECIAL INDUSTRIAL Y PORTUARIO DE BARRANQUILLA': 'BARRANQUILLA',
  'SANTA MARTA': 'SANTA MARTA',
  'DISTRITO TURISTICO CULTURAL E HISTORICO DE SANTA MARTA': 'SANTA MARTA',
  'RIOHACHA': 'RIOHACHA',
  'DISTRITO ESPECIAL TURISTICO Y CULTURAL DE RIOHACHA': 'RIOHACHA',
  'SAN ANDRES': 'SAN ANDRES',
  'ARCHIPIELAGO DE SAN ANDRES PROVIDENCIA Y SANTA CATALINA': 'SAN ANDRES',
};

export function normalizarMunicipio(valor) {
  const palabras = normalizar(valor).split(' ').filter(Boolean);
  while (palabras.length > 1 &&
    ['DC', 'D', 'C', 'DISTRITO', 'CAPITAL', 'ESPECIAL'].includes(palabras[palabras.length - 1])) {
    palabras.pop();
  }
  let clave = palabras.join(' ');
  if (ALIAS_MUNICIPIO[clave]) clave = ALIAS_MUNICIPIO[clave];
  return clave;
}

export function municipiosIguales(a, b) {
  const na = normalizarMunicipio(a);
  return !!na && na === normalizarMunicipio(b);
}

const TIPOS_VIA = new Map([
  ['CALLE', 'CL'], ['CLL', 'CL'], ['CL', 'CL'], ['CALLEJON', 'CLJ'], ['CLJ', 'CLJ'],
  ['CARRERA', 'CR'], ['CRA', 'CR'], ['CR', 'CR'], ['CARRERAS', 'CR'],
  ['AVENIDA', 'AV'], ['AVDA', 'AV'], ['AV', 'AV'],
  ['DIAGONAL', 'DG'], ['DG', 'DG'],
  ['TRANSVERSAL', 'TV'], ['TRV', 'TV'], ['TV', 'TV'],
  ['CIRCULAR', 'CQ'], ['CQ', 'CQ'],
  ['AUTOPISTA', 'AU'], ['AUTO', 'AU'],
  ['MANZANA', 'MZ'], ['MZ', 'MZ'],
  ['VEREDA', 'VDA'], ['VDA', 'VDA'],
]);
const RUIDO_DIRECCION = new Set(['NRO', 'NO', 'NUM', 'NUMERO', 'N', 'NC', 'INTERIOR', 'INT', 'APTO', 'APARTAMENTO', 'BL', 'BLOQUE', 'TORRE', 'ED', 'EDIFICIO', 'PISO', 'LOCAL', 'FINC', 'FINCA', 'VIA']);

// Separa vía y números. Devuelve null cuando no hay números que comparar.
export function partirDireccion(texto) {
  const palabras = normalizar(texto).split(' ').filter(Boolean);
  if (!palabras.length) return null;
  let via = null;
  let km = null;
  const numeros = [];
  for (let i = 0; i < palabras.length; i++) {
    const w = palabras[i];
    if (w === 'KM' || w === 'KILOMETRO' || w === 'KILOMETROS') {
      const sig = palabras[i + 1];
      if (sig && /^\d+[A-Z]?$/.test(sig)) { km = sig; i++; }
      continue;
    }
    if (TIPOS_VIA.has(w)) { if (!via) via = TIPOS_VIA.get(w); continue; }
    if (RUIDO_DIRECCION.has(w)) continue;
    if (/^\d+[A-Z]?$/.test(w)) numeros.push(w);
  }
  if (km !== null) return { via: 'KM', n1: km, n2: null, n3: null, texto: palabras.join(' ') };
  if (!numeros.length) return null;
  return { via, n1: numeros[0], n2: numeros[1] ?? null, n3: numeros[2] ?? null, texto: palabras.join(' ') };
}

// Cuánto se parecen dos direcciones: 0 a 1, o null si no hay con qué comparar.
export function compararDireccion(a, b) {
  const da = partirDireccion(a);
  const db = partirDireccion(b);
  if (!da || !db) return null;
  if (da.via && db.via) {
    if (da.via !== db.via) {
      // Mismo par de números en otra vía: coincidencia débil.
      return da.n1 === db.n1 && da.n2 && da.n2 === db.n2 ? 0.35 : 0.1;
    }
    if (da.n1 !== db.n1) return 0.15;
    if (da.n2 && db.n2) {
      return da.n2 === db.n2 ? 0.95 : 0.5;
    }
    if (da.via === 'KM' && db.via === 'KM') return 0.95;
    return 0.85;
  }
  if (da.n1 === db.n1 && da.n2 && da.n2 === db.n2) return 0.6;
  return 0.1;
}

function redondear(valor, decimales) {
  const f = 10 ** decimales;
  return Math.round(valor * f) / f;
}

// Distancia aproximada en metros entre dos coordenadas (haversina).
export function distanciaMetros(a, b) {
  if (!a || !b) return Infinity;
  const R = 6371008.8;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export { redondear };
