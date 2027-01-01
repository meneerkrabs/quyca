// Compara las tablas limpias en memoria y devuelve un informe sin fusionar archivos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clave, haversine, agrupar500, validarCoordenada } from './comun.mjs';

const redondear1 = n => Math.round(n * 10) / 10;
const incrementar = (obj, k) => { obj[k] = (obj[k] || 0) + 1; };

// Dispersión máxima entre las casetas del mismo grupo, no la distancia a un punto oficial.
function dispersion(grupo) {
  let max = 0;
  for (let i = 0; i < grupo.length; i++) {
    for (let j = i + 1; j < grupo.length; j++) {
      max = Math.max(max, haversine(grupo[i], grupo[j]));
    }
  }
  return redondear1(max);
}

export function vincular({ ani, invias, osm }) {
  if (!osm || !Array.isArray(osm.casetas) || osm.casetas.length === 0) {
    throw new Error('La instantánea de OpenStreetMap no tiene casetas; no se puede vincular sin posiciones.');
  }
  for (const c of osm.casetas) validarCoordenada(c, `caseta ${c.tipo}/${c.id}`);
  const casetas = osm.casetas.map(c => ({ ...c, clave: clave(c.nombre) }));
  const osmPorClave = new Map();
  for (const c of casetas) {
    if (!c.clave) continue;
    if (!osmPorClave.has(c.clave)) osmPorClave.set(c.clave, []);
    osmPorClave.get(c.clave).push(c);
  }
  const inviasPorClave = new Map();
  for (const e of invias.estaciones) {
    if (!inviasPorClave.has(e.clave)) inviasPorClave.set(e.clave, []);
    inviasPorClave.get(e.clave).push(e);
  }

  const aniRes = {
    total: ani.estaciones.length,
    metodos: {},
    vinculos_invias: [],
    vinculos_osm: [],
    otros_admin: [],
    duplicados: [],
    sin_vinculo: [],
  };
  for (const e of ani.estaciones) {
    const k = e.clave || clave(e.nombre);
    const oficiales = inviasPorClave.get(k) || [];
    if (oficiales.length === 1) {
      const destino = oficiales[0];
      if (destino.administrador_codigo === 2) {
        incrementar(aniRes.metodos, 'invias_ani');
        aniRes.vinculos_invias.push({
          id: e.id, nombre: e.nombre, clave: k, clave_invias: destino.clave,
          id_invias: destino.id, administrador_codigo: destino.administrador_codigo,
          lat: destino.lat, lon: destino.lon, direccion: destino.direccion, estado: destino.estado,
        });
      } else {
        incrementar(aniRes.metodos, 'invias_otro_admin');
        aniRes.otros_admin.push({
          id: e.id, nombre: e.nombre, administrador: destino.administrador,
          administrador_codigo: destino.administrador_codigo, id_invias: destino.id,
        });
      }
      continue;
    }
    if (oficiales.length > 1) {
      incrementar(aniRes.metodos, 'invias_duplicado');
      aniRes.duplicados.push({
        id: e.id, nombre: e.nombre, coincidencias: oficiales.length,
        ids_invias: oficiales.map(o => o.id),
      });
      continue;
    }
    const mismos = osmPorClave.get(k) || [];
    if (mismos.length) {
      const grupos = agrupar500(mismos);
      if (grupos.length === 1) {
        incrementar(aniRes.metodos, 'osm_nombre');
        const cerca = mismos
          .map(c => ({ c, d: haversine(mismos[0], c) }))
          .sort((a, b) => a.d - b.d)[0];
        aniRes.vinculos_osm.push({
          id: e.id, nombre: e.nombre, clave: k, casetas: mismos.length,
          dispersion_m: dispersion(mismos),
          osm_tipo: cerca.c.tipo, osm_id: cerca.c.id, nombre_osm: cerca.c.nombre,
        });
      } else {
        incrementar(aniRes.metodos, 'osm_ambiguo');
      }
      continue;
    }
    incrementar(aniRes.metodos, 'sin_vinculo');
    aniRes.sin_vinculo.push({ id: e.id, nombre: e.nombre });
  }

  const invRes = {
    total: invias.estaciones.length,
    metodos: {},
    vinculos: [],
    conflictos: [],
    vecinos_sin_nombre: [],
    sin_osm_cerca: [],
  };
  for (const e of invias.estaciones) {
    const k = e.clave || clave(e.nombre);
    const mismos = (osmPorClave.get(k) || [])
      .map(c => ({ c, d: haversine(e, c) }))
      .filter(x => x.d <= 2000)
      .sort((a, b) => a.d - b.d);
    if (mismos.length) {
      const grupos = agrupar500(mismos.map(x => x.c));
      if (grupos.length > 1) {
        incrementar(invRes.metodos, 'ambiguo_nombre');
        continue;
      }
      incrementar(invRes.metodos, 'nombre_osm');
      const cerca = mismos[0];
      invRes.vinculos.push({
        id: e.id, nombre: e.nombre, clave: k, clave_osm: cerca.c.clave,
        osm_tipo: cerca.c.tipo, osm_id: cerca.c.id, nombre_osm: cerca.c.nombre,
        distancia_m: redondear1(cerca.d), grupos: grupos.length, casetas: mismos.length,
      });
      continue;
    }
    const cercano = casetas
      .map(c => ({ c, d: haversine(e, c) }))
      .sort((a, b) => a.d - b.d)[0];
    if (cercano.d <= 500) {
      if (!cercano.c.nombre) {
        incrementar(invRes.metodos, 'vecino_sin_nombre');
        invRes.vecinos_sin_nombre.push({
          id: e.id, nombre: e.nombre, clave: k, osm_tipo: cercano.c.tipo,
          osm_id: cercano.c.id, distancia_m: redondear1(cercano.d),
        });
      } else {
        incrementar(invRes.metodos, 'conflicto_nombre');
        invRes.conflictos.push({
          id: e.id, nombre: e.nombre, clave: k, clave_osm: cercano.c.clave,
          nombre_osm: cercano.c.nombre, osm_tipo: cercano.c.tipo, osm_id: cercano.c.id,
          distancia_m: redondear1(cercano.d),
        });
      }
    } else {
      incrementar(invRes.metodos, 'sin_osm_cerca');
      invRes.sin_osm_cerca.push({
        id: e.id, nombre: e.nombre, clave: k, distancia_m: redondear1(cercano.d),
        osm_mas_cercano: cercano.c.nombre || null, osm_tipo: cercano.c.tipo, osm_id: cercano.c.id,
      });
    }
  }
  return { ani: aniRes, invias: invRes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'datos');
  const leer = nombre => JSON.parse(fs.readFileSync(path.join(dir, nombre), 'utf8'));
  const informe = vincular({ ani: leer('ani-tarifas.json'), invias: leer('invias-peajes.json'), osm: leer('osm-casetas.json') });
  // Solo se imprime el resumen; no se escribe ninguna tabla fusionada.
  console.log(JSON.stringify({
    ani: { total: informe.ani.total, metodos: informe.ani.metodos },
    invias: { total: informe.invias.total, metodos: informe.invias.metodos },
  }, null, 2));
}
