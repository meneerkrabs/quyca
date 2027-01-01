import { leerIndice, cabecera } from '../teselas.js';

export async function limitado(res, max) {
  // La cabecera mide el transporte, que puede venir comprimido. El límite exacto se aplica al leer.
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > max * 1.01 + 1024) {
    await res.body?.cancel();
    throw Error(`HTTP ${res.status}`);
  }
  const bytes = new Uint8Array(max);
  let n = 0;
  for await (const parte of res.body) {
    if (n + parte.length > max) throw Error('Descarga demasiado grande');
    bytes.set(parte, n);
    n += parte.length;
  }
  return n === max ? bytes.buffer : bytes.buffer.slice(0, n);
}

export async function suma(b) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  return Array.from(hash, (x) => x.toString(16).padStart(2, '0')).join('');
}
export async function validar(b, t) {
  if (b.byteLength !== t.bytes) throw Error('Longitud incorrecta');
  const { ix, iz } = cabecera(b);
  if (ix !== t.ix || iz !== t.iz) throw Error('Tesela distinta');
  if ((await suma(b)) !== t.sha256) throw Error('SHA-256 incorrecto');
  return b;
}

// La caché es opcional. No compartir la caducidad de los recursos de la aplicación.
// Versión fija del mapa nacional. Las pruebas usan las muestras locales.
export const MAPA = 'https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/';
export function transporte(base, interpretar = leerIndice, sumaIndice) {
  const raiz = new URL((base || './data/teselas').replace(/\/?$/, '/'), location.href);
  const disco = globalThis.caches?.open('quyca-qts1-v2').catch(() => null);
  async function traer(t, signal) {
    const url = new URL(t?.archivo ?? 'indice.json', raiz);
    const clave = t ? new URL('./qts/' + t.sha256, location.href) : url;
    const cache = await disco;
    async function leer(res) {
      const b = await limitado(res, t?.bytes ?? 6000000);
      const valor = t ? await validar(b, t) : interpretar(JSON.parse(new TextDecoder().decode(b)));
      if (!t) {
        valor.suma = await suma(b);
        if (sumaIndice && valor.suma !== sumaIndice) throw Error('SHA-256 del índice incorrecto');
      }
      return { b, valor };
    }
    async function guardado() {
      try {
        const res = await cache?.match(clave);
        if (res) return (await leer(res)).valor;
      } catch {
        await cache?.delete(clave).catch(() => {});
      }
    }
    const hit = t && (await guardado());
    if (hit) return hit;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        cache: 'no-store',
        credentials: 'omit',
      });
      const { b, valor } = await leer(res);
      if (cache)
        try {
          await cache.put(clave, new Response(b));
          for (const k of (await cache.keys()).slice(0, -16)) await cache.delete(k);
        } catch {
          /* Sin cuota: jugar sin caché. */
        }
      return valor;
    } catch (e) {
      if (
        !t &&
        !signal.aborted &&
        e.name !== 'SyntaxError' &&
        (e instanceof TypeError || e.name === 'TimeoutError')
      ) {
        const previo = await guardado();
        if (previo) return previo;
      }
      throw e;
    }
  }
  return traer;
}
