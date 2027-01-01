#!/usr/bin/env node
// Genera el informe de los avisos de altura de quyca-vias vias/v1:
//   node scripts/galibos/informe.mjs --pbf RUTA/co.osm.pbf [--cache CARPETA] [--python RUTA] [--salida CARPETA]
// Descarga (con suma SHA-256) la capa publicada y las teselas del mapa v2026-12-30,
// reconstruye cada cruce, lee la evidencia de OpenStreetMap del extracto local y
// escribe informe-galibos.json e informe-galibos.md en la carpeta de salida.
// No modifica nada publicado ni el mapa: lo descargado queda en la caché temporal.
import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carpeta, SUMAS } from './fuentes.mjs';
import { reconstruir } from './reconstruir.mjs';
import { clasificar, evidenciaOsm, REGLAS, CLASES, PEATONAL } from './clasificar.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));

export function opciones(argv) {
  const o = { cache: carpeta(), salida: aqui, python: 'python3' };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--pbf') o.pbf = argv[++i];
    else if (k === '--cache') o.cache = argv[++i];
    else if (k === '--salida') o.salida = argv[++i];
    else if (k === '--python') o.python = argv[++i];
    else if (k === '--ayuda' || k === '-h') o.ayuda = true;
    else throw Error(`Opción desconocida: ${k}`);
  }
  return o;
}

async function sha256Archivo(ruta) {
  return new Promise((ok, mal) => {
    const h = createHash('sha256');
    createReadStream(ruta).on('data', b => h.update(b)).on('end', () => ok(h.digest('hex'))).on('error', mal);
  });
}

const con = (n, d = 2) => Number(n).toFixed(d).replace('.', ',');

export async function generar({ pbf, cache, python = 'python3', salida = aqui }) {
  if (!pbf) throw Error('Falta --pbf: ruta al extracto local de OpenStreetMap');
  mkdirSync(cache, { recursive: true });
  const { registros, estadisticas, fuentePbf } = await reconstruir(cache);
  if (estadisticas.sin_cruce) throw Error(`Reconstrucción incompleta: ${JSON.stringify(estadisticas)}`);
  // Evidencia de OSM: una lectura del extracto local en tres pasadas acotadas.
  const entrada = join(cache, 'entrada-osm.json');
  const evidencia = join(cache, 'evidencia-osm.json');
  const vias = [...new Set(registros.flatMap(r => [r.obra.id, r.inferior.id]))].sort();
  writeFileSync(entrada, JSON.stringify({ vias }));
  const r = spawnSync(python, [join(aqui, 'evidencia_osm.py'), pbf, entrada, evidencia], { encoding: 'utf8' });
  if (r.status !== 0) throw Error(`evidencia_osm.py falló: ${r.stderr || r.stdout}`);
  const osm = JSON.parse(readFileSync(evidencia, 'utf8'));
  if (osm.faltan?.length) throw Error(`Vías ausentes en el extracto: ${osm.faltan.slice(0, 5).join(', ')}`);
  const pbfSha = await sha256Archivo(pbf);

  for (const reg of registros) {
    reg.osm = evidenciaOsm(reg, osm);
    Object.assign(reg, clasificar(reg));
  }
  // Los registros del mismo cruce comparten la clasificación del primero: describen
  // el mismo punto con los mismos hechos; solo cambian los segmentos que se cruzan.
  for (const reg of registros) {
    const primero = registros[reg.grupo];
    if (primero === reg) continue;
    for (const k of ['clase', 'regla', 'certeza', 'severidad', 'motivo', 'referencia', 'falta']) reg[k] = primero[k];
  }
  const resumen = { total: registros.length, clases: {}, reglas: {}, certezas: {}, severidades: {}, cruces: estadisticas.cruces_distintos };
  for (const c of CLASES) resumen.clases[c] = registros.filter(x => x.clase === c).length;
  for (const reg of registros) {
    resumen.reglas[reg.regla] = (resumen.reglas[reg.regla] || 0) + 1;
    resumen.certezas[reg.certeza] = (resumen.certezas[reg.certeza] || 0) + 1;
    resumen.severidades[reg.severidad] = (resumen.severidades[reg.severidad] || 0) + 1;
  }
  const tipo = x => `${x.tunel ? 'túnel' : 'puente'} ${PEATONAL.has(x.obra.tipo) ? 'peatonal' : 'de calzada'} sobre ${PEATONAL.has(x.inferior.tipo) ? 'vía peatonal' : 'calzada'}`;
  const porClaseTipo = CLASES.map(c => ({
    clase: c,
    tipos: [...new Set(registros.map(tipo))].sort().map(t => ({ tipo: t, n: registros.filter(x => x.clase === c && tipo(x) === t).length })).filter(x => x.n),
  }));
  const informe = {
    bron: '© OpenStreetMap contributors (extracto Geofabrik del 30 de diciembre de 2026: vías y topología); capa quyca-vias vias/v1 y mapa quyca-mapa v2026-12-30 (rasantes derivadas de Copernicus GLO-30, © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS de la Unión Europea y ESA)',
    licentie: 'ODbL 1.0 para vectores y costa; condiciones de Copernicus (artículo 6) para el relieve derivado. Sin aval oficial.',
    capa: 'vias/v1', mapa: 'v2026-12-30',
    sumas: {
      galibos_json: SUMAS.galibos, vias_indice_json: SUMAS['vias/indice.json'], mapa_indice_json: SUMAS['mapa/indice.json'],
      osm_pbf_sha256: pbfSha, osm_pbf_esperado: fuentePbf ?? null,
    },
    reglas: {
      ...REGLAS,
      clases: {
        galibo_bajo: 'la rasante publicada deja menos separación de la que exige la vía inferior o la bóveda del túnel queda al descubierto',
        error_de_datos: 'el aviso no describe un paso a desnivel: la topología o el trazado de OSM contradicen el cruce',
        sin_problema: 'la separación cumple la referencia real o no afecta a ningún vehículo',
      },
    },
    reconstruccion: estadisticas,
    resumen, por_clase_tipo: porClaseTipo,
    registros: registros.map(x => ({
      registro: x.registro, tesela: x.tesela, lat: x.lat, lon: x.lon, x: x.x, z: x.z, tunel: x.tunel,
      obra: x.obra, inferior: x.inferior,
      holgura: +x.holgura.toFixed(3), holgura_recalculada: x.holgura_recalculada, diferencia: x.diferencia,
      cota_obra: x.cota_obra, cota_inferior: x.cota_inferior, dem: x.dem, dem_mediana5: x.dem_mediana5,
      cruce: x.cruce, grupo: x.grupo, repite: x.repite, veces: x.veces,
      osm: x.osm, clase: x.clase, regla: x.regla, certeza: x.certeza, severidad: x.severidad,
      referencia: x.referencia ?? null, falta: x.falta ?? null, motivo: x.motivo,
    })),
  };
  mkdirSync(salida, { recursive: true });
  writeFileSync(join(salida, 'informe-galibos.json'), JSON.stringify(informe, null, 1));
  writeFileSync(join(salida, 'informe-galibos.md'), markdown(informe));
  return informe;
}

function markdown(inf) {
  const L = [], t = inf.resumen, s = inf.sumas;
  L.push('# Avisos de altura de la capa vias/v1');
  L.push('');
  L.push(`Revisión uno por uno de los ${t.total} registros de \`galibos.json\` de la capa publicada [quyca-vias vias/v1](https://meneerkrabs.github.io/quyca-vias/vias/v1/galibos.json), hecha desde los archivos publicados y del extracto de OpenStreetMap con el que se construyó el mapa v2026-12-30. No se modificó ninguna capa publicada ni el mapa.`);
  L.push('');
  L.push('## Resultado');
  L.push('');
  L.push(`Los ${t.total} registros corresponden a ${t.cruces} cruces distintos (${inf.reconstruccion.registros_repetidos} registros repiten el mismo cruce: la detección de quyca-vias recorre celdas de 32 m y registra el cruce una vez por celda, y también al tocar un vértice; el README de la capa ya lo advierte).`);
  L.push('');
  L.push('| Clase | Registros | Qué significa |');
  L.push('|---|---:|---|');
  L.push(`| \`galibo_bajo\` | ${t.clases.galibo_bajo} | La rasante publicada deja menos separación de la que exige la vía inferior, o la bóveda del túnel queda al descubierto. |`);
  L.push(`| \`error_de_datos\` | ${t.clases.error_de_datos} | El aviso no describe un paso a desnivel real: la topología o el trazado de OSM contradicen el cruce. |`);
  L.push(`| \`sin_problema\` | ${t.clases.sin_problema} | La separación cumple la referencia real o no afecta a ningún vehículo. |`);
  L.push('');
  L.push(`- Certeza: ${Object.entries(t.certezas).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  L.push(`- Severidad: ${Object.entries(t.severidades).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  L.push(`- Reglas: ${Object.entries(t.reglas).sort((a, b) => b[1] - a[1]).map(([k, v]) => `\`${k}\` ${v}`).join(', ')}.`);
  L.push('');
  L.push(`Comprobación: se recalcularon los cruces de las ${inf.reconstruccion.teselas} teselas implicadas con la misma geometría, subdivisión de 18 m y detección de intersecciones que el proceso nacional, usando las cotas publicadas en los perfiles QV1. Los ${inf.reconstruccion.reconstruidos} registros se encontraron de nuevo y la mayor diferencia con la lista publicada es de ${con(inf.reconstruccion.diferencia_maxima_m, 4)} m (redondeo de las cotas QV1 a milímetros). En esas teselas el algoritmo encuentra ${inf.reconstruccion.cruces_en_teselas} cruces; ${inf.reconstruccion.cruces_fuera_de_lista} no están en la lista porque su holgura supera el umbral de 6,4 m o quedan a menos de 4 m del extremo de la obra.`);
  L.push('');
  L.push('## Cómo se clasificó');
  L.push('');
  L.push('Para cada registro se miden las cotas y la altura libre en el punto exacto del aviso y se cruzan con la evidencia de OpenStreetMap (etiquetas, nodos compartidos, rutas de autobús) y con el relieve de la tesela:');
  L.push('');
  L.push(`1. **Topología**: si la obra es un atajo entre dos nodos de la misma vía inferior, o si las dos vías comparten un nodo a ${con(REGLAS.nodo_cruce, 1)} m o menos del cruce, en OSM están unidas justo donde el modelo supone un paso a desnivel. \`error_de_datos\`, certeza alta.`);
  L.push(`2. **Trazado paralelo** (ángulo menor de ${REGLAS.angulo_paralelo} grados): el cruce es un roce en planta y no un cruce transversal. \`error_de_datos\`, certeza alta.`);
  L.push(`3. **Túneles**: la holgura publicada es la cobertura sobre la bóveda. Si es negativa, el túnel queda por encima de la vía de superficie (\`galibo_bajo\`, invertido). Si la cobertura alcanza la bóveda de ${con(REGLAS.tunel_boveda, 1)} m que dibuja el juego (\`src/continente/malla.js\`), con ${con(REGLAS.tunel_tolerancia, 1)} m de tolerancia, es \`sin_problema\`. La bóveda de ${con(REGLAS.tunel_boveda, 1)} m es una hipótesis del juego, no una medición de campo. Si no llega, se mira el relieve en el cruce: si queda por encima de la bóveda, el túnel está enterrado en el juego (\`sin_problema\`, certeza media por el DEM de 30 m); si no, la bóveda sobresale del terreno (\`galibo_bajo\`, certeza media).`);
  L.push(`4. **Puentes**: la referencia es el \`maxheight\` de la vía inferior en OSM si existe, y si no ${con(REGLAS.altura_calle, 1)} m, el valor más frecuente en esas vías; ${con(REGLAS.altura_peaton, 1)} m si la vía inferior es peatonal. Igual o por encima de la referencia, \`sin_problema\`. Por debajo, \`galibo_bajo\`, con severidad \`bloquea_bus\` si no pasa el bus del juego (${con(REGLAS.bus)} m de techo), \`aprieta_bus\` si pasa con menos de ${con(REGLAS.bus_pasa - REGLAS.bus)} m de margen, \`bajo_referencia\` si el bus pasa pero el tablero queda bajo la referencia, o \`bloquea_peaton\` si no pasa una persona (${con(REGLAS.peaton_pasa, 1)} m).`);
  L.push(`5. El objetivo de la lista publicada es de ${con(REGLAS.objetivo, 1)} m (5,5 m libres más 0,9 m de tablero, según \`red.mjs\` de quyca-vias). Lo que queda entre la referencia real y ese objetivo es \`sin_problema\`: el aviso refleja el margen del modelo y no un problema de altura.`);
  L.push('');
  L.push('| Clase | Tipo | Registros |');
  L.push('|---|---|---:|');
  const nombre = { galibo_bajo: 'gálibo bajo', error_de_datos: 'error de datos', sin_problema: 'sin problema' };
  for (const c of inf.por_clase_tipo) for (const x of c.tipos) L.push(`| ${nombre[c.clase]} | ${x.tipo} | ${x.n} |`);
  L.push('');
  L.push('## Casos de `error_de_datos`');
  L.push('');
  L.push('| # | Tesela | Obra | Inferior | Holgura | Regla | Motivo |');
  L.push('|---:|---|---|---|---:|---|---|');
  for (const r of inf.registros.filter(x => x.clase === 'error_de_datos')) L.push(`| ${r.registro} | ${r.tesela} | ${r.obra.tipo} ${r.obra.id} | ${r.inferior.tipo} ${r.inferior.id} | ${con(r.holgura)} m | ${r.regla} | ${r.motivo} |`);
  L.push('');
  L.push('## Casos de `galibo_bajo`');
  L.push('');
  L.push('Ordenados por altura libre creciente. Los registros repetidos del mismo cruce aparecen juntos.');
  L.push('');
  L.push('| # | Tesela | Obra | Inferior | Holgura | Ref. | Falta | Severidad | Certeza | Motivo |');
  L.push('|---:|---|---|---|---:|---:|---:|---|---|---|');
  for (const r of inf.registros.filter(x => x.clase === 'galibo_bajo').sort((a, b) => a.holgura - b.holgura || a.registro - b.registro))
    L.push(`| ${r.registro} | ${r.tesela} | ${r.obra.tipo} ${r.obra.id}${r.obra.nombre ? ' (' + r.obra.nombre + ')' : ''} | ${r.inferior.tipo} ${r.inferior.id}${r.inferior.nombre ? ' (' + r.inferior.nombre + ')' : ''} | ${con(r.holgura)} m | ${r.referencia !== null ? con(r.referencia) + ' m' : '-'} | ${r.falta !== null ? con(r.falta) + ' m' : '-'} | ${r.severidad} | ${r.certeza} | ${r.motivo} |`);
  L.push('');
  L.push('## Fuentes y licencias');
  L.push('');
  L.push(`- Lista de avisos: \`https://meneerkrabs.github.io/quyca-vias/vias/v1/galibos.json\`, SHA-256 \`${s.galibos_json}\`. © OpenStreetMap contributors, ODbL 1.0; rasantes derivadas de Copernicus GLO-30 (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS de la Unión Europea y ESA, condiciones del artículo 6), sin aval oficial.`);
  L.push(`- Índice de rasantes: \`vias/v1/indice.json\`, SHA-256 \`${s.vias_indice_json}\`. Mismo origen y licencia.`);
  L.push(`- Mapa de entrada: \`quyca-mapa/mapa/v2026-12-30/indice.json\`, SHA-256 \`${s.mapa_indice_json}\`; teselas QTS1 con © OpenStreetMap contributors (ODbL 1.0) y Copernicus GLO-30.`);
  L.push(`- Extracto local de OpenStreetMap \`colombia-261230.osm.pbf\`, SHA-256 \`${s.osm_pbf_sha256}\`, ${s.osm_pbf_sha256 === s.osm_pbf_esperado ? 'idéntico al que declara el mapa (`fuentes.osm.pbf`)' : 'distinto del que declara el mapa (`fuentes.osm.pbf`: ' + s.osm_pbf_esperado + ')'}. Solo lectura: etiquetas de las vías, coordenadas de sus nodos y etiquetas de relaciones de rutas de autobús.`);
  L.push('- Código del juego: `src/models/vehicles/body.js` (techo del bus), `src/continente/malla.js` (bóveda del túnel), `src/continente/vias.js` (lectura QV1), rama `continente`.');
  L.push('');
  L.push('## Limitaciones');
  L.push('');
  L.push(`- La altura real de cada obra no se midió en campo. La referencia es el \`maxheight\` publicado en OSM, presente en las vías inferiores de ${inf.registros.filter(r => r.osm.inferior.maxheight).length} registros, o el valor habitual de 4,5 m; sin \`maxheight\` la certeza es media cuando la falta es menor de 0,3 m.`);
  L.push('- La bóveda de 5,8 m es la altura que dibuja el juego (`src/continente/malla.js`), una hipótesis del juego y no una medición de campo.');
  L.push('- El relieve Copernicus GLO-30 tiene celdas de unos 31 m; en laderas urbanas una muestra puede quedar decenas de metros por debajo de la vía. Solo se usó para decidir si la bóveda de un túnel queda enterrada, siempre con certeza media. Los registros 107 y 375 (`boveda_bajo_dem`) dependen solo de ese DEM aproximado; su clasificación es una hipótesis del juego y no una medición de campo.');
  L.push('- OpenStreetMap puede tener errores de etiquetado que no se distinguen sin visita (puentes que son alcantarillas, túneles que son pasos cubiertos, nodos compartidos por descuido). Los casos dudosos llevan certeza media.');
  L.push('- Varios registros pueden describir el mismo cruce; se cuentan los 416 registros y se agrupan en sus cruces.');
  L.push('- Este informe solo mide y clasifica: no corrigió la capa publicada ni el mapa.');
  L.push('');
  L.push('## Reproducir');
  L.push('');
  L.push('```sh');
  L.push('node scripts/galibos/informe.mjs --pbf RUTA/colombia-261230.osm.pbf');
  L.push('node --test test/galibos.test.mjs');
  L.push('```');
  L.push('');
  L.push('La primera orden descarga en la carpeta temporal de la sesión (`$TMPDIR/quyca-galibos`) la lista, los índices y las 96 teselas implicadas con sus perfiles QV1, comprueba las sumas SHA-256, reconstruye los cruces y ejecuta `evidencia_osm.py` (necesita pyosmium) sobre el extracto local. No escribe fuera de la caché y de los dos archivos del informe.');
  L.push('');
  L.push('## Tabla completa');
  L.push('');
  L.push('| # | Tesela | Lat, Lon | Obra | Inferior | Holgura | Clase | Regla | Certeza |');
  L.push('|---:|---|---|---|---|---:|---|---|---|');
  for (const r of inf.registros) L.push(`| ${r.registro} | ${r.tesela} | ${r.lat.toFixed(5)}, ${r.lon.toFixed(5)} | ${r.obra.tipo} ${r.obra.id} | ${r.inferior.tipo} ${r.inferior.id} | ${con(r.holgura)} m | ${r.clase} | ${r.regla} | ${r.certeza} |`);
  L.push('');
  return L.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const o = opciones(process.argv.slice(2));
  if (o.ayuda) { console.log('node scripts/galibos/informe.mjs --pbf RUTA.osm.pbf [--cache CARPETA] [--python RUTA] [--salida CARPETA]'); process.exit(0); }
  const inf = await generar(o);
  console.log(JSON.stringify({ resumen: inf.resumen, reconstruccion: inf.reconstruccion, sumas: inf.sumas }, null, 1));
}
