import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const python = (() => {
  const candidatos = [
    process.env.QUYCA_PYTHON,
    path.join(os.homedir(), 'projects', 'quyca-tools', 'venv', 'bin', 'python'),
    'python3',
  ].filter(Boolean);
  return candidatos.find((c) => c === 'python3' || existsSync(c)) || 'python3';
})();

function recolectarClaves(valor, salida = new Set()) {
  if (Array.isArray(valor)) {
    for (const item of valor) recolectarClaves(item, salida);
  } else if (valor && typeof valor === 'object') {
    for (const [clave, item] of Object.entries(valor)) {
      salida.add(clave.toLowerCase());
      recolectarClaves(item, salida);
    }
  }
  return salida;
}

function ejecutarFixture(fixture) {
  const dir = mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'quyca-centros-'));
  try {
    const ruta = path.join(dir, 'fixture.json');
    writeFileSync(ruta, JSON.stringify(fixture));
    return execFileSync(python, ['scripts/centros/contar.py', '--entrada', ruta], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('resultado nacional solo publica agregados con fuente, fecha, SHA y ODbL', () => {
  const json = JSON.parse(readFileSync('scripts/centros/resultado.json', 'utf8'));
  assert.equal(json.esquema, 'quyca.centros.v1');
  assert.equal(json.fuente.licencia, 'ODbL 1.0');
  assert.match(json.fuente.atribucion, /OpenStreetMap contributors/);
  assert.match(json.fuente.sha256, /^[0-9a-f]{64}$/);
  assert.equal(json.fuente.sha256, '053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f');
  assert.match(json.fuente.fecha, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.ok(json.fuente.bytes > 0);
  assert.match(json.fuente.dataset, /OpenStreetMap/);
  assert.ok(json.fuente.url.startsWith('https://'));

  const m = json.resumen.shop_mall;
  const c = json.resumen.contornos;
  const s = c.sumas_por_contorno;
  const d = c.senales_de_duplicado;
  assert.equal(m.elementos, m.por_tipo.nodo + m.por_tipo.via + m.por_tipo.relacion);
  assert.equal(m.con_contorno, m.contornos_por_tipo.via + m.contornos_por_tipo.relacion);
  assert.equal(m.con_contorno, c.total);
  assert.equal(m.elementos, 1102);
  assert.equal(m.con_nombre, 967);
  assert.equal(m.con_contorno, 890);
  assert.ok(m.con_pisos <= m.elementos);
  assert.ok(m.con_contorno_y_pisos <= m.con_contorno);
  assert.equal(c.sin_ingreso_mapeado, c.total - c.con_ingreso_mapeado);
  assert.equal(c.sin_tiendas_mapeadas, c.total - c.con_tiendas_mapeadas);

  // Cifras del corte: sumas por contorno, no elementos unicos.
  assert.equal(s.entradas, 428);
  assert.equal(s.comercios, 1280);
  assert.equal(s.areas_comerciales, 137);
  assert.ok(s.entradas >= c.con_ingreso_mapeado);
  assert.ok(s.comercios >= c.con_tiendas_mapeadas);
  assert.match(s.nota, /son sumas por contorno/i);
  assert.match(s.nota, /no entradas, comercios o areas unicos/i);
  assert.match(s.nota, /solapad/i);

  // Cifras del corte: senales espaciales, no duplicados unicos.
  assert.equal(d.radio_metros, 20);
  assert.equal(d.pares_nodos_mismo_comercio, 153);
  assert.equal(d.nodos_en_area_mismo_comercio, 4);
  assert.equal(d.suma_de_senales, d.pares_nodos_mismo_comercio + d.nodos_en_area_mismo_comercio);
  assert.equal(d.suma_de_senales, 157);
  assert.equal(d.contornos_con_senales, 60);
  assert.equal(d.otros_contornos_dentro, 56);
  assert.equal(d.contornos_con_otros_contornos, 50);
  assert.ok(d.suma_de_senales >= d.pares_nodos_mismo_comercio);
  assert.ok(d.suma_de_senales >= d.nodos_en_area_mismo_comercio);
  assert.ok(d.contornos_con_senales <= c.total);
  assert.match(d.nota, /no duplicados unicos/i);
  assert.match(d.nota, /varios pares/i);
  assert.ok(c.con_ingreso_mapeado <= c.total);
  assert.ok(c.con_tiendas_mapeadas <= c.total);

  assert.ok(Array.isArray(json.limitaciones) && json.limitaciones.length >= 8);
  const limitaciones = json.limitaciones.join(' ');
  assert.match(limitaciones, /shop=no/);
  assert.match(limitaciones, /vacant/);
  assert.match(limitaciones, /doble conteo/);
  assert.match(limitaciones, /no son entradas, comercios o areas unicos/i);
  assert.match(limitaciones, /no duplicados unicos/i);

  const claves = recolectarClaves(json);
  for (const prohibida of [
    'nombre', 'name', 'direccion', 'address', 'telefono', 'phone', 'email',
    'contacto', 'contact', 'website', 'web', 'lat', 'lon', 'latitud', 'longitud',
    'coordenadas', 'id', 'osm_id', 'elemento_id',
  ]) {
    assert.ok(!claves.has(prohibida), `clave prohibida en la salida: ${prohibida}`);
  }
  const texto = JSON.stringify(json);
  assert.doesNotMatch(texto, /-7[0-9]\.\d{2,}/);
  assert.doesNotMatch(texto, /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
});

test('agregado reproducible con datos sinteticos sin PBF, excluye shop=no y shop=vacant', () => {
  const anilloA = [[-74.0000, 4.6000], [-74.0010, 4.6000], [-74.0010, 4.6010], [-74.0000, 4.6010]];
  const anilloC = [[-74.0200, 4.6000], [-74.0210, 4.6000], [-74.0210, 4.6010], [-74.0200, 4.6010]];
  const area = [[-74.0009, 4.6002], [-74.0005, 4.6002], [-74.0005, 4.6004], [-74.0009, 4.6004]];
  const fixture = {
    malls: [
      {
        tipo: 'via',
        anillo: anilloA,
        etiquetas: {
          shop: 'mall',
          name: 'PRUEBA SECRETA A',
          'building:levels': '2',
          'contact:phone': '+00 000 000',
          website: 'https://privado.invalid/a',
        },
      },
      { tipo: 'nodo', posicion: [-74.0100, 4.6000], etiquetas: { shop: 'mall' } },
      {
        tipo: 'relacion',
        anillos: [anilloC],
        etiquetas: { shop: 'mall', 'building:levels': '3' },
      },
    ],
    entradas: [
      [-74.0005, 4.6000],
      [-74.0005, 4.6005],
      [-74.0300, 4.6005],
    ],
    comercios: [
      { tipo: 'nodo', posicion: [-74.0002, 4.6008], shop: 'ropa' },
      { tipo: 'nodo', posicion: [-74.00025, 4.6008], shop: 'ropa' },
      { tipo: 'nodo', posicion: [-74.0008, 4.6008], shop: 'comida' },
      { tipo: 'nodo', posicion: [-74.0007, 4.6003], shop: 'ropa' },
      { tipo: 'nodo', posicion: [-74.0300, 4.6005], shop: 'ropa' },
      { tipo: 'area', anillo: area, shop: 'ropa' },
      {
        tipo: 'area',
        anillo: [[-74.0300, 4.6000], [-74.0310, 4.6000], [-74.0310, 4.6010], [-74.0300, 4.6010]],
        shop: 'ropa',
      },
      // Si se contaran, sumarian 5 comercios, 2 pares y 1 nodo en area extra.
      { tipo: 'nodo', posicion: [-74.00030, 4.60060], shop: 'vacant' },
      { tipo: 'nodo', posicion: [-74.00035, 4.60060], shop: 'vacant' },
      { tipo: 'nodo', posicion: [-74.00020, 4.60040], shop: 'vacant' },
      { tipo: 'nodo', posicion: [-74.00060, 4.60060], shop: 'no' },
      { tipo: 'nodo', posicion: [-74.00065, 4.60060], shop: 'no' },
      {
        tipo: 'area',
        anillo: [[-74.00030, 4.60030], [-74.00010, 4.60030], [-74.00010, 4.60050], [-74.00030, 4.60050]],
        shop: 'vacant',
      },
      // Un valor generico si es comercio y se cuenta.
      { tipo: 'nodo', posicion: [-74.00040, 4.60050], shop: 'yes' },
    ],
  };
  const salida1 = ejecutarFixture(fixture);
  const salida2 = ejecutarFixture(fixture);
  assert.equal(salida1, salida2);
  const json = JSON.parse(salida1);
  const m = json.resumen.shop_mall;
  const c = json.resumen.contornos;
  const s = c.sumas_por_contorno;
  const d = c.senales_de_duplicado;
  assert.equal(m.elementos, 3);
  assert.deepEqual(m.por_tipo, { nodo: 1, via: 1, relacion: 1 });
  assert.equal(m.con_nombre, 1);
  assert.equal(m.con_contorno, 2);
  assert.deepEqual(m.contornos_por_tipo, { via: 1, relacion: 1 });
  assert.equal(m.con_pisos, 2);
  assert.equal(m.con_contorno_y_pisos, 2);
  assert.equal(c.total, 2);
  assert.equal(c.con_ingreso_mapeado, 1);
  assert.equal(c.sin_ingreso_mapeado, 1);
  assert.equal(c.con_tiendas_mapeadas, 1);
  assert.equal(c.sin_tiendas_mapeadas, 1);
  assert.equal(s.entradas, 2);
  assert.equal(s.comercios, 5);
  assert.equal(s.areas_comerciales, 1);
  assert.equal(d.pares_nodos_mismo_comercio, 1);
  assert.equal(d.contornos_con_pares_nodos, 1);
  assert.equal(d.nodos_en_area_mismo_comercio, 1);
  assert.equal(d.contornos_con_nodo_en_area, 1);
  assert.equal(d.suma_de_senales, 2);
  assert.equal(d.contornos_con_senales, 1);
  assert.equal(d.otros_contornos_dentro, 0);
  assert.equal(d.contornos_con_otros_contornos, 0);
  for (const secreto of ['PRUEBA SECRETA A', '000 000', 'privado.invalid', 'contact:phone']) {
    assert.ok(!salida1.includes(secreto), `se filtro un dato privado: ${secreto}`);
  }
  const claves = recolectarClaves(json);
  for (const prohibida of ['nombre', 'name', 'telefono', 'phone', 'website', 'contact', 'lat', 'lon', 'id']) {
    assert.ok(!claves.has(prohibida), `clave prohibida en la salida de prueba: ${prohibida}`);
  }
});

test('sumas por contorno y senales cuentan doble con contornos solapados', () => {
  const fixture = {
    malls: [
      {
        tipo: 'via',
        anillo: [[-74.0000, 4.6000], [-74.0010, 4.6000], [-74.0010, 4.6010], [-74.0000, 4.6010]],
        etiquetas: { shop: 'mall' },
      },
      {
        tipo: 'via',
        anillo: [[-74.0004, 4.6001], [-74.0012, 4.6001], [-74.0012, 4.6009], [-74.0004, 4.6009]],
        etiquetas: { shop: 'mall' },
      },
    ],
    // Una entrada y un par de nodos (dos nodos shop=pan a ~2 m) en el solape.
    entradas: [[-74.00060, 4.60040]],
    comercios: [
      { tipo: 'nodo', posicion: [-74.00070, 4.60050], shop: 'pan' },
      { tipo: 'nodo', posicion: [-74.00072, 4.60050], shop: 'pan' },
    ],
  };
  const json = JSON.parse(ejecutarFixture(fixture));
  const c = json.resumen.contornos;
  const s = c.sumas_por_contorno;
  const d = c.senales_de_duplicado;
  assert.equal(c.total, 2);
  assert.equal(c.con_ingreso_mapeado, 2);
  assert.equal(c.con_tiendas_mapeadas, 2);
  // 1 entrada y 2 nodos unicos, pero cada contorno los contiene: sumas = 2 y 4.
  assert.equal(s.entradas, 2);
  assert.equal(s.comercios, 4);
  assert.equal(s.areas_comerciales, 0);
  assert.match(s.nota, /solapad/i);
  // 1 par unico, pero aparece en ambos contornos: 2 senales.
  assert.equal(d.pares_nodos_mismo_comercio, 2);
  assert.equal(d.contornos_con_pares_nodos, 2);
  assert.equal(d.suma_de_senales, 2);
  assert.equal(d.contornos_con_senales, 2);
  // Cada contorno contiene el punto representativo del otro: solape, no duplicado.
  assert.equal(d.otros_contornos_dentro, 2);
  assert.equal(d.contornos_con_otros_contornos, 2);
});
