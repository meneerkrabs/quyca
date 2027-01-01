import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { fresh, restore } from '../src/game/state.js';
import { shops, products, checkout, consume, clear } from '../src/interiors/rules.js';
import { room, dispose } from '../src/interiors/scene.js';
import { local, plano, libre, objetivo, vecinos, fuentes } from '../src/interiors/descuento/plano.js';
import { cola } from '../src/interiors/descuento/cola.js';
import { superponer } from '../src/interiors/descuento/salon.js';

const t = (_, es) => es;
const plan = plano();

// Los letreros se dibujan en un canvas del navegador; aquí basta con que exista.
function conDocumento(fn) {
  const anterior = globalThis.document;
  const lienzo = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {} }) });
  globalThis.document = { createElement: () => lienzo() };
  try { return fn(); } finally {
    if (anterior === undefined) delete globalThis.document; else globalThis.document = anterior;
  }
}

test('el formato parte de la única tienda de descuento de tiendas.json y no define otra', () => {
  assert.equal(shops.filter(s => s.tipo === 'descuento').length, 1);
  assert.equal(local.id, 'n8255890959');
  assert.equal(local.nombre, 'D1');
  assert.equal(local.carton, true);
  assert.deepEqual(plan.caja, local.caja);
  assert.ok(plan.cerrada.ancho < local.caja[2]);
  assert.equal(plan.cerrada.z, local.caja[1]);
  // Los palés venden del catálogo compartido y no quitan ningún estante.
  const ids = fuentes(local, plan).flatMap(f => f.ids);
  for (const p of plan.palés) assert.ok(Object.hasOwn(products, p.id));
  for (const [, , , ...estantes] of local.estantes) for (const id of estantes) assert.ok(ids.includes(id));
  assert.equal(fuentes(local, plan).filter(f => f.tipo === 'estante').length, local.estantes.length);
  assert.equal(plano({ ...local, id: 'otra' }).puestos.length, 4, 'otra tienda del mismo tipo');
  assert.equal(plano({ ...local, tipo: 'supermercado' }), null, 'solo el formato descuento');
  assert.equal(plano(null), null);
});

test('geometría: cajas de cartón abiertas dentro de la sala, una caja abierta y otra cerrada', () => {
  conDocumento(() => {
    const grupo = superponer(local);
    const mallas = [];
    grupo.traverse(o => { if (o.isMesh) mallas.push(o); });
    assert.ok(mallas.length <= 12, 'pocos lotes: ' + mallas.length);
    const m = new T.Matrix4(), pos = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    let instancias = 0, solapas = 0;
    for (const malla of mallas) {
      assert.ok(malla.geometry && malla.material);
      if (!malla.isInstancedMesh) {
        assert.ok(Math.abs(malla.position.x) <= local.ancho / 2 && malla.position.z <= 0 && malla.position.z >= -local.fondo);
        continue;
      }
      for (let i = 0; i < malla.count; i++) {
        malla.getMatrixAt(i, m);
        m.decompose(pos, q, s);
        instancias++;
        // Caja envolvente real de la pieza girada: cada columna de la matriz ya lleva su escala.
        const e = m.elements;
        const hx = (Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8])) / 2;
        const hy = (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) / 2;
        const hz = (Math.abs(e[2]) + Math.abs(e[6]) + Math.abs(e[10])) / 2;
        assert.ok(Math.abs(pos.x) + hx <= local.ancho / 2 + .05 && pos.z - hz >= -local.fondo - .05 && pos.z + hz <= .05 &&
          pos.y - hy >= -.05 && pos.y + hy <= 3.9,
          'pieza dentro de la sala: ' + [pos.x, pos.y, pos.z, s.x, s.y, s.z].map(v => v.toFixed(2)));
        if (malla.geometry.type === 'BoxGeometry' && Math.hypot(q.x, q.y, q.z) > .1) solapas++;
      }
    }
    assert.ok(instancias >= 150, instancias);
    assert.ok(solapas >= 16, 'solapas abiertas: ' + solapas);
    // Desde arriba: la fila se pisa, los palés y la caja cerrada son sólidos.
    grupo.updateMatrixWorld(true);
    const encima = (x, z) => {
      const r = new T.Raycaster(new T.Vector3(x, 3.5, z), new T.Vector3(0, -1, 0));
      return r.intersectObject(grupo, true)[0]?.point.y;
    };
    for (const [x, z] of plan.puestos) assert.ok(encima(x, z) < .05, 'fila libre encima ' + [x, z]);
    for (const p of plan.palés) assert.ok(encima(p.x, p.z) > .3, 'palé sólido ' + p.id);
    assert.ok(encima(plan.cerrada.x, plan.cerrada.z) > .9);
    assert.ok(encima(local.caja[0], local.caja[1]) === undefined, 'la caja abierta la dibuja el interior compartido');
    const textos = plan.carteles.map(c => c.texto);
    assert.ok(textos.includes('CAJA 2 · CERRADA'));
    assert.ok(textos.some(x => x.startsWith('FILA')));
    assert.equal(textos.filter(x => x.startsWith('02')).length, 1);
    assert.ok(!textos.some(x => x.startsWith('01')), 'el letrero de la caja 1 es del interior compartido');
    for (const c of plan.carteles) assert.ok(!c.texto.includes('\u2014'));
    assert.equal(superponer({ ...local, tipo: 'supermercado' }), null);
  });
});

test('paso libre: de la puerta a cada estante, a cada palé, a la cabecera de la fila y de vuelta', () => {
  const paso = .05, inicio = [0, -.65];
  // Índices enteros en unidades de 5 cm: evita llaves «-0.00» y «0.00» distintas.
  const clave = (x, z) => Math.round(x * 20) + ',' + Math.round(z * 20);
  const caminables = new Set();
  for (let x = -4.65; x <= 4.66; x += paso) for (let z = -8.65; z <= -.34; z += paso)
    if (libre(local, x, z, plan)) caminables.add(clave(x, z));
  const vistas = new Set([clave(...inicio)]);
  const colaBfs = [inicio];
  for (let i = 0; i < colaBfs.length; i++) {
    const [x, z] = colaBfs[i];
    for (const [dx, dz] of [[paso, 0], [-paso, 0], [0, paso], [0, -paso]]) {
      const k = clave(x + dx, z + dz);
      if (caminables.has(k) && !vistas.has(k)) { vistas.add(k); colaBfs.push([x + dx, z + dz]); }
    }
  }
  assert.ok(caminables.size > 2000, caminables.size);
  assert.equal(vistas.size, caminables.size, 'ningún rincón aislado');
  const cerca = (x, z) => { assert.ok(caminables.has(clave(x, z)), 'no se puede pisar ' + [x, z]); assert.ok(vistas.has(clave(x, z)), 'no se llega a ' + [x, z]); };
  // Puerta y salida libres a ambos lados.
  for (const x of [-.8, 0, .8]) cerca(x, -.4);
  // Frente de cada estante compartido y de cada palé. Los clientes fijos de tiendas.json
  // siguen en su sitio: donde uno de ellos estorba, se comprueba el punto vecino.
  for (const [a, b, w] of local.estantes) for (const dx of [-w / 2 + .3, 0, w / 2 - .3])
    cerca(...(clear(local, a + dx, b + 1) ? [a + dx, b + 1] : [a + dx + .5, b + 1]));
  for (const p of plan.palés) cerca(p.x, p.z + 1.05);
  cerca(plan.palés[0].x, plan.palés[0].z - 1.05);
  // Toda la fila, desde la entrada hasta la cabecera, y la zona de carritos.
  for (const [x, z] of plan.puestos) cerca(x, z);
  cerca(local.caja[0], -.75);
  cerca(local.carrito[0], local.carrito[1] + 1.1);
  // Detrás de los carritos ya está la caja cerrada: no se pasa por ahí.
  assert.ok(!libre(local, local.carrito[0], local.carrito[1] - 1.1, plan));
  // Fondo de la sala y esquinas útiles.
  cerca(0, -7.5);
  cerca(-3.5, -6.2);
  cerca(3.8, -5.6);
  cerca(3.8, -7);
  cerca(4.4, -1.2);
  cerca(-4.4, -3.1);
  cerca(-4.4, -6.5);
  // Lo que estorba no se atraviesa: rieles, palés, caja cerrada, cajero, surtidor, cartón.
  for (const b of [...plan.rieles, ...plan.palés, plan.cerrada, plan.esquina, plan.porSurtir, plan.trasCaja,
    { x: local.carrito[0], z: local.carrito[1] }, { x: local.caja[0], z: local.caja[1] }, { x: local.caja[0], z: local.caja[1] - 1 },
    { x: plan.surtidor.x, z: plan.surtidor.z }, { x: 4.4, z: -2.8 }])
    assert.ok(!libre(local, b.x, b.z, plan), 'bloqueado ' + [b.x, b.z]);
  for (const [x, z] of local.clientes) assert.ok(!libre(local, x, z, plan));
  // Los rieles no dejan pasar entre la fila y el pasillo.
  assert.ok(!libre(local, 1.15, -2.25, plan) && !libre(local, 2.55, -2.25, plan));
  assert.ok(libre(local, 0, -2.25, plan) && libre(local, 3.5, -1.5, plan));
  // La fila por defecto no estorba más allá de sus puestos.
  const fila = cola(local, plan, 2);
  for (const [x, z] of fila.npcs()) assert.ok(!libre(local, x, z, plan, fila) && libre(local, x, z, plan));
  assert.ok(libre(local, plan.puestos[0][0], plan.puestos[0][1], plan, null));
});

test('la fila avanza despacio, a veces no avanza y solo se paga desde la cabecera', () => {
  let parones = 0;
  for (const semilla of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const fila = cola(local, plan, semilla);
    const [hx, hz] = plan.puestos[0];
    assert.ok(fila.delante >= 1 && fila.delante <= 3);
    assert.ok(!fila.cabeza(hx, hz));
    assert.equal(fila.npcs().length, fila.delante);
    assert.deepEqual(fila.npcs()[0], [hx, hz]);
    // Con gente delante no hay acción en la caja, ni siquiera en la cabecera.
    assert.equal(objetivo(local, { x: hx, z: hz, yaw: 0, basket: ['agua'] }, fila, t, plan), null);
    assert.match(fila.linea(t), /^Fila · [123] /);
    assert.doesNotMatch(fila.linea(t), /delante/);
    // Esperar en el primer puesto libre.
    let tiempo = 0;
    while (fila.delante > 0 && tiempo < 150) {
      const [x, z] = plan.puestos[fila.delante];
      fila.actualizar(.1, x, z);
      tiempo += .1;
      if (fila.aviso) { parones++; assert.match(fila.linea(t), /delante · «.*»$/); }
    }
    assert.equal(fila.delante, 0, 'la fila se vacía');
    assert.ok(tiempo >= 4, 'nadie se salta la fila: ' + tiempo);
    assert.equal(fila.linea(t), 'Caja libre');
    const pagar = objetivo(local, { x: hx, z: hz, yaw: 0, basket: ['agua'] }, fila, t, plan);
    assert.deepEqual(pagar, { pay: true, label: 'Pagar · $1.500' });
    assert.equal(objetivo(local, { x: hx, z: hz, yaw: 0, basket: [] }, fila, t, plan).label, 'Canasta vacía');
    // Fuera de la fila, o mirando desde el pasillo, no se paga.
    assert.equal(objetivo(local, { x: .7, z: -2.8, yaw: 0, basket: ['agua'] }, fila, t, plan), null);
    assert.equal(objetivo(local, { x: 2.9, z: -5, yaw: 0, basket: ['agua'] }, fila, t, plan), null);
    assert.equal(objetivo(local, { x: hx, z: -.9, yaw: 0, basket: ['agua'] }, fila, t, plan), null);
    // Al irse, la caja queda libre un rato y luego llega otra persona.
    for (let k = 0; k < 50; k++) fila.actualizar(.1, 0, -1);
    assert.equal(fila.delante, 0, 'la caja queda libre un rato');
    for (let k = 0; k < 150 && !fila.delante; k++) fila.actualizar(.1, 0, -1);
    assert.ok(fila.delante >= 1 && !fila.cabeza(hx, hz), 'luego llega otra persona');
    // Mientras uno espera en la cabecera no se cuela nadie.
    const otra = cola(local, plan, semilla);
    while (otra.delante > 0) otra.actualizar(.1, plan.puestos[otra.delante][0], plan.puestos[otra.delante][1]);
    for (let k = 0; k < 300; k++) otra.actualizar(.1, hx, hz);
    assert.equal(otra.delante, 0);
    assert.ok(otra.cabeza(hx, hz) && !otra.cabeza(0, -1));
  }
  assert.ok(parones >= 1, 'la fila también se detiene');
  assert.equal(cola(null), null);
});

test('afrekenen: una sola factura con productos de los palés, también al recargar', () => {
  const [p1, p2, p3] = plan.palés;
  assert.deepEqual(objetivo(local, { x: p1.x, z: p1.z + 1.1, yaw: 0, basket: [] }, null, t, plan),
    { id: 'mango', palé: true, label: 'Tomar · Mango con Ñapa · $1.200' });
  assert.equal(objetivo(local, { x: p2.x, z: p2.z - 1.1, yaw: 0, basket: [] }, null, t, plan).id, 'agua');
  assert.equal(objetivo(local, { x: p3.x, z: p3.z + 1.05, yaw: 0, basket: [] }, null, t, plan).label, 'Tomar · Arroz Qué Pegao · $3.200');
  assert.equal(objetivo(local, { x: p1.x + 1.1, z: p1.z, yaw: 0, basket: [] }, null, t, plan), null, 'no se toma de costado');
  // Los estantes compartidos siguen funcionando con su mismo alcance.
  assert.deepEqual(objetivo(local, { x: -1.1, z: -3.1, yaw: 0, basket: [] }, null, t, plan),
    { id: 'arroz', palé: false, label: 'Tomar · Arroz Qué Pegao · $3.200' });
  assert.equal(objetivo(local, { x: -3.2, z: -3.1, yaw: 0, basket: [] }, null, t, plan).id, 'agua');
  assert.equal(objetivo(local, { x: 0, z: -7.4, yaw: 0, basket: [] }, null, t, plan).id, 'jugo');
  assert.equal(objetivo(local, { x: 0, z: -6.5, yaw: 0, basket: [] }, null, t, plan), null);
  // La salida, como en el interior compartido: de frente a la puerta.
  assert.deepEqual(objetivo(local, { x: 0, z: -.5, yaw: Math.PI, basket: [] }, null, t, plan), { exit: true, label: 'Salir' });
  assert.equal(objetivo(local, { x: 0, z: -.5, yaw: 0, basket: [] }, null, t, plan), null);
  const cesta = ['mango', 'agua', 'agua'];
  const s = fresh();
  assert.equal(checkout(s, 'descuento-1', cesta), 4200);
  const cargado = restore(JSON.parse(JSON.stringify(s)));
  assert.equal(checkout(cargado, 'descuento-1', cesta), 0);
  assert.equal(cargado.cash, 85000 - 4200);
  assert.equal(cargado.found.length, 3);
  assert.ok(consume(cargado, cargado.found[0].id));
  assert.equal(cargado.found.length, 2);
  assert.equal(objetivo(local, { x: 0, z: -.5, yaw: Math.PI, basket: [] }, null, t, null), null);
});

test('opruimen: al salir se liberan las mallas y texturas del formato con la sala, y la fila se cierra', () => {
  conDocumento(() => {
    const escena = new T.Scene();
    escena.add(room(local), superponer(local));
    const total = { geometria: 0, material: 0, textura: 0 }, liberados = { geometria: 0, material: 0, textura: 0 };
    let instancias = 0;
    escena.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.addEventListener('dispose', () => liberados.geometria++);
      o.material.addEventListener('dispose', () => liberados.material++);
      total.geometria++;
      total.material++;
      if (o.material.map) { o.material.map.addEventListener('dispose', () => liberados.textura++); total.textura++; }
      if (o.isInstancedMesh) instancias++;
    });
    assert.ok(total.geometria > 20 && total.textura >= 10 && instancias >= 5, total);
    const formato = escena.getObjectByName('descuento');
    assert.ok(formato && formato.children.length >= 10);
    dispose(escena);
    assert.deepEqual(liberados, total);
  });
  const fila = cola(local, plan, 3);
  fila.actualizar(.1, plan.puestos[1][0], plan.puestos[1][1]);
  assert.ok(fila.dentro && fila.delante >= 1);
  fila.cerrar();
  assert.ok(fila.cerrado && !fila.dentro);
  assert.deepEqual(fila.npcs(), []);
  assert.equal(fila.linea(t), '');
  fila.actualizar(500, plan.puestos[0][0], plan.puestos[0][1]);
  assert.ok(!fila.cabeza(plan.puestos[0][0], plan.puestos[0][1]) && fila.delante === 0);
  assert.equal(vecinos(local, plan, fila).length, 2);
});

test('vecinos: un cajero, la gente de la fila y un surtidor, siempre donde el jugador no puede estar', () => {
  const fila = cola(local, plan, 2);
  fila.actualizar(.1, plan.puestos[fila.delante][0], plan.puestos[fila.delante][1]);
  const gente = vecinos(local, plan, fila);
  assert.equal(gente.filter(g => g.id === 'caja').length, 1);
  assert.equal(gente.filter(g => g.id.startsWith('fila')).length, fila.delante);
  assert.equal(gente.filter(g => g.id === 'surtidor').length, 1);
  for (const g of gente) {
    assert.ok(g.y === 0 && g.look >= 0 && g.look < 99 && Math.abs(g.yaw) <= Math.PI);
    assert.ok(Math.abs(g.x) < local.ancho / 2 && g.z < 0 && g.z > -local.fondo);
    assert.ok(!libre(local, g.x, g.z, plan, fila), 'el jugador no ocupa su sitio: ' + g.id);
  }
  assert.deepEqual(gente.find(g => g.id === 'caja'), { id: 'caja', x: local.caja[0], y: 0, z: local.caja[1] - 1, yaw: 0, look: 4 });
  assert.equal(gente.find(g => g.id === 'fila0').yaw, Math.PI);
  for (const g of gente.filter(g => g.id.startsWith('fila'))) assert.equal(g.yaw, Math.PI);
  // No comparten sitio con los clientes fijos de tiendas.json ni con los palés.
  for (const g of gente) for (const [x, z] of local.clientes) assert.ok(Math.hypot(g.x - x, g.z - z) > .5);
  for (const g of gente) for (const p of plan.palés) assert.ok(Math.hypot(g.x - p.x, g.z - p.z) > 1);
  const sinFila = vecinos(local, plan, null);
  assert.equal(sinFila.length, 2);
  assert.deepEqual(vecinos({ ...local, id: 'otra' }, plano({ ...local, id: 'otra' }), null).length, 2);
  assert.equal(vecinos(null, null, null).length, 0);
});
