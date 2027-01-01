// Descarga las dos fuentes oficiales con selección explícita de columnas.
// No pide ni guarda teléfonos, responsables, fotos ni otros datos de contacto.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://www.datos.gov.co';
const LIMITE = 5000;
const cmp = (a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);

const CATEGORIAS_INVIAS = [
  'categoria_i', 'categoria_ii', 'categoria_iii', 'categoria_iv', 'categoria_v', 'categoria_vi',
  'categoria_vii', 'categoria_viii', 'categoria_ix', 'categoria_e', 'categoria_eae', 'categoria_ec',
  'categoria_eie', 'categoria_ie', 'categoria_iee', 'categoria_ieee', 'categoria_iex', 'categoria_iia',
  'categoria_iie', 'categoria_iiie', 'categoria_ive', 'categoria_ve', 'categoria_vie', 'categoria_viie',
];

const CONJUNTOS = [
  {
    archivo: 'ani-7gj8-j6i3.json',
    id: '7gj8-j6i3',
    campos: ['idpeaje', 'peaje', 'ultimofechacambiopeaje', 'idcategoriatarifa', 'valor'],
    orden: 'idpeaje,idcategoriatarifa',
    excluidos: [],
    comparar: (a, b) => (Number(a.idpeaje) - Number(b.idpeaje)) || cmp(a.idcategoriatarifa, b.idcategoriatarifa),
  },
  {
    archivo: 'invias-68qj-5xux.json',
    id: '68qj-5xux',
    campos: ['point', 'nombre_peaje', 'ubicaci_n', 'sector', 'sentido', 'poste_de_referencia_pr',
      'distancia_pr', ...CATEGORIAS_INVIAS, 'administrador', 'c_digo_peaje', 'c_digo_tramo',
      'eje_adicional', 'eje_adicional_r', 'eje_grua', 'latitud', 'longitud', 'territorial'],
    orden: 'nombre_peaje',
    excluidos: ['telefono_gr_a', 'telefono_peaje', 'url_foto', 'responsable'],
    comparar: (a, b) => cmp(a.nombre_peaje, b.nombre_peaje) || cmp(a.administrador, b.administrador) ||
      cmp(a.c_digo_peaje, b.c_digo_peaje) || cmp(a.sentido, b.sentido),
  },
];

async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${url}`);
  return r.json();
}

async function descargar(def) {
  const meta = await json(`${BASE}/api/views/${def.id}.json`);
  const licenciaMeta = meta.license?.name || '';
  if (!/Creative Commons Attribution/i.test(licenciaMeta) || !/Share Alike 4\.0/i.test(licenciaMeta)) {
    throw new Error(`Licencia inesperada en ${def.id}: ${licenciaMeta}`);
  }
  if (!meta.attribution) throw new Error(`Falta atribución en ${def.id}`);
  const filas = [];
  let offset = 0, paginas = 0;
  while (true) {
    const q = new URLSearchParams();
    q.set('$select', def.campos.join(','));
    q.set('$order', def.orden);
    q.set('$limit', String(LIMITE));
    q.set('$offset', String(offset));
    const lote = await json(`${BASE}/resource/${def.id}.json?${q}`);
    paginas++;
    if (!Array.isArray(lote)) throw new Error(`Respuesta inesperada en ${def.id}`);
    filas.push(...lote);
    if (lote.length < LIMITE) break;
    offset += LIMITE;
    if (offset > 200000) throw new Error(`Demasiadas filas en ${def.id}; revisar la consulta`);
  }
  filas.sort(def.comparar);
  const actualizacion = new Date(meta.rowsUpdatedAt * 1000).toISOString();
  return {
    conjunto: def.id,
    nombre: meta.name,
    url: `${BASE}/d/${def.id}`,
    endpoint: `${BASE}/resource/${def.id}.json`,
    autor: meta.attribution,
    atribucion: meta.attribution,
    licencia: 'CC BY-SA 4.0',
    licencia_original: licenciaMeta,
    licencia_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    fecha_actualizacion: actualizacion,
    fecha_consulta: new Date().toISOString().slice(0, 10),
    consulta: {
      seleccion: def.campos,
      orden: def.orden,
      limite_por_pagina: LIMITE,
      paginas,
      total: filas.length,
    },
    campos: def.campos,
    campos_excluidos: def.excluidos,
    filas: filas.length,
    datos: filas,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fuente = path.join(path.dirname(fileURLToPath(import.meta.url)), 'datos', 'fuente');
  fs.mkdirSync(fuente, { recursive: true });
  for (const def of CONJUNTOS) {
    const resultado = await descargar(def);
    fs.writeFileSync(path.join(fuente, def.archivo), JSON.stringify(resultado) + '\n');
    console.log(def.id, resultado.filas, 'filas', resultado.fecha_actualizacion);
  }
}
