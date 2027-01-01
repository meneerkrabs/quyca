import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const python = process.env.PYTHON || 'python3';
const TIPOS_RELACION = ['multipolygon', 'boundary', 'site', 'otro', 'sin_tipo'];
const reglas = fileURLToPath(new URL('../scripts/zonas/reglas.py', import.meta.url));
const salida = fileURLToPath(new URL('../scripts/zonas/agregados.json', import.meta.url));
const leeme = fileURLToPath(new URL('../scripts/zonas/LEEME.md', import.meta.url));

function ejecutar(casos) {
  const r = spawnSync(python, [reglas], { input: JSON.stringify(casos), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { datos: JSON.parse(r.stdout), texto: r.stdout };
}

test('clasifica etiquetas, geometría y superposición explícita sin PBF', () => {
  const casos = [
    { tipo: 'node', id: 700001, etiquetas: { leisure: 'park', name: 'NO PUBLICAR', phone: '+57 000', lat: 1.23, lon: -4.56 } },
    { tipo: 'way', refs: [1, 2, 3, 4, 1], id: 700002, etiquetas: { leisure: 'playground' } },
    { tipo: 'way', refs: [1, 2, 3, 4], id: 700003, etiquetas: { leisure: 'nature_reserve' } },
    { tipo: 'relation', tipo_relacion: 'multipolygon', id: 700004, etiquetas: { boundary: 'national_park' } },
    { tipo: 'node', id: 700005, etiquetas: { 'garden:type': 'botanical' } },
    { tipo: 'way', refs: [1, 2, 3, 4, 1], id: 700006, etiquetas: { leisure: 'nature_reserve', boundary: 'national_park' } },
    { tipo: 'node', id: 700007, etiquetas: { leisure: 'park', 'garden:type': 'botanical' } },
    { tipo: 'relation', tipo_relacion: 'boundary', id: 700008, etiquetas: { boundary: 'national_park' } },
    { tipo: 'way', refs: [1, 2, 3, 4, 1], id: 700009, etiquetas: { leisure: 'park' } },
    { tipo: 'node', id: 700010, etiquetas: { leisure: 'garden', 'garden:type': 'botanical' } },
    { tipo: 'node', id: 700011, etiquetas: { leisure: 'parking', amenity: 'parking' } },
  ];
  const { datos, texto } = ejecutar(casos);
  const totales = Object.fromEntries(Object.entries(datos.categorias).map(([k, v]) => [k, v.total]));
  assert.deepEqual(totales, {
    parque: 3,
    zona_juegos: 1,
    reserva_natural: 2,
    parque_nacional: 3,
    jardin_botanico: 3,
  });
  assert.deepEqual(datos.categorias.parque.geometria, { nodo: 2, via_abierta: 0, via_cerrada: 1, relacion: 0 });
  assert.deepEqual(datos.categorias.zona_juegos.geometria, { nodo: 0, via_abierta: 0, via_cerrada: 1, relacion: 0 });
  assert.deepEqual(datos.categorias.reserva_natural.geometria, { nodo: 0, via_abierta: 1, via_cerrada: 1, relacion: 0 });
  assert.deepEqual(datos.categorias.parque_nacional.geometria, { nodo: 0, via_abierta: 0, via_cerrada: 1, relacion: 2 });
  assert.deepEqual(datos.categorias.parque_nacional.relaciones_por_tipo, { multipolygon: 1, boundary: 1, site: 0, otro: 0, sin_tipo: 0 });
  assert.deepEqual(datos.categorias.jardin_botanico.geometria, { nodo: 3, via_abierta: 0, via_cerrada: 0, relacion: 0 });
  assert.equal(datos.elementos_unicos, 10);
  assert.equal(datos.superposicion_explicita.elementos, 2);
  assert.deepEqual(datos.superposicion_explicita.combinaciones, [
    { categorias: ['jardin_botanico', 'parque'], elementos: 1 },
    { categorias: ['parque_nacional', 'reserva_natural'], elementos: 1 },
  ]);
  for (const prohibido of ['NO PUBLICAR', '+57 000', '1.23', '-4.56', '700001', '700006', '700010']) {
    assert.ok(!texto.includes(prohibido), `no debe publicar ${prohibido}`);
  }
  assert.ok(!texto.includes('\u2014'));
});

test('el type de una relación es texto libre y solo sale una lista fija de tipos', () => {
  const casos = [
    { tipo: 'relation', tipo_relacion: 'multipolygon', id: 700101, etiquetas: { boundary: 'national_park' } },
    { tipo: 'relation', tipo_relacion: 'boundary', id: 700102, etiquetas: { boundary: 'national_park' } },
    { tipo: 'relation', tipo_relacion: 'site', id: 700103, etiquetas: { leisure: 'park' } },
    { tipo: 'relation', tipo_relacion: 'Parque Nacional NO PUBLICAR +57 000', id: 700104, etiquetas: { boundary: 'national_park' } },
    { tipo: 'relation', tipo_relacion: 'Multipolygon', id: 700105, etiquetas: { boundary: 'national_park' } },
    { tipo: 'relation', tipo_relacion: '   ', id: 700106, etiquetas: { leisure: 'park' } },
    { tipo: 'relation', id: 700107, etiquetas: { leisure: 'park' } },
  ];
  const { datos, texto } = ejecutar(casos);
  for (const prohibido of ['NO PUBLICAR', '+57 000', 'Parque Nacional', 'Multipolygon', '700104', '700106']) {
    assert.ok(!texto.includes(prohibido), `no debe publicar ${prohibido}`);
  }
  assert.deepEqual(Object.keys(datos.categorias.parque_nacional.relaciones_por_tipo), TIPOS_RELACION);
  assert.deepEqual(datos.categorias.parque_nacional.relaciones_por_tipo, { multipolygon: 1, boundary: 1, site: 0, otro: 2, sin_tipo: 0 });
  assert.deepEqual(datos.categorias.parque.relaciones_por_tipo, { multipolygon: 0, boundary: 0, site: 1, otro: 0, sin_tipo: 2 });
  for (const [nombre, c] of Object.entries(datos.categorias)) {
    assert.deepEqual(Object.keys(c.relaciones_por_tipo), TIPOS_RELACION, nombre);
    assert.equal(Object.values(c.relaciones_por_tipo).reduce((a, b) => a + b, 0), c.geometria.relacion, nombre);
  }
});

test('una vía cerrada necesita al menos cuatro nodos y los mismos extremos', () => {
  const casos = [
    { tipo: 'way', refs: [1], etiquetas: { leisure: 'park' } },
    { tipo: 'way', refs: [1, 1], etiquetas: { leisure: 'park' } },
    { tipo: 'way', refs: [1, 2, 1], etiquetas: { leisure: 'park' } },
    { tipo: 'way', refs: [1, 2, 3, 1], etiquetas: { leisure: 'park' } },
    { tipo: 'way', refs: [1, 2, 3, 4], etiquetas: { leisure: 'park' } },
    { tipo: 'way', refs: [1, 2, 3, 4, 5, 1], etiquetas: { leisure: 'park' } },
    { tipo: 'way', refs: [1, 2, 3, 4, 1], etiquetas: {} },
  ];
  const { datos } = ejecutar(casos);
  assert.deepEqual(datos.categorias.parque.geometria, { nodo: 0, via_abierta: 4, via_cerrada: 2, relacion: 0 });
  assert.equal(datos.categorias.parque.total, 6);
});

test('agregados.json cumple esquema, metadatos, aritmética y privacidad', () => {
  const bruto = readFileSync(salida, 'utf8');
  const datos = JSON.parse(bruto);
  assert.ok(!bruto.includes('\u2014'));
  assert.equal(datos.version, 1);
  const fuente = datos.fuente;
  assert.equal(fuente.proveedor, 'Geofabrik');
  assert.equal(fuente.url, 'https://download.geofabrik.de/south-america/colombia-latest.osm.pbf');
  assert.equal(fuente.archivo, 'colombia-latest.osm.pbf');
  assert.equal(fuente.atribucion, '© OpenStreetMap contributors');
  assert.equal(fuente.licencia, 'ODbL 1.0');
  assert.equal(fuente.url_licencia, 'https://www.openstreetmap.org/copyright');
  assert.match(fuente.fecha_cabecera_pbf, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.match(fuente.sha256, /^[0-9a-f]{64}$/);

  const etiquetas = {
    parque: 'leisure=park',
    zona_juegos: 'leisure=playground',
    reserva_natural: 'leisure=nature_reserve',
    parque_nacional: 'boundary=national_park',
    jardin_botanico: 'garden:type=botanical',
  };
  assert.deepEqual(Object.keys(datos.categorias).sort(), Object.keys(etiquetas).sort());
  let suma = 0;
  let repetidos = 0;
  for (const [nombre, etiqueta] of Object.entries(etiquetas)) {
    const c = datos.categorias[nombre];
    assert.equal(c.etiqueta, etiqueta);
    assert.ok(Number.isInteger(c.total) && c.total >= 0);
    assert.deepEqual(Object.keys(c.geometria).sort(), ['nodo', 'relacion', 'via_abierta', 'via_cerrada']);
    let subtotal = 0;
    for (const n of Object.values(c.geometria)) {
      assert.ok(Number.isInteger(n) && n >= 0);
      subtotal += n;
    }
    assert.equal(subtotal, c.total);
    let relaciones = 0;
    assert.deepEqual(Object.keys(c.relaciones_por_tipo), TIPOS_RELACION, `${nombre}: tipos de relación fuera de la lista fija`);
    for (const n of Object.values(c.relaciones_por_tipo)) {
      assert.ok(Number.isInteger(n) && n >= 0);
      relaciones += n;
    }
    assert.equal(relaciones, c.geometria.relacion);
    suma += c.total;
  }
  const superposicion = datos.superposicion_explicita;
  let elementos = 0;
  for (const combo of superposicion.combinaciones) {
    assert.ok(combo.categorias.length >= 2);
    assert.deepEqual(combo.categorias, [...new Set(combo.categorias)].sort());
    for (const c of combo.categorias) assert.ok(Object.hasOwn(etiquetas, c));
    assert.ok(Number.isInteger(combo.elementos) && combo.elementos > 0);
    elementos += combo.elementos;
    repetidos += (combo.categorias.length - 1) * combo.elementos;
  }
  assert.equal(superposicion.elementos, elementos);
  assert.equal(datos.elementos_unicos, suma - repetidos);
  assert.ok(Array.isArray(datos.limites) && datos.limites.length >= 3);
  for (const limite of datos.limites) assert.equal(typeof limite, 'string');

  const prohibidas = new Set([
    'id', 'identificador', 'osm_id', 'name', 'nombre', 'contacto', 'contact',
    'phone', 'telefono', 'email', 'correo', 'lat', 'lon', 'latitud', 'longitud',
    'coordenadas', 'direccion', 'ubicacion', 'tags',
  ]);
  function revisar(valor, ruta) {
    if (Array.isArray(valor)) {
      valor.forEach((v, i) => revisar(v, `${ruta}[${i}]`));
    } else if (valor && typeof valor === 'object') {
      for (const [k, v] of Object.entries(valor)) {
        assert.ok(!prohibidas.has(k.toLowerCase()), `clave no permitida: ${ruta}.${k}`);
        revisar(v, `${ruta}.${k}`);
      }
    }
  }
  revisar(datos, 'datos');
});

test('textos del espacio asignado sin raya larga ni rutas locales', () => {
  for (const ruta of [reglas, leeme, salida,
    fileURLToPath(new URL('../scripts/zonas/agregados.py', import.meta.url))]) {
    const texto = readFileSync(ruta, 'utf8');
    assert.ok(!texto.includes('\u2014'), `raya larga en ${ruta}`);
    assert.ok(!/\/(?:home|Users)\//.test(texto), `ruta local en ${ruta}`);
  }
});
