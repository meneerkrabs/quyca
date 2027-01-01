import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FUENTE_PRI,
  LIMITE_FILAS,
  crearConsultaAgregada,
  urlConsultaAgregada,
  procesarFilasPri,
  obtenerPriHistorico,
  claveEstacion,
} from '../scripts/estaciones/pri_historico.mjs';
import {
  FUENTE_OSM,
  RELACION_BOGOTA,
  CODIGO_MUNICIPIO_BOGOTA,
  normalizar,
  tokensNombre,
  tokensDireccion,
  numerosDireccion,
  enPoligono,
  areaKm2,
  agruparEstacionesPri,
  vincularEstaciones,
  validarFuentes,
  validarLimiteBogota,
} from '../scripts/estaciones/coincidencia.mjs';

function filasPri() {
  return [
    {
      departamento: 'BOGOTA D.C.',
      codigo_departamento: '11',
      municipio: 'BOGOTA  D.C.',
      codigo_municipio: '11001',
      nombre_comercial: 'EDS CALLE 13',
      bandera: 'TEXACO',
      direccion: 'CALLE 13 No. 32-08',
      producto: 'GASOLINA CORRIENTE OXIGENADA',
      periodo: '2022',
      mes: '2',
      filas: '2',
      precio_min: '9000',
      precio_max: '9100',
      precio_promedio: '9050.0',
    },
    {
      departamento: 'BOGOTA D.C.',
      codigo_departamento: '11',
      municipio: 'BOGOTA  D.C.',
      codigo_municipio: '11001',
      nombre_comercial: 'EDS CALLE 13',
      bandera: 'TEXACO',
      direccion: 'CALLE 13 No. 32-08',
      producto: 'BIODIESEL EXTRA',
      periodo: '2022',
      mes: '2',
      filas: '1',
      precio_min: '8500',
      precio_max: '8500',
      precio_promedio: '8500.0',
    },
    {
      departamento: 'BOGOTA D.C.',
      codigo_departamento: '11',
      municipio: 'BOGOTA  D.C.',
      codigo_municipio: '11001',
      nombre_comercial: 'EDS SOLITARIA',
      bandera: 'MOBIL',
      direccion: 'CARRERA 7 No. 70-31',
      producto: 'GASOLINA CORRIENTE OXIGENADA',
      periodo: '2022',
      mes: '2',
      filas: '1',
      precio_min: '9200',
      precio_max: '9200',
      precio_promedio: '9200.0',
    },
  ];
}

// Rectángulo de unos 2200 km² alrededor de Bogotá: supera el mínimo de área del límite.
const ANILLO_BOGOTA = [[-74.4, 4.4], [-74.0, 4.4], [-74.0, 4.85], [-74.4, 4.85], [-74.4, 4.4]];

function datosOsm() {
  return {
    bron: 'OpenStreetMap, extracto local co.osm.pbf',
    url: FUENTE_OSM.url,
    autor: FUENTE_OSM.autor,
    atribucion: FUENTE_OSM.atribucion,
    licencia: FUENTE_OSM.licencia,
    licencia_url: FUENTE_OSM.licencia_url,
    filtro: 'amenity=fuel',
    fecha_extraccion: '2027-01-01',
    estadisticas: { total: 3, nodos: 1, vias: 2, relaciones: 0, en_bogota: 2 },
    limite_bogota: {
      relacion_id: RELACION_BOGOTA,
      nombre: 'Bogotá, Distrito Capital',
      wikidata: 'Q2841',
      geometria: { type: 'Polygon', coordinates: [ANILLO_BOGOTA] },
    },
    estaciones: [
      {
        tipo: 'way', id: 101, lat: 4.6, lon: -74.1,
        etiquetas: { name: 'EDS Calle 13', operator: 'BIOMAX', 'addr:street': 'Calle 13', 'addr:housenumber': '32-08' },
      },
      {
        tipo: 'way', id: 102, lat: 4.6, lon: -74.1,
        etiquetas: { name: 'EDS Calle 13', operator: 'BIOMAX' },
      },
      {
        tipo: 'node', id: 103, lat: 6.0, lon: -74.1,
        etiquetas: { name: 'EDS Calle 13', brand: 'Texaco' },
      },
    ],
  };
}

function priProcesado() {
  return procesarFilasPri(filasPri(), { fechaConsulta: '2027-01-01T00:00:00.000Z' });
}

test('consulta agregada: un solo GET acotado, sin descargar filas crudas ni campos personales', () => {
  const consulta = crearConsultaAgregada();
  assert.equal(consulta.$where, 'periodo <= 2022');
  assert.match(consulta.$group, /nombre_comercial/);
  assert.match(consulta.$group, /codigo_municipio/);
  assert.equal(consulta.$order, consulta.$group, 'el orden de la consulta debe cubrir todos los campos agrupados');
  for (const campo of ['departamento', 'codigo_departamento', 'municipio', 'codigo_municipio', 'nombre_comercial', 'bandera', 'direccion', 'producto', 'periodo', 'mes']) {
    assert.ok(consulta.$order.split(',').includes(campo), `falta ${campo} en el orden total`);
  }
  assert.match(consulta.$select, /count\(\*\)/);
  assert.match(consulta.$select, /min\(precio\)/);
  assert.equal(Number(consulta.$limit), LIMITE_FILAS);
  assert.equal(LIMITE_FILAS, 20000);
  const url = urlConsultaAgregada();
  assert.equal(url.origin + url.pathname, 'https://www.datos.gov.co/resource/gjy9-tpph.json');
  assert.equal(url.searchParams.get('$where'), 'periodo <= 2022');
  assert.equal(url.searchParams.get('$group'), consulta.$group);
  assert.doesNotMatch(url.toString(), /telefono|phone|email|correo|contacto|metadata|views/i);
  for (const campo of ['departamento', 'municipio', 'nombre_comercial', 'bandera', 'direccion', 'producto', 'precio']) {
    assert.doesNotMatch(urlConsultaAgregada().toString(), new RegExp(`${campo}_(persona|responsable|contacto)`));
  }
});

test('la licencia y la fuente del PRI son exactas y la licencia se comprobó a mano, sin consultar metadatos', () => {
  assert.equal(FUENTE_PRI.url, 'https://www.datos.gov.co/d/gjy9-tpph');
  assert.equal(FUENTE_PRI.licencia, 'CC BY-SA 4.0');
  assert.equal(FUENTE_PRI.licencia_url, 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.equal(FUENTE_PRI.autor, 'Ministerio de Minas y Energía - MinEnergía');
  assert.match(FUENTE_PRI.atribucion, /Ministerio de Minas y Energía - MinEnergía/);
  assert.match(FUENTE_PRI.atribucion, /gjy9-tpph/);
  assert.equal(FUENTE_PRI.licencia_comprobada_a_mano.licenseId, 'CC_40_BY_SA');
  assert.match(FUENTE_PRI.licencia_comprobada_a_mano.metodo, /manual/i);
  assert.match(FUENTE_PRI.licencia_comprobada_a_mano.metodo, /no consult|no descarg/i);
  assert.equal(FUENTE_PRI.endpoint, 'https://www.datos.gov.co/resource/gjy9-tpph.json');
  assert.doesNotMatch(FUENTE_PRI.endpoint, /api\/views/);
  assert.equal(FUENTE_OSM.url, 'https://www.openstreetmap.org/copyright');
  assert.equal(FUENTE_OSM.licencia, 'ODbL 1.0');
  assert.equal(FUENTE_OSM.atribucion, '© OpenStreetMap contributors');
  assert.equal(FUENTE_OSM.filtro, 'amenity=fuel');
  assert.equal(RELACION_BOGOTA, 12893646);
});

test('procesar filas agregadas conserva solo historia hasta 2022 y resume cobertura', () => {
  const datos = priProcesado();
  assert.equal(datos.bron, 'https://www.datos.gov.co/d/gjy9-tpph');
  assert.equal(datos.licencia, 'CC BY-SA 4.0');
  assert.equal(datos.registros.length, 3);
  assert.equal(datos.cobertura.filas_originales_sumadas, 4);
  assert.equal(datos.cobertura.estaciones, 2);
  assert.equal(datos.cobertura.periodo_min, 2022);
  assert.equal(datos.cobertura.periodo_max, 2022);
  assert.deepEqual(datos.cobertura.meses, ['2022-02']);
  assert.deepEqual(datos.cobertura.codigos_municipio, ['11001']);
  assert.equal(datos.registros[0].precio_promedio_historico, 9050);
  assert.match(datos.nota_historica, /2022/);
  assert.equal(datos.licencia_comprobada_a_mano.licenseId, 'CC_40_BY_SA');
  assert.throws(
    () => procesarFilasPri([{ ...filasPri()[0], periodo: '2023' }]),
    /2022/,
  );
});

test('rechaza códigos DIVIPOLA inválitos o que no corresponden al departamento', () => {
  const base = filasPri()[0];
  assert.throws(() => procesarFilasPri([{ ...base, codigo_municipio: '1101' }]), /codigo_municipio/);
  assert.throws(() => procesarFilasPri([{ ...base, codigo_municipio: '1100A' }]), /codigo_municipio/);
  assert.throws(() => procesarFilasPri([{ ...base, codigo_municipio: '25001' }]), /codigo_municipio|departamento/);
  assert.throws(() => procesarFilasPri([{ ...base, codigo_departamento: '1' }]), /codigo_departamento/);
  assert.throws(() => procesarFilasPri([{ ...base, codigo_departamento: '' }]), /codigo_departamento/);
});

test('la clave de estación no depende de la bandera y es la misma en todos los módulos', () => {
  const clave = claveEstacion({ nombre_comercial: 'EDS CALLE 13', direccion: 'CALLE 13 No. 32-08', codigo_municipio: '11001' });
  assert.equal(clave, 'EDS CALLE 13|CALLE 13 No. 32-08|11001');
  assert.equal(clave, claveEstacion({ nombre_comercial: '  EDS  CALLE 13 ', direccion: 'CALLE 13 No. 32-08', codigo_municipio: '11001', bandera: 'OTRA' }));
  assert.throws(() => claveEstacion({ nombre_comercial: '', direccion: 'x', codigo_municipio: '11001' }), /nombre_comercial/);
  assert.throws(() => claveEstacion({ nombre_comercial: 'x', direccion: ' ', codigo_municipio: '11001' }), /direccion/);
  assert.throws(() => claveEstacion({ nombre_comercial: 'x', direccion: 'y', codigo_municipio: '1' }), /codigo_municipio/);
  const datos = procesarFilasPri([
    filasPri()[0],
    { ...filasPri()[1], bandera: 'MOBIL' },
  ]);
  assert.equal(datos.cobertura.estaciones, 1);
  assert.ok(datos.registros.every(r => r.clave === clave));
  const agrupadas = agruparEstacionesPri(datos);
  assert.equal(agrupadas.length, 1);
  assert.equal(agrupadas[0].clave, clave);
  assert.deepEqual(agrupadas[0].banderas_historicas, ['MOBIL', 'TEXACO']);
  assert.equal(datos.cobertura.estaciones, agrupadas.length);
});

test('obtenerPriHistorico hace una consulta agregada, registra el hash de la respuesta y propaga errores', async () => {
  let llamadas = 0;
  let urlVista = '';
  const fetchFalso = async (url, opciones) => {
    llamadas++;
    urlVista = String(url);
    assert.ok(opciones.signal);
    return { ok: true, status: 200, text: async () => JSON.stringify(filasPri()) };
  };
  const datos = await obtenerPriHistorico({ fetchImpl: fetchFalso, fechaConsulta: '2027-01-01T00:00:00.000Z' });
  assert.equal(llamadas, 1);
  assert.equal(new URL(urlVista).searchParams.get('$limit'), '20000');
  assert.equal(datos.cobertura.estaciones, 2);
  assert.equal(datos.respuesta.filas, 3);
  assert.equal(datos.respuesta.url, urlVista);
  assert.match(datos.respuesta.sha256, /^[0-9a-f]{64}$/);
  assert.equal(datos.respuesta.bytes, Buffer.byteLength(JSON.stringify(filasPri())));
  const fetch201 = async () => ({ ok: true, status: 201, statusText: 'Created', text: async () => JSON.stringify(filasPri()) });
  const datos201 = await obtenerPriHistorico({ fetchImpl: fetch201, fechaConsulta: '2027-01-01T00:00:00.000Z' });
  assert.equal(datos201.respuesta.estado, 201);
  assert.equal(datos201.respuesta.filas, 3);
  const fetch300 = async () => ({ ok: true, status: 300, statusText: 'Multiple Choices', text: async () => JSON.stringify(filasPri()) });
  await assert.rejects(() => obtenerPriHistorico({ fetchImpl: fetch300 }), /300/);
  const fetchMalo = async () => ({ ok: false, status: 503, statusText: 'Service Unavailable' });
  await assert.rejects(() => obtenerPriHistorico({ fetchImpl: fetchMalo }), /503/);
  const fetchRoto = async () => ({ ok: true, status: 200, text: async () => '<html>no es json</html>' });
  await assert.rejects(() => obtenerPriHistorico({ fetchImpl: fetchRoto }), /JSON/);
});

test('obtenerPriHistorico falla si la página alcanza las 20000 filas o viene vacía', async () => {
  const fila = filasPri()[0];
  const paginaLlena = Array.from({ length: LIMITE_FILAS }, (_, i) => ({ ...fila, producto: `PRODUCTO ${i}` }));
  const fetchLleno = async () => ({ ok: true, status: 200, text: async () => JSON.stringify(paginaLlena) });
  await assert.rejects(() => obtenerPriHistorico({ fetchImpl: fetchLleno }), /20000/);
  await assert.rejects(() => obtenerPriHistorico({ fetchImpl: fetchLleno }), /truncad|límite/);
  const fetchVacio = async () => ({ ok: true, status: 200, text: async () => '[]' });
  await assert.rejects(() => obtenerPriHistorico({ fetchImpl: fetchVacio }), /filas|vac/i);
  const fetchObjeto = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ error: true }) });
  await assert.rejects(() => obtenerPriHistorico({ fetchImpl: fetchObjeto }), /lista/);
});

test('normaliza nombres y direcciones sin perder los numeros utiles', () => {
  assert.equal(normalizar('  Estación N° 13, Sur  '), 'ESTACION N 13 SUR');
  assert.deepEqual(tokensNombre('COMPAÑIA DE SERVICIOS EDS SANTA SOFIA S.A.S.'), ['COMPANIA', 'SANTA', 'SOFIA']);
  assert.deepEqual(tokensDireccion('Avenida Carrera 68 No. 43-67 SUR'), ['AV', 'CRA', '68', '43', '67', 'SUR']);
  assert.deepEqual([...numerosDireccion(tokensDireccion('Calle 53 Sur N° 19 B ¿ 33'))].sort(), ['19', '33', '53']);
});

test('punto en poligono respeta exterior y huecos', () => {
  const geom = {
    type: 'Polygon',
    coordinates: [
      [[-74.2, 4.5], [-74.0, 4.5], [-74.0, 4.7], [-74.2, 4.7], [-74.2, 4.5]],
      [[-74.15, 4.55], [-74.05, 4.55], [-74.05, 4.65], [-74.15, 4.65], [-74.15, 4.55]],
    ],
  };
  assert.equal(enPoligono(-74.1, 4.6, geom), false);
  assert.equal(enPoligono(-74.18, 4.52, geom), true);
  assert.equal(enPoligono(-73.0, 4.6, geom), false);
});

test('el área del límite se calcula en km² y el de prueba queda dentro de Bogotá', () => {
  const area = areaKm2({ type: 'Polygon', coordinates: [ANILLO_BOGOTA] });
  assert.ok(Math.abs(area - 2200) < 80, `área ${area}`);
  const dos = areaKm2({ type: 'MultiPolygon', coordinates: [[ANILLO_BOGOTA], [[[-73.0, 5.0], [-72.99, 5.0], [-72.99, 5.01], [-73.0, 5.01], [-73.0, 5.0]]]] });
  assert.ok(dos > area);
  assert.equal(areaKm2(null), 0);
});

test('validarLimiteBogota exige la relación 12893646, wikidata exacto, anillos cerrados sin huecos y un área plausible', () => {
  const limite = { relacion_id: RELACION_BOGOTA, nombre: 'Bogotá, Distrito Capital', wikidata: 'Q2841', geometria: { type: 'Polygon', coordinates: [ANILLO_BOGOTA] } };
  const info = validarLimiteBogota(limite);
  assert.equal(info.relacion_id, 12893646);
  assert.ok(info.area_km2 > 1000 && info.area_km2 < 2500);
  assert.equal(info.vertices, 5);
  assert.throws(() => validarLimiteBogota(null), /límite|Bogot/i);
  assert.throws(() => validarLimiteBogota({ ...limite, relacion_id: 1 }), /12893646/);
  assert.throws(() => validarLimiteBogota({ ...limite, relacion_id: '12893646' }), /12893646/);
  assert.throws(() => validarLimiteBogota({ ...limite, wikidata: undefined }), /wikidata|Q2841/);
  assert.throws(() => validarLimiteBogota({ ...limite, wikidata: 'Q999' }), /wikidata|Q2841/);
  assert.throws(() => validarLimiteBogota({ ...limite, geometria: null }), /geometr/i);
  assert.throws(() => validarLimiteBogota({ ...limite, geometria: { type: 'Polygon', coordinates: [ANILLO_BOGOTA.slice(0, -1)] } }), /cerrad|anillo/i);
  const hueco = [[-74.25, 4.55], [-74.15, 4.55], [-74.15, 4.65], [-74.25, 4.65], [-74.25, 4.55]];
  assert.throws(() => validarLimiteBogota({ ...limite, geometria: { type: 'Polygon', coordinates: [ANILLO_BOGOTA, hueco] } }),
    /interior|hueco|inner/i);
  const pequeno = [[-74.1, 4.6], [-74.09, 4.6], [-74.09, 4.61], [-74.1, 4.61], [-74.1, 4.6]];
  assert.throws(() => validarLimiteBogota({ ...limite, geometria: { type: 'Polygon', coordinates: [pequeno] } }), /área|area/i);
});

test('validarFuentes exige licencias y fuentes exactas, sin mezclar CC BY-SA con ODbL', () => {
  const pri = priProcesado();
  const osm = datosOsm();
  assert.doesNotThrow(() => validarFuentes(pri, osm));
  assert.throws(() => validarFuentes({ ...pri, licencia: 'CC BY 4.0' }, osm), /licencia/);
  assert.throws(() => validarFuentes({ ...pri, licencia: 'CC BY-SA 3.0' }, osm), /licencia/);
  assert.throws(() => validarFuentes({ ...pri, bron: 'https://www.datos.gov.co/d/otro' }, osm), /bron|fuente|gjy9-tpph/);
  assert.throws(() => validarFuentes({ ...pri, autor: 'Otro' }, osm), /autor/);
  assert.throws(() => validarFuentes(pri, { ...osm, licencia: 'ODbL' }), /licencia/);
  assert.throws(() => validarFuentes(pri, { ...osm, licencia: 'CC BY-SA 4.0' }), /licencia/);
  assert.throws(() => validarFuentes(pri, { ...osm, url: 'https://example.org' }), /url|fuente|copyright/);
  assert.throws(() => validarFuentes(pri, { ...osm, atribucion: 'OSM' }), /atribuci/);
  assert.throws(() => validarFuentes(pri, { ...osm, filtro: 'amenity=fuel;shop=convenience' }), /filtro/);
  assert.throws(() => validarFuentes({ ...pri, licencia_comprobada_a_mano: undefined }, osm), /mano|comprob/i);
});

test('vincular rechaza estaciones OSM con identificador, tipo o coordenadas inválidas', () => {
  const pri = priProcesado();
  const con = (estacion) => {
    const osm = datosOsm();
    osm.estaciones.push(estacion);
    return () => vincularEstaciones(pri, osm);
  };
  assert.throws(con({ tipo: 'node', id: 0, lat: 4.6, lon: -74.1, etiquetas: {} }), /identificador|id/i);
  assert.throws(con({ tipo: 'node', id: -5, lat: 4.6, lon: -74.1, etiquetas: {} }), /identificador|id/i);
  assert.throws(con({ tipo: 'node', id: 1.5, lat: 4.6, lon: -74.1, etiquetas: {} }), /identificador|id/i);
  assert.throws(con({ tipo: 'node', id: '12', lat: 4.6, lon: -74.1, etiquetas: {} }), /identificador|id/i);
  assert.throws(con({ tipo: 'area', id: 12, lat: 4.6, lon: -74.1, etiquetas: {} }), /tipo/i);
  assert.throws(con({ tipo: 'node', id: 12, lat: null, lon: -74.1, etiquetas: {} }), /coordenadas/i);
  assert.throws(con({ tipo: 'way', id: 12, lat: 4.6, lon: 200, etiquetas: {} }), /coordenadas/i);
  assert.throws(con({ tipo: 'way', id: 12, lat: 4.6, lon: -74.1, etiquetas: 'EDS' }), /etiquetas/i);
  assert.doesNotThrow(con({ tipo: 'relation', id: 12, lat: null, lon: null, etiquetas: {} }));
});

test('vincula por nombre y direccion, filtra por limite de Bogota y marca todo por confirmar', () => {
  const pri = priProcesado();
  const osm = datosOsm();
  const resultado = vincularEstaciones(pri, osm);
  const estaciones = agruparEstacionesPri(pri);
  assert.equal(estaciones.length, 2);
  assert.equal(estaciones[0].precios_historicos.length, 2);
  assert.deepEqual(estaciones[0].banderas_historicas, ['TEXACO']);
  const r = resultado.informe.resumen;
  assert.equal(r.estaciones_pri, 2);
  assert.equal(r.estaciones_con_candidato, 1);
  assert.equal(r.estaciones_sin_candidato, 1);
  assert.equal(r.estaciones_ambiguas, 1);
  assert.equal(r.pares_candidatos, 2);
  assert.equal(r.osm_en_bogota, 2);
  assert.equal(resultado.informe.limite_bogota.relacion_id, 12893646);
  assert.equal(resultado.informe.limite_bogota.area_km2, Math.round(areaKm2(osm.limite_bogota.geometria)));
  assert.equal(resultado.informe.fuentes.osm.en_bogota_python, 2);
  assert.equal(resultado.candidatos.length, 2);
  for (const c of resultado.candidatos) {
    assert.equal(c.estado_confirmacion, 'por confirmar');
    assert.equal(c.requiere_confirmacion, true);
    assert.equal(c.solo_historico, true);
    assert.notEqual(c.osm.id, 103);
    assert.ok(c.advertencias.some(a => /ambig|varios|candidatos/i.test(a)));
    assert.match(c.pri_historico.banderas_historicas.join(','), /TEXACO/);
    assert.ok(c.pri_historico.precios_historicos.every(p => p.periodo === 2022 && p.mes === 2));
  }
  const textoClaves = JSON.stringify(resultado.candidatos, (k, v) => k ? k + ':' : v);
  assert.doesNotMatch(textoClaves, /abiert|precio_actual|estado_actual|vigente/i);
});

test('vincular solo admite estaciones PRI del municipio 11001 y no empareja con otros municipios', () => {
  assert.equal(CODIGO_MUNICIPIO_BOGOTA, '11001');
  const pri = priProcesado();
  const osm = datosOsm();
  assert.ok(vincularEstaciones(pri, osm).candidatos.every(c => c.pri_historico.clave.endsWith('|11001')));
  const otro = procesarFilasPri([
    {
      ...filasPri()[0],
      departamento: 'CUNDINAMARCA',
      codigo_departamento: '25',
      municipio: 'SOACHA',
      codigo_municipio: '25001',
    },
  ]);
  assert.throws(() => agruparEstacionesPri(otro), /11001|municipio/i);
  assert.throws(() => vincularEstaciones(otro, osm), /11001|municipio/i);
  const mezcla = procesarFilasPri([filasPri()[0], ... (() => {
    return [{
      ...filasPri()[0],
      nombre_comercial: 'EDS FUERA DE BOGOTA',
      direccion: 'CARRERA 1 No. 1-01',
      departamento: 'CUNDINAMARCA',
      codigo_departamento: '25',
      municipio: 'SOACHA',
      codigo_municipio: '25001',
    }];
  })()]);
  assert.throws(() => vincularEstaciones(mezcla, osm), /11001|municipio/i);
});

test('la marca historica no es obligatoria pero su ausencia queda como advertencia', () => {
  const pri = procesarFilasPri([
    {
      ...filasPri()[0],
      nombre_comercial: 'EDS CALLE 13',
      bandera: 'PETROBRAS',
      producto: 'GASOLINA CORRIENTE OXIGENADA',
    },
  ]);
  const resultado = vincularEstaciones(pri, datosOsm());
  assert.ok(resultado.candidatos.length >= 1);
  assert.ok(resultado.candidatos.every(c => c.advertencias.some(a => /bandera hist/i.test(a))));
});

test('sin coincidencia textual no hay candidato inventado', () => {
  const pri = procesarFilasPri([
    {
      ...filasPri()[2],
      nombre_comercial: 'ESTACION TOTALMENTE DISTINTA',
      direccion: 'CALLE 999 No. 888-77',
    },
  ]);
  const resultado = vincularEstaciones(pri, datosOsm());
  assert.equal(resultado.candidatos.length, 0);
  assert.equal(resultado.informe.resumen.estaciones_con_candidato, 0);
  assert.equal(resultado.sinCandidato.length, 1);
  assert.equal(resultado.sinCandidato[0].estado_vinculo, 'sin candidato');
});

test('CLI local escribe solo el informe agregado; los candidatos quedan en memoria', () => {
  const dir = mkdtempSync(join(tmpdir(), 'quyca-estaciones-'));
  try {
    const pri = priProcesado();
    const osm = datosOsm();
    const priPath = join(dir, 'estaciones-pri.json');
    const osmPath = join(dir, 'estaciones-osm.json');
    const salida = join(dir, 'informe-cobertura.json');
    writeFileSync(priPath, JSON.stringify(pri));
    writeFileSync(osmPath, JSON.stringify(osm));
    const script = fileURLToPath(new URL('../scripts/estaciones/vincular.mjs', import.meta.url));
    const stdout = execFileSync(process.execPath, [script, priPath, osmPath, salida], { encoding: 'utf8' });
    assert.deepEqual(readdirSync(dir).sort(), ['estaciones-osm.json', 'estaciones-pri.json', 'informe-cobertura.json']);
    const texto = readFileSync(salida, 'utf8');
    const informe = JSON.parse(texto);
    assert.equal(informe.resumen.estaciones_pri, 2);
    assert.equal(informe.resumen.estaciones_con_candidato, 1);
    assert.equal(informe.limite_bogota.relacion_id, 12893646);
    assert.equal(informe.fuentes.pri.licencia, 'CC BY-SA 4.0');
    assert.equal(informe.fuentes.osm.licencia, 'ODbL 1.0');
    assert.match(informe.aviso_licencias, /memoria/);
    assert.match(informe.aviso_licencias, /CC BY-SA 4.0.*ODbL 1.0|ODbL 1.0.*CC BY-SA 4.0/);
    assert.match(informe.candidatos_en_memoria, /memoria/);
    assert.equal(informe.candidatos, undefined);
    assert.equal(informe.sin_candidato, undefined);
    for (const particular of ['EDS CALLE 13', 'EDS Solitaria', 'CALLE 13 No. 32-08', 'CARRERA 7', 'BIOMAX', 'precios_historicos']) {
      assert.ok(!texto.includes(particular), `el informe agregado no debe traer ${particular}`);
    }
    assert.ok(!stdout.includes('EDS CALLE 13'), 'la CLI no imprime nombres de estaciones');
    assert.match(stdout, /"estaciones_pri":2/);

    const carpeta = join(dir, 'carpeta');
    mkdirSync(carpeta);
    execFileSync(process.execPath, [script, priPath, osmPath, carpeta], { encoding: 'utf8' });
    assert.deepEqual(readdirSync(carpeta), ['informe-cobertura.json']);

    const sinLimite = join(dir, 'sin-limite.json');
    writeFileSync(sinLimite, JSON.stringify({ ...osm, limite_bogota: null }));
    const fallo = spawnSync(process.execPath, [script, priPath, sinLimite, join(dir, 'no-debe-existir.json')], { encoding: 'utf8' });
    assert.notEqual(fallo.status, 0);
    assert.match(fallo.stderr, /límite|Bogot/i);
    assert.ok(!existsSync(join(dir, 'no-debe-existir.json')));

    const licenciaMala = join(dir, 'licencia-mala.json');
    writeFileSync(licenciaMala, JSON.stringify({ ...osm, licencia: 'CC BY-SA 4.0' }));
    const fallo2 = spawnSync(process.execPath, [script, priPath, licenciaMala, join(dir, 'tampoco.json')], { encoding: 'utf8' });
    assert.notEqual(fallo2.status, 0);
    assert.match(fallo2.stderr, /licencia/);
    assert.ok(!existsSync(join(dir, 'tampoco.json')));

    const uso = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(uso.status, 2);
    assert.match(uso.stderr, /Uso:/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI del PRI exige una ruta de salida con carpeta existente antes de consultar la red', () => {
  const dir = mkdtempSync(join(tmpdir(), 'quyca-estaciones-pri-'));
  try {
    const script = fileURLToPath(new URL('../scripts/estaciones/pri_historico.mjs', import.meta.url));
    const uso = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(uso.status, 2);
    assert.match(uso.stderr, /Uso:/);
    const desconocida = spawnSync(process.execPath, [script, '--otro', join(dir, 'salida.json')], { encoding: 'utf8' });
    assert.equal(desconocida.status, 2);
    const ayuda = spawnSync(process.execPath, [script, '--ayuda'], { encoding: 'utf8' });
    assert.equal(ayuda.status, 0);
    assert.match(ayuda.stdout, /Uso:/);
    const sinCarpeta = join(dir, 'no-existe', 'estaciones-pri.json');
    const antes = Date.now();
    const fallo = spawnSync(process.execPath, [script, sinCarpeta], { encoding: 'utf8' });
    assert.equal(fallo.status, 1, fallo.stderr);
    assert.match(fallo.stderr, /carpeta de salida no existe/);
    assert.ok(Date.now() - antes < 10000, 'la comprobación de la carpeta ocurre antes de la consulta');
    assert.ok(!existsSync(sinCarpeta));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const PRUEBA_PYTHON = `
import sys
import unittest
sys.path.insert(0, sys.argv[1])
import osm_estaciones as m

ANILLO = [[-74.4, 4.4], [-74.0, 4.4], [-74.0, 4.85], [-74.4, 4.85], [-74.4, 4.4]]
LIMITE = {'relacion_id': 12893646, 'nombre': 'Bogotá, Distrito Capital', 'wikidata': 'Q2841',
          'geometria': {'type': 'Polygon', 'coordinates': [ANILLO]}}


class Validaciones(unittest.TestCase):
    def test_area_en_km2(self):
        area = m.area_km2(LIMITE['geometria'])
        self.assertTrue(2100 < area < 2300, area)
        self.assertEqual(m.area_km2(None), 0)
        dos = {'type': 'MultiPolygon', 'coordinates': [LIMITE['geometria']['coordinates'],
              [[[-73.0, 5.0], [-72.99, 5.0], [-72.99, 5.01], [-73.0, 5.01], [-73.0, 5.0]]]]}
        self.assertGreater(m.area_km2(dos), area)

    def test_punto_en_poligono(self):
        self.assertTrue(m.punto_en_poligono(-74.2, 4.6, LIMITE['geometria']))
        self.assertFalse(m.punto_en_poligono(-74.2, 6.0, LIMITE['geometria']))

    def test_limite_valido(self):
        info = m.validar_limite(LIMITE, (-74.2, 4.6))
        self.assertEqual(info['relacion_id'], 12893646)
        self.assertEqual(info['vertices'], 5)
        self.assertTrue(1000 < info['area_km2'] < 2500)

    def test_rechaza_relacion_distinta(self):
        for rid in (1, '12893646', None):
            with self.assertRaises(m.LimiteInvalido):
                m.validar_limite({**LIMITE, 'relacion_id': rid}, (-74.2, 4.6))

    def test_rechaza_wikidata_ausente_o_distinta(self):
        sin_wikidata = {k: v for k, v in LIMITE.items() if k != 'wikidata'}
        for limite in (sin_wikidata, {**LIMITE, 'wikidata': None}, {**LIMITE, 'wikidata': 'Q2842'}):
            with self.assertRaisesRegex(m.LimiteInvalido, 'wikidata|Q2841'):
                m.validar_limite(limite, (-74.2, 4.6))

    def test_rechaza_anillo_abierto(self):
        abierto = {'type': 'Polygon', 'coordinates': [ANILLO[:-1]]}
        with self.assertRaises(m.LimiteInvalido):
            m.validar_limite({**LIMITE, 'geometria': abierto}, (-74.2, 4.6))

    def test_rechaza_anillo_interior(self):
        hueco = [[-74.25, 4.55], [-74.15, 4.55], [-74.15, 4.65], [-74.25, 4.65], [-74.25, 4.55]]
        con_hueco = {'type': 'Polygon', 'coordinates': [ANILLO, hueco]}
        with self.assertRaisesRegex(m.LimiteInvalido, 'interior|hueco|inner'):
            m.validar_limite({**LIMITE, 'geometria': con_hueco}, (-74.2, 4.6))

    def test_rechaza_geometria_ausente(self):
        for geometria in (None, {'type': 'LineString', 'coordinates': ANILLO}, {'type': 'Polygon', 'coordinates': []}):
            with self.assertRaises(m.LimiteInvalido):
                m.validar_limite({**LIMITE, 'geometria': geometria}, (-74.2, 4.6))

    def test_rechaza_centro_administrativo_fuera(self):
        with self.assertRaises(m.LimiteInvalido):
            m.validar_limite(LIMITE, (-74.2, 6.0))
        with self.assertRaises(m.LimiteInvalido):
            m.validar_limite(LIMITE, None)

    def test_rechaza_area_imposible(self):
        chico = [[-74.1, 4.6], [-74.09, 4.6], [-74.09, 4.61], [-74.1, 4.61], [-74.1, 4.6]]
        with self.assertRaises(m.LimiteInvalido):
            m.validar_limite({**LIMITE, 'geometria': {'type': 'Polygon', 'coordinates': [chico]}}, (-74.095, 4.605))
        grande = [[-75.0, 4.0], [-73.0, 4.0], [-73.0, 6.0], [-75.0, 6.0], [-75.0, 4.0]]
        with self.assertRaises(m.LimiteInvalido):
            m.validar_limite({**LIMITE, 'geometria': {'type': 'Polygon', 'coordinates': [grande]}}, (-74.2, 5.0))

    def test_etiquetas_del_limite(self):
        buenas = {'boundary': 'administrative', 'name': 'Bogotá, Distrito Capital', 'type': 'boundary', 'wikidata': 'Q2841'}
        self.assertEqual(m.validar_etiquetas_limite(buenas)['nombre'], 'Bogotá, Distrito Capital')
        self.assertEqual(m.validar_etiquetas_limite(buenas)['wikidata'], 'Q2841')
        for malas in ({'boundary': 'administrative', 'name': 'Cundinamarca', 'wikidata': 'Q2841'},
                      {'boundary': 'political', 'name': 'Bogotá, Distrito Capital', 'wikidata': 'Q2841'},
                      {'name': 'Bogotá, Distrito Capital', 'wikidata': 'Q2841'},
                      {'boundary': 'administrative', 'name': 'Bogotá, Distrito Capital'},
                      {'boundary': 'administrative', 'name': 'Bogotá, Distrito Capital', 'wikidata': 'Q999'}):
            with self.assertRaises(m.LimiteInvalido):
                m.validar_etiquetas_limite(malas)

    def test_miembros_del_limite(self):
        self.assertEqual(m.validar_miembros_limite([('w', 1, 'outer'), ('n', 2, 'admin_centre'), ('w', 3, 'outer')]), 2)
        with self.assertRaises(m.LimiteInvalido):
            m.validar_miembros_limite([('w', 1, 'outer'), ('r', 9, 'outer')])
        with self.assertRaisesRegex(m.LimiteInvalido, 'inner|interior'):
            m.validar_miembros_limite([('w', 1, 'outer'), ('w', 2, 'inner')])
        with self.assertRaises(m.LimiteInvalido):
            m.validar_miembros_limite([('n', 2, 'admin_centre')])

    def test_estacion_valida(self):
        self.assertIsNone(m.validar_estacion({'tipo': 'node', 'id': 1, 'lat': 4.6, 'lon': -74.1}))
        self.assertIsNone(m.validar_estacion({'tipo': 'way', 'id': 2, 'lat': 4.6, 'lon': -74.1}))
        self.assertIsNone(m.validar_estacion({'tipo': 'relation', 'id': 3, 'lat': None, 'lon': None}))

    def test_rechaza_estacion_invalida(self):
        malas = (
            {'tipo': 'node', 'id': 0, 'lat': 4.6, 'lon': -74.1},
            {'tipo': 'node', 'id': -5, 'lat': 4.6, 'lon': -74.1},
            {'tipo': 'node', 'id': 1.5, 'lat': 4.6, 'lon': -74.1},
            {'tipo': 'node', 'id': True, 'lat': 4.6, 'lon': -74.1},
            {'tipo': 'node', 'id': '1', 'lat': 4.6, 'lon': -74.1},
            {'tipo': 'area', 'id': 1, 'lat': 4.6, 'lon': -74.1},
            {'tipo': 'node', 'id': 1, 'lat': None, 'lon': -74.1},
            {'tipo': 'way', 'id': 1, 'lat': 4.6, 'lon': 200},
            {'tipo': 'way', 'id': 1, 'lat': '4.6', 'lon': -74.1},
            {'tipo': 'way', 'id': 1, 'lat': 4.6, 'lon': -74.1, 'etiquetas': 'EDS'},
        )
        for mala in malas:
            with self.assertRaises(m.DatoInvalido, msg=str(mala)):
                m.validar_estacion(mala)

    def test_contenido_sha256_ignora_fecha_duracion_y_mtime(self):
        est = [{'tipo': 'way', 'id': 2, 'etiquetas': {}}, {'tipo': 'node', 'id': 1, 'etiquetas': {}}]
        base = {'fecha_extraccion': 'a', 'segundos': 1.0, 'estaciones': est,
                'limite_bogota': {'relacion_id': 12893646},
                'pbf': {'nombre': 'co.osm.pbf', 'bytes': 10, 'sha256': 'abc',
                        'fecha_archivo': '2026-12-31T00:00:00+00:00'}}
        otra = {**base, 'fecha_extraccion': 'b', 'segundos': 99.0, 'contenido_sha256': 'x',
                'pbf': {**base['pbf'], 'fecha_archivo': '2027-06-01T12:34:56+00:00'}}
        self.assertEqual(m.contenido_sha256(base), m.contenido_sha256(otra))
        self.assertRegex(m.contenido_sha256(base), r'^[0-9a-f]{64}$')
        self.assertEqual(m.contenido_sha256(base), m.contenido_sha256({**base, 'estaciones': list(reversed(est))}))
        self.assertNotEqual(m.contenido_sha256(base), m.contenido_sha256({**base, 'estaciones': [est[0]]}))

    def test_orden_total_estaciones(self):
        est = [{'tipo': 'relation', 'id': 5}, {'tipo': 'node', 'id': 9}, {'tipo': 'way', 'id': 2}, {'tipo': 'node', 'id': 1}]
        self.assertEqual([(e['tipo'], e['id']) for e in m.ordenar_estaciones(est)],
                         [('node', 1), ('node', 9), ('way', 2), ('relation', 5)])

    def test_sin_shapely_falla(self):
        self.assertTrue(callable(m.requerir_shapely))
        nombres = ('shapely', 'shapely.geometry', 'shapely.ops')
        guardadas = {n: sys.modules.get(n, 'ausente') for n in nombres}
        for nombre in nombres:
            sys.modules[nombre] = None
        try:
            with self.assertRaises(SystemExit):
                m.requerir_shapely()
        finally:
            for nombre, valor in guardadas.items():
                if valor == 'ausente':
                    sys.modules.pop(nombre, None)
                else:
                    sys.modules[nombre] = valor
        try:
            self.assertIsNotNone(m.requerir_shapely())
        except SystemExit:
            self.skipTest('shapely no está instalado')


if __name__ == '__main__':
    unittest.main(argv=['x'], verbosity=1)
`;

const python = process.env.PYTHON ?? 'python3';
const pythonDisponible = spawnSync(python, ['--version'], { encoding: 'utf8' }).error === undefined;

test('Python: sin shapely o con límite, relación o estación inválidos el extracto falla', { skip: pythonDisponible ? false : 'sin python3' }, () => {
  const carpeta = fileURLToPath(new URL('../scripts/estaciones', import.meta.url));
  const r = spawnSync(python, ['-B', '-', carpeta], {
    input: PRUEBA_PYTHON,
    encoding: 'utf8',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(r.status, 0, `${r.stderr}\n${r.stdout}`);
  assert.match(r.stderr, /\bOK\b/);
  assert.doesNotMatch(r.stderr, /FAILED/);
  assert.ok(!existsSync(join(carpeta, '__pycache__')));
});
