import { limitado, suma } from '../continente/red.js';

export function barrio(leer) {
  const datos = new Map();
  function ver(ids, ahora) {
    for (const [id, item] of datos)
      if (!ids.includes(id)) {
        item.control.abort();
        datos.delete(id);
      }
    for (const id of ids) {
      const previo = datos.get(id);
      if (previo && (!previo.error || ahora < previo.reintento)) continue;
      const item = { control: new AbortController(), reintento: ahora + 5000 };
      datos.set(id, item);
      leer(id, item.control.signal).then(
        (lista) => {
          item.lista = lista;
        },
        (error) => {
          item.error = error;
        },
      );
    }
  }
  return { datos, ver };
}
const normal = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function buscar(filas, texto) {
  const palabras = normal(texto.trim()).split(/\s+/);
  const resultados = [];
  for (const [nombre, formato, municipio, x, z, tipo, restringido, estado, red, id] of filas) {
    const campos = normal(
      [
        nombre,
        formato,
        municipio,
        tipo,
        red,
        tipo === 'shop:supermarket' ? 'supermercado' : '',
        tipo === 'restaurant' ? 'restaurante' : '',
        tipo === 'place_of_worship' ? 'iglesia' : '',
      ].join(' '),
    );
    if (palabras.every((p) => campos.includes(p)))
      resultados.push({ nombre, formato, municipio, x, z, restringido, estado, red, id });
    if (resultados.length === 30) break;
  }
  return resultados;
}
export function fuente(url, firma) {
  const raiz = new URL(url.replace(/\/?$/, '/'), location.href);
  async function leer(archivo, max, hash, signal) {
    const res = await fetch(new URL(archivo, raiz), { signal });
    const b = await limitado(res, max);
    if (hash && (await suma(b)) !== hash) throw Error('SHA-256 de lugares');
    if (archivo.endsWith('.bin')) {
      const flujo = new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
      const contenido = await limitado(new Response(flujo), 6000000);
      return JSON.parse(new TextDecoder().decode(contenido));
    }
    return JSON.parse(new TextDecoder().decode(b));
  }
  let indice,
    turno = 0;
  const cache = new Map();
  async function abrir() {
    indice ??= leer('indice.json', 1800000, firma, AbortSignal.timeout(18000)).catch((error) => {
      indice = null;
      throw error;
    });
    const datos = await indice;
    if (datos.version !== 1 || Object.keys(datos.teselas).length !== 9958) throw Error('Versión de lugares');
    return datos;
  }
  const zona = barrio(async (id, signal) => {
    const t = (await abrir()).teselas[id];
    signal.throwIfAborted();
    if (t === null) return [];
    if (!t || t.bytes > 8000000) throw Error('Tesela inválida');
    const lista = await leer(
      id + '.json',
      t.bytes,
      t.sha256,
      AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    );
    if (!Array.isArray(lista)) throw Error('Lista inválida');
    return lista.filter((l) => !['cerrado', 'revisar'].includes(l.estado));
  });
  return {
    ...zona,
    async consultar(texto) {
      const ahora = ++turno;
      const lista = [];
      for (const t of (await abrir()).buscar) {
        if (ahora !== turno) return [];
        let solicitud = cache.get(t.archivo);
        if (!solicitud) {
          solicitud = leer(t.archivo, Math.min(t.bytes, 2000000), t.sha256, AbortSignal.timeout(30000)).catch(
            (e) => {
              cache.delete(t.archivo);
              throw e;
            },
          );
          cache.set(t.archivo, solicitud);
          if (cache.size > 2) cache.delete(cache.keys().next().value);
        }
        lista.push(...buscar(await solicitud, texto));
        if (lista.length >= 30) break;
      }
      return lista.slice(0, 30);
    },
  };
}
