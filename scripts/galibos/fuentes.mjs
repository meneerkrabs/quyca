// Descarga verificada de la capa publicada y del mapa que le sirve de entrada.
// No modifica nada publicado: solo lee y comprueba sumas antes de usar un archivo.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

export const VIAS = 'https://meneerkrabs.github.io/quyca-vias/vias/v1/';
export const MAPA = 'https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/';
// Sumas publicadas por quienes generaron los archivos (README de quyca-vias y nacional.mjs).
export const SUMAS = {
  galibos: '21a254276a15c65811c9451719e0232aa8e0ddd4b7fe7fbf09953c5f53187c20',
  'vias/indice.json': '550c70487dbbb5464e75097d96b8120f3bcc32cfe863e4d147d902d1e32f8b07',
  'mapa/indice.json': '0b585cd03763066b5f9d71607306dff0938d12ce62ccf0c5840e014ce0df24c9',
};
export const sha256 = b => createHash('sha256').update(b).digest('hex');

export const carpeta = (nombre = 'quyca-galibos') => join(tmpdir(), nombre);

async function traer(url, intentos = 5) {
  let e;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw Error(`HTTP ${r.status} ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (err) { e = err; await new Promise(ok => setTimeout(ok, 500 * 2 ** i)); }
  }
  throw e;
}

// Devuelve los bytes de `ruta` relativa a `raiz`. Con `suma` se rechaza cualquier
// contenido distinto al publicado. Lo descargado se conserva en `cache` para no repetir peticiones.
export async function archivo(cache, raiz, ruta, suma) {
  const destino = join(cache, ruta);
  if (existsSync(destino)) {
    const b = readFileSync(destino);
    if (!suma || sha256(b) === suma) return b;
    throw Error(`Suma distinta en caché: ${ruta}`);
  }
  const b = await traer(new URL(ruta, raiz));
  if (suma && sha256(b) !== suma) throw Error(`SHA-256 no coincide: ${ruta}`);
  mkdirSync(join(destino, '..'), { recursive: true });
  writeFileSync(destino, b);
  return b;
}

export async function json(cache, raiz, ruta, suma) {
  return JSON.parse((await archivo(cache, raiz, ruta, suma)).toString('utf8'));
}

// Reúne todo lo necesario para los cruces de `galibos.json`: la capa de rasantes,
// las teselas QTS1 del mapa y los perfiles QV1 de cada tesela implicada.
export async function recopilar(cache = carpeta()) {
  mkdirSync(cache, { recursive: true });
  // Dos índices con el mismo nombre: cada fuente tiene su propia subcarpeta.
  const cv = join(cache, 'vias'), cm = join(cache, 'mapa');
  const galibos = await json(cv, VIAS, 'galibos.json', SUMAS.galibos);
  const vias = await json(cv, VIAS, 'indice.json', SUMAS['vias/indice.json']);
  const mapa = await json(cm, MAPA, 'indice.json', SUMAS['mapa/indice.json']);
  const teselas = new Map();
  for (const [id] of galibos) {
    if (teselas.has(id)) continue;
    const m = mapa.teselas.find(t => t.id === id), v = vias.teselas.find(t => t.id === id);
    if (!m || !v || v.archivo !== `t${id}.qv`) throw Error(`Tesela desconocida: ${id}`);
    teselas.set(id, {
      id, mapa: m, vias: v,
      qts: await archivo(cm, MAPA, m.archivo, m.sha256),
      qv1: await archivo(cv, VIAS, v.archivo, v.sha256),
    });
  }
  return { galibos, vias, mapa, teselas };
}
