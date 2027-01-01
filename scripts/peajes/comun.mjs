// Funciones comunes para limpiar y comparar peajes sin mezclar las fuentes.

export function normalizarTexto(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

const ROMANOS = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6', VII: '7', VIII: '8', IX: '9' };
const PALABRAS_IGNORADAS = new Set(['PEAJE', 'ESTACION', 'CASETA', 'PUNTO', 'DE']);

export function clave(nombre) {
  const base = normalizarTexto(nombre).replace(/\([^)]*\)/g, ' ');
  const limpio = base.replace(/[^A-Z0-9]+/g, ' ').trim();
  return limpio.split(/\s+/).filter(Boolean)
    .filter(t => !PALABRAS_IGNORADAS.has(t))
    .map(t => ROMANOS[t] || t.replace(/^0+(\d+)$/, '$1'))
    .join(' ');
}

const RUMBOS = [
  ['NORORIENTE', 'nororiente'], ['NORESTE', 'noreste'], ['SUROCCIDENTE', 'suroccidente'],
  ['SUROESTE', 'suroeste'], ['SURORIENTE', 'suroriente'], ['NOROESTE', 'noroeste'],
  ['NORTE', 'norte'], ['SUR', 'sur'], ['ORIENTE', 'oriente'], ['OCCIDENTE', 'occidente'],
];

export function direccion(sentido) {
  const crudo = String(sentido || '').trim();
  if (!crudo) return 'desconocido';
  const texto = normalizarTexto(crudo)
    .replace(/\bNOR\s+ORIENTE\b/g, 'NORORIENTE')
    .replace(/\bNOR\s+OESTE\b/g, 'NOROESTE')
    .replace(/\bSUR\s+ORIENTE\b/g, 'SURORIENTE')
    .replace(/\bSUR\s+OESTE\b/g, 'SUROESTE');
  if (/AMBOS|BIDIRECCIONAL/.test(texto)) return 'ambos';
  const palabras = texto.split(/[^A-Z]+/).filter(Boolean);
  const secuencia = [];
  for (const palabra of palabras) {
    const hallado = RUMBOS.find(([termino]) => palabra === termino);
    if (hallado) secuencia.push(hallado[1]);
  }
  const distintos = [...new Set(secuencia)];
  if (distintos.length === 0) return 'otro';
  if (distintos.length === 1) return distintos[0];
  if (distintos.length === 2) {
    const [a, b] = distintos;
    const tieneAB = secuencia.some((x, i) => x === a && secuencia[i + 1] === b);
    const tieneBA = secuencia.some((x, i) => x === b && secuencia[i + 1] === a);
    if (tieneAB && tieneBA) return 'ambos';
    return secuencia.indexOf(a) < secuencia.indexOf(b) ? `${a}_${b}` : `${b}_${a}`;
  }
  return 'otro';
}

export function validarCoordenada(punto, etiqueta = 'punto') {
  if (!punto || typeof punto.lat !== 'number' || typeof punto.lon !== 'number' ||
      !Number.isFinite(punto.lat) || !Number.isFinite(punto.lon)) {
    throw new Error(`Coordenada inválida en ${etiqueta}: lat y lon deben ser números finitos.`);
  }
  if (punto.lat < -90 || punto.lat > 90 || punto.lon < -180 || punto.lon > 180) {
    throw new Error(`Coordenada fuera de rango en ${etiqueta}: lat=${punto.lat}, lon=${punto.lon}.`);
  }
  return punto;
}

export function haversine(a, b) {
  validarCoordenada(a, 'origen');
  validarCoordenada(b, 'destino');
  const radio = 6371000;
  const rad = d => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * radio * Math.asin(Math.sqrt(s));
}

// Agrupa posiciones a menos de 500 m sin cargar nada más que la lista recibida.
export function agrupar500(puntos, radio = 500) {
  if (!Array.isArray(puntos)) throw new Error('Se esperaba una lista de puntos para agrupar.');
  puntos.forEach((p, i) => validarCoordenada(p, `punto ${i}`));
  const padre = puntos.map((_, i) => i);
  const find = i => (padre[i] === i ? i : (padre[i] = find(padre[i])));
  for (let i = 0; i < puntos.length; i++) {
    for (let j = i + 1; j < puntos.length; j++) {
      if (Math.abs(puntos[i].lat - puntos[j].lat) > 0.01 || Math.abs(puntos[i].lon - puntos[j].lon) > 0.01) continue;
      if (haversine(puntos[i], puntos[j]) <= radio) {
        const a = find(i), b = find(j);
        if (a !== b) padre[a] = b;
      }
    }
  }
  const grupos = new Map();
  puntos.forEach((p, i) => {
    const r = find(i);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push(p);
  });
  return [...grupos.values()];
}
