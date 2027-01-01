// Convierte las instantáneas oficiales en tablas limpias separadas.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clave, direccion } from './comun.mjs';

const CATEGORIAS = [
  ['categoria_i', 'I'], ['categoria_ii', 'II'], ['categoria_iii', 'III'], ['categoria_iv', 'IV'],
  ['categoria_v', 'V'], ['categoria_vi', 'VI'], ['categoria_vii', 'VII'], ['categoria_viii', 'VIII'],
  ['categoria_ix', 'IX'], ['categoria_e', 'E'], ['categoria_eae', 'EAE'], ['categoria_ec', 'EC'],
  ['categoria_eie', 'EIE'], ['categoria_ie', 'IE'], ['categoria_iee', 'IEE'], ['categoria_ieee', 'IEEE'],
  ['categoria_iex', 'IEX'], ['categoria_iia', 'IIA'], ['categoria_iie', 'IIE'], ['categoria_iiie', 'IIIE'],
  ['categoria_ive', 'IVE'], ['categoria_ve', 'VE'], ['categoria_vie', 'VIE'], ['categoria_viie', 'VIIE'],
];

const ADMINISTRADORES = { 1: 'INVIAS', 2: 'ANI', 3: 'Departamento', 4: 'Municipio', 5: 'Distrito' };
const cmp = (a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
const redondear6 = n => Math.round(n * 1e6) / 1e6;
const NUMERO_ESTRICTO = /^[+-]?\d+(?:\.\d+)?$/;

// Un valor ausente, vacío o no numérico queda nulo y nunca se convierte en cero.
export function leerTarifa(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  if (!NUMERO_ESTRICTO.test(texto)) return null;
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : null;
}

export function procesarAni(fuente) {
  const estaciones = new Map();
  for (const fila of fuente.datos) {
    const id = String(fila.idpeaje);
    if (!estaciones.has(id)) {
      estaciones.set(id, {
        id, nombre: String(fila.peaje).trim(), clave: clave(fila.peaje),
        direccion: null, estado: 'desconocido', lat: null, lon: null,
        faltantes: ['direccion', 'estado', 'coordenadas'], tarifas: [],
      });
    }
    const valor = leerTarifa(fila.valor);
    estaciones.get(id).tarifas.push({
      categoria: String(fila.idcategoriatarifa),
      valor,
      fecha: String(fila.ultimofechacambiopeaje).slice(0, 10),
      moneda: 'COP',
    });
  }
  const lista = [...estaciones.values()].sort((a, b) => {
    const na = Number(a.id), nb = Number(b.id);
    return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : cmp(a.id, b.id);
  });
  const categorias = new Set();
  let tarifas = 0, cero = 0, sinValor = 0, todoCero = 0, variasFechas = 0;
  for (const e of lista) {
    e.tarifas.sort((a, b) => cmp(a.categoria, b.categoria));
    tarifas += e.tarifas.length;
    for (const t of e.tarifas) {
      categorias.add(t.categoria);
      if (t.valor === null) sinValor++;
      else if (t.valor === 0) cero++;
    }
    if (e.tarifas.length > 0 && e.tarifas.every(t => t.valor === 0)) todoCero++;
    if (new Set(e.tarifas.map(t => t.fecha)).size > 1) variasFechas++;
  }
  return {
    titulo: 'Tarifas de peajes de la ANI',
    bron: 'Agencia Nacional de Infraestructura - ANI',
    autor: fuente.autor,
    url: 'https://www.datos.gov.co/d/7gj8-j6i3',
    licencia: fuente.licencia,
    licencia_url: fuente.licencia_url,
    atribucion: fuente.atribucion,
    fecha_datos: String(fuente.fecha_actualizacion).slice(0, 10),
    fecha_actualizacion: fuente.fecha_actualizacion,
    fecha_consulta: fuente.fecha_consulta,
    moneda: 'COP',
    criterio: 'Se agrupa por idpeaje y se conserva cada tarifa con su categoría y su propia fecha. Los valores ausentes o no numéricos quedan nulos y no se igualan a cero. La fuente no trae coordenadas, dirección ni estado: quedan nulos o desconocidos y no se infieren.',
    totales: {
      estaciones: lista.length,
      tarifas,
      categorias: categorias.size,
      tarifas_en_cero: cero,
      tarifas_sin_valor: sinValor,
      estaciones_todo_cero: todoCero,
      estaciones_con_varias_fechas: variasFechas,
      faltan_coordenadas: lista.filter(e => e.lat === null || e.lon === null).length,
      faltan_direccion: lista.filter(e => e.direccion === null).length,
      faltan_estado: lista.filter(e => e.estado === 'desconocido').length,
    },
    estaciones: lista,
  };
}

export function procesarInvias(fuente) {
  const usados = new Map();
  const estaciones = [];
  let latlonRepetido = 0, discrepancia = 0, tarifasSinValor = 0;
  const avisos = [];
  for (const fila of fuente.datos) {
    const nombre = String(fila.nombre_peaje).trim();
    const k = clave(nombre);
    const punto = fila.point && Array.isArray(fila.point.coordinates) ? fila.point.coordinates : null;
    const latCruda = fila.latitud === undefined || fila.latitud === null || fila.latitud === '' ? null : Number(fila.latitud);
    const lonCruda = fila.longitud === undefined || fila.longitud === null || fila.longitud === '' ? null : Number(fila.longitud);
    let lat, lon, fuenteCoord;
    if (punto && Number.isFinite(punto[0]) && Number.isFinite(punto[1])) {
      lat = redondear6(punto[1]);
      lon = redondear6(punto[0]);
      fuenteCoord = 'point';
    } else if (latCruda !== null && lonCruda !== null) {
      lat = redondear6(latCruda);
      lon = redondear6(lonCruda);
      fuenteCoord = 'latitud_longitud';
    } else {
      lat = null; lon = null; fuenteCoord = null;
    }
    const repetida = latCruda !== null && lonCruda !== null && Math.abs(latCruda - lonCruda) < 1e-9;
    if (repetida) latlonRepetido++;
    let avisoCoord = null;
    if (!repetida && latCruda !== null && lonCruda !== null && lat !== null && lon !== null) {
      const dif = Math.hypot(latCruda - lat, lonCruda - lon);
      if (dif > 0.01) {
        discrepancia++;
        avisoCoord = `El punto GeoJSON y las columnas latitud/longitud difieren ${dif.toFixed(3)} grados; se usa point.`;
        avisos.push({ tipo: 'discrepancia_coordenadas', estacion: nombre, diferencia_grados: Number(dif.toFixed(3)), detalle: avisoCoord });
      }
    }
    const adminCodigo = fila.administrador === undefined || fila.administrador === null || fila.administrador === '' ? null : Number(fila.administrador);
    const administrador = ADMINISTRADORES[adminCodigo] || 'desconocido';
    const codigo = fila.c_digo_peaje === undefined || fila.c_digo_peaje === null || fila.c_digo_peaje === '' ? null : Number(fila.c_digo_peaje);
    const sentidoTexto = fila.sentido === undefined || fila.sentido === null ? null : (String(fila.sentido).trim() || null);
    const dir = direccion(sentidoTexto);
    const estado = /NO OPERATIVO/i.test(nombre) ? 'no_operativo' : /SINIESTRADA/i.test(nombre) ? 'siniestrada' : 'desconocido';
    const tarifas = CATEGORIAS.map(([col, categoria]) => ({
      categoria,
      valor: leerTarifa(fila[col]),
      moneda: 'COP',
    }));
    const sinValorEstacion = tarifas.filter(t => t.valor === null).length;
    tarifasSinValor += sinValorEstacion;
    const todosCero = tarifas.length > 0 && tarifas.every(t => t.valor === 0);
    let id = codigo !== null ? `codigo-${codigo}` : `sin-codigo-${k}-${adminCodigo ?? 'x'}`;
    if (usados.has(id)) {
      const n = usados.get(id) + 1;
      usados.set(id, n);
      id = `${id}-${n}`;
    } else usados.set(id, 1);
    const avisosEstacion = [];
    if (!sentidoTexto) avisosEstacion.push('sin_sentido');
    if (codigo === null) avisosEstacion.push('sin_codigo');
    if (adminCodigo === null) avisosEstacion.push('sin_administrador');
    if (sinValorEstacion > 0) avisosEstacion.push('tarifa_sin_valor');
    if (todosCero) avisosEstacion.push('tarifas_todo_cero');
    if (avisoCoord) avisosEstacion.push('discrepancia_coordenadas');
    estaciones.push({
      id, nombre, clave: k,
      codigo_peaje: codigo,
      codigo_tramo: fila.c_digo_tramo === undefined ? null : String(fila.c_digo_tramo),
      administrador, administrador_codigo: adminCodigo,
      sector: fila.sector === undefined ? null : fila.sector,
      ubicacion: fila.ubicaci_n === undefined ? null : fila.ubicaci_n,
      sentido_texto: sentidoTexto, direccion: dir, estado,
      lat, lon, coordenada_fuente: fuenteCoord, coordenada_aviso: avisoCoord,
      avisos: avisosEstacion,
      tarifas,
    });
  }
  estaciones.sort((a, b) => cmp(a.clave, b.clave) || cmp(a.nombre, b.nombre) ||
    ((a.administrador_codigo ?? 99) - (b.administrador_codigo ?? 99)) || ((a.codigo_peaje ?? 99999) - (b.codigo_peaje ?? 99999)));

  const porAdmin = { INVIAS: 0, ANI: 0, Departamento: 0, Municipio: 0, Distrito: 0, desconocido: 0 };
  const estado = { no_operativo: 0, siniestrada: 0, desconocido: 0 };
  const direcciones = {};
  for (const e of estaciones) {
    porAdmin[e.administrador]++;
    estado[e.estado]++;
    direcciones[e.direccion] = (direcciones[e.direccion] || 0) + 1;
  }
  const porClave = new Map();
  for (const e of estaciones) {
    if (!porClave.has(e.clave)) porClave.set(e.clave, []);
    porClave.get(e.clave).push(e);
  }
  const duplicadas = [...porClave].filter(([, v]) => v.length > 1)
    .map(([k, v]) => ({ tipo: 'clave_duplicada', clave: k, estaciones: v.length, ids: v.map(e => e.id) }))
    .sort((a, b) => cmp(a.clave, b.clave));
  avisos.unshift({
    tipo: 'latitud_longitud_repetida', filas: latlonRepetido,
    detalle: `En ${latlonRepetido} filas latitud y longitud tienen el mismo valor; se usan las coordenadas de point.`,
  });
  avisos.push(...duplicadas);
  return {
    titulo: 'Peajes de la red vial nacional (INVÍAS)',
    bron: 'Instituto Nacional de Vías - INVÍAS',
    autor: fuente.autor,
    url: 'https://www.datos.gov.co/d/68qj-5xux',
    licencia: fuente.licencia,
    licencia_url: fuente.licencia_url,
    atribucion: fuente.atribucion,
    fecha_datos: String(fuente.fecha_actualizacion).slice(0, 10),
    fecha_actualizacion: fuente.fecha_actualizacion,
    fecha_consulta: fuente.fecha_consulta,
    moneda: 'COP',
    criterio: 'Se usan las coordenadas de point porque latitud y longitud se repiten en 145 filas. El estado solo se marca cuando el nombre dice NO OPERATIVO o SINIESTRADA; el resto queda desconocido. La dirección normalizada conserva el texto original de sentido. Las tarifas numéricas se conservan tal cual, incluidos sus ceros; los valores ausentes o no numéricos quedan nulos y no se igualan a cero.',
    campos_excluidos: fuente.campos_excluidos,
    categorias: CATEGORIAS.map(([, c]) => c),
    totales: {
      estaciones: estaciones.length,
      nombres_unicos: new Set(estaciones.map(e => e.nombre)).size,
      claves_unicas: porClave.size,
      por_administrador: porAdmin,
      sentido_desconocido: direcciones.desconocido || 0,
      estado,
      direcciones,
      coordenada_point: estaciones.filter(e => e.coordenada_fuente === 'point').length,
      latlon_repetido: latlonRepetido,
      latlon_discrepancia: discrepancia,
      sin_codigo: estaciones.filter(e => e.codigo_peaje === null).length,
      tarifas_sin_valor: tarifasSinValor,
      tarifas_todo_cero: estaciones.filter(e => e.tarifas.every(t => t.valor === 0)).length,
    },
    avisos,
    estaciones,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'datos');
  const fuente = path.join(dir, 'fuente');
  const ani = procesarAni(JSON.parse(fs.readFileSync(path.join(fuente, 'ani-7gj8-j6i3.json'), 'utf8')));
  const invias = procesarInvias(JSON.parse(fs.readFileSync(path.join(fuente, 'invias-68qj-5xux.json'), 'utf8')));
  fs.writeFileSync(path.join(dir, 'ani-tarifas.json'), JSON.stringify(ani) + '\n');
  fs.writeFileSync(path.join(dir, 'invias-peajes.json'), JSON.stringify(invias) + '\n');
  console.log(JSON.stringify({ ani: ani.totales, invias: invias.totales }));
}
