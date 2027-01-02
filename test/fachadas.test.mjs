import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Ray, Vector3 } from 'three';
import { fotos, frentes } from '../src/bogota/carrera3.js';
import { identificar, construir } from '../src/bogota/fachadas.js';
import { suelo, relieve, vectores } from '../src/continente/datos.js';
import { dividir } from '../src/continente/malla.js';
import { retiro } from '../src/continente/retiro.js';
import { abrirBloque, compactar } from '../src/continente/compactar.js';

test('Ficha, crédito y reparto completo de cada frente', async () => {
  const fuentes = await readFile('src/index.html', 'utf8');
  const doc = await readFile('docs/FACHADAS.md', 'utf8');
  const fin = new Map();
  for (const f of frentes) {
    assert.equal(f.desde, fin.get(f.huella) ?? 0);
    assert.ok(f.hasta > f.desde && f.hasta <= 1);
    fin.set(f.huella, f.hasta);
    assert.ok(f.altura > 3 && f.altura < 15 && Number.isInteger(f.pisos));
    assert.match(f.vanos, /^[pgvrsabt-]+(\/[pgvrsabt-]+)*$/);
    for (const fuente of [fuentes, doc]) assert.ok(fuente.includes('pKey=' + fotos[f.foto]));
  }
  assert.equal(frentes.length, 22);
  assert.ok([...fin.values()].every((x) => x === 1));
});

test('La muestra conserva todas las huellas tras el retiro y reduce el lote lejano', async () => {
  const b = await readFile('data/teselas/t-741_45.tesela');
  const o = { x: 0, z: 0 },
    t = relieve(await suelo(b.buffer, o)),
    v = await vectores(b.buffer, o);
  assert.equal(identificar({ ...t, ix: -740 }, v), undefined);
  // El mapa nacional cambia los índices, el orden de los vértices y el retiro.
  const copia = v.buildings
    .filter((b) => frentes.some((f) => f.huella === b.id))
    .map((b) => ({
      ...b,
      id: b.id + 100,
      ring: [...b.ring].reverse(),
    }));
  const alternas = identificar(t, { buildings: copia });
  assert.equal(alternas?.ids.get(40631), 40531);
  const cantidad = v.buildings.length;
  const { ids, rellenos } = identificar(t, v);
  assert.equal(v.buildings.length, cantidad);
  const vistas = new Set();
  for (const bloque of dividir(t, v, rellenos)) {
    if (!bloque.buildings.some((b) => ids.has(b.id))) continue;
    compactar(bloque, t.X0, t.Z0);
    const g = abrirBloque(bloque);
    retiro(g);
    const casas = g.buildings.filter((b) => ids.has(b.id));
    casas.forEach((b) => vistas.add(ids.get(b.id)));
    const [cerca, lejos] = [true, false].map((detalle) => construir(t, casas, ids, t.X0, t.Z0, detalle));
    assert.ok(cerca.index.length > lejos.index.length && lejos.index.length);
    for (const l of [cerca, lejos]) {
      // Una persona puede entrar al retranqueo de la casa azul. Ningún muro
      // visual debe cortar ese recorrido libre de colisiones.
      if (casas.some((b) => ids.get(b.id) === 40675)) {
        const ang = (34 * Math.PI) / 180,
          u = Math.sin(ang),
          w = Math.cos(ang);
        const x = 865683.597 + 16 * u,
          z = 990075.1704 - 16 * w;
        const ray = new Ray(new Vector3(x - t.X0, t.height(x, z) + 1.6, z - t.Z0), new Vector3(w, 0, u));
        const p = new Vector3();
        const vertice = (i) => new Vector3().fromArray(l.position, 3 * l.index[i]);
        for (let i = 0; i < l.index.length; i += 3) {
          if (ray.intersectTriangle(vertice(i), vertice(i + 1), vertice(i + 2), false, p))
            assert.ok(ray.origin.distanceTo(p) > 6, 'Falso muro en el patio');
        }
      }
      assert.ok(l.position.every(Number.isFinite));
      assert.ok(l.index.every((i) => i < l.position.length / 3));
      assert.equal(l.color.length, l.position.length);
      assert.equal(l.ventana.length, l.position.length / 3);
      assert.ok(l.ventana.some(v => v > 0 && v < 128));
      assert.ok(l.ventana.includes(0));
      for (let i = 0; i < l.index.length; i += 3) {
        const muestra = l.ventana[l.index[i]];
        assert.equal(l.ventana[l.index[i + 1]], muestra);
        assert.equal(l.ventana[l.index[i + 2]], muestra);
      }
      assert.equal(l.panete.length * 3, l.position.length * 2);
    }
  }
  assert.deepEqual(vistas, new Set(frentes.map((f) => f.huella)));
});
