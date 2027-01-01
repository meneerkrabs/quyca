import { limitado, suma } from '../continente/red.js';

// La proyección de juego no retiene direcciones ni metadatos repetidos de toda una ciudad.
// Una celda vecina basta para el radio de dibujo de 150 m. Se conservan los bytes
// de las demás celdas para cambiar de barrio sin volver a descargar la tesela.
export function vecindad(filas) {
  const grupos = new Map(),
    codificar = new TextEncoder(),
    leer = new TextDecoder();
  const clave = (x, z) => Math.floor(x / 320) * 10000 + Math.floor(z / 320);
  for (const l of filas) {
    if (l.centro || l.soloBusqueda || ['cerrado', 'revisar'].includes(l.estado)) continue;
    const k = clave(l.puerta?.[0] ?? l.x, l.puerta?.[1] ?? l.z);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos
      .get(k)
      .push([
        l.id,
        l.nombre,
        l.formato,
        l.tipo,
        l.estado,
        l.x,
        l.z,
        l.puerta,
        l.edificio,
        l.area,
        l.cristiano,
        l.red,
      ]);
  }
  for (const [k, a] of grupos) grupos.set(k, codificar.encode(JSON.stringify(a)));
  let anterior, lista;
  return (x, z) => {
    const k = clave(x, z);
    if (k === anterior) return lista;
    anterior = k;
    lista = [];
    for (const i of [-10000, 0, 10000])
      for (const j of [-1, 0, 1]) {
        const b = grupos.get(k + i + j);
        if (!b) continue;
        for (const [
          id,
          nombre,
          formato,
          tipo,
          estado,
          x,
          z,
          puerta,
          edificio,
          area,
          cristiano,
          red,
        ] of JSON.parse(leer.decode(b)))
          lista.push({ id, nombre, formato, tipo, estado, x, z, puerta, edificio, area, cristiano, red });
      }
    return lista;
  };
}
export function barrio(leer) {
  const datos = new Map();
  let px = 0,
    pz = 0;
  function ver(ids, ahora, x = 0, z = 0) {
    px = x;
    pz = z;
    for (const t of datos.values()) if (t.ver) t.lista = t.ver(x, z);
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
          if (typeof lista === 'function') {
            item.ver = lista;
            item.lista = lista(px, pz);
          } else item.lista = lista;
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
    return vecindad(lista);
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
