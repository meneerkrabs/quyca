import test from 'node:test';
import assert from 'node:assert/strict';
import { inicio, avanzar } from '../src/dinamica/modelo.js';

function simular(estado, mando, segundos, fps = 60) {
  for (let i = 0; i < Math.round(segundos * fps); i++) estado = avanzar(estado, mando, 1 / fps);
  return estado;
}

const gas = { acelerador: 1 };
const real = { modo: 'realista' };
const lanzado = (vehiculo = 'auto', velocidad = 15) => ({ ...inicio(vehiculo), velocidad });

test('en mojado abre la curva; con freno de mano se va la cola', () => {
  const curva = { ...real, volante: .12 };
  const seco = simular(lanzado(), curva, .5);
  const lluvia = simular(lanzado(), { ...curva, lluvia: 1 }, .5);
  const cola = simular(lanzado(), { ...curva, mano: 1 }, .5);
  assert.ok(seco.x < 0 && seco.z < 0 && seco.yaw > lluvia.yaw && lluvia.yaw > 0);
  assert.ok(lluvia.subviraje > seco.subviraje);
  assert.ok(cola.yaw > seco.yaw && cola.deriva < -.1 && cola.velocidad < seco.velocidad);
  const ayuda = simular(lanzado(), { volante: .12, mano: 1 }, .5);
  assert.ok(Math.abs(ayuda.deriva) < Math.abs(cola.deriva));
  assert.ok(Math.abs(simular(cola, {}, 2).deriva) < .001);
});

test('agarre compartido entre freno y giro; el Willys tracciona mejor en barro', () => {
  const mojado = { ...real, lluvia: 1, freno: 1 };
  const recta = simular(lanzado(), mojado, .5);
  const curva = simular(lanzado(), { ...mojado, volante: 1 }, .5);
  assert.ok(curva.velocidad > recta.velocidad && curva.yaw > 0);
  const barro = { ...gas, suelo: 'barro' };
  assert.ok(simular(inicio('willys'), barro, 2).velocidad > simular(inicio(), barro, 2).velocidad);
});

test('quieto no gira ni salta aunque cambie la muestra del borde del puente', () => {
  let e = inicio();
  for (let i = 0; i < 200; i++) {
    e = avanzar(e, { volante: 1, pendiente: i % 2 ? -2 : 2, bache: i % 2 ? 10 : -10 }, .05);
    assert.deepEqual(e, inicio());
  }
});

test('misma trayectoria completa a 20, 30, 60 y 120 cuadros/s', () => {
  function viaje(fps) {
    let e = inicio();
    return [gas, { ...gas, pendiente: .1 }, { ...real, volante: -.6, mano: .8, bache: .05 }, { freno: 1 }]
      .map(m => (e = simular(e, m, 2, fps)));
  }
  const referencia = viaje(120);
  assert.ok(referencia[2].x > 0 && referencia[2].deriva > 0);
  for (const fps of [20, 30, 60]) assert.deepEqual(viaje(fps), referencia);
});

test('la carga y la subida reducen el empuje; la caja sube y baja marchas', () => {
  const origen = Object.freeze(inicio('bus'));
  const libre = simular(origen, gas, 10);
  const lleno = simular(origen, { ...gas, carga: 2500 }, 10);
  const cuesta = simular(origen, { ...gas, pendiente: 0.1 }, 10);
  assert.ok(libre.velocidad > lleno.velocidad && lleno.velocidad > cuesta.velocidad);
  assert.ok(cuesta.velocidad > 0 && libre.marcha > 1);
  const parado = simular(libre, { freno: 1 }, 6);
  assert.equal(parado.velocidad, 0);
  assert.equal(parado.marcha, 1);
});

test('la carrocería cabecea al frenar y la moto se inclina hacia dentro', () => {
  const curva = { volante: 1 };
  const carro = simular(lanzado('golfkar', 8), curva, .5);
  const moto = simular(lanzado('motor', 8), curva, .5);
  assert.ok(carro.balanceo < -.3 && moto.balanceo > .3);
  assert.ok(simular(lanzado(), { freno: 1 }, .25).cabeceo < -.03);
});

test('el resorte distingue hueco y resalto y se amortigua', () => {
  const hueco = simular(lanzado(), { bache: -.1 }, .1);
  const resalto = simular(lanzado(), { bache: .1 }, .1);
  assert.ok(hueco.altura < -.02 && resalto.altura > .02);
  assert.ok(Math.abs(simular(resalto, {}, 2).altura) < .0001);
  assert.ok(Math.abs(simular(lanzado(), { suelo: 'trocha' }, .3).altura) > .0001);
});

test('bajada larga: aviso, pérdida de eficacia y enfriamiento', () => {
  const caliente = simular(lanzado('bus'), { pendiente: -.18, freno: .2 }, 90);
  assert.equal(caliente.avisoFrenos, true);
  const frio = lanzado('bus', caliente.velocidad);
  const parar = { freno: 1 };
  assert.ok(simular(caliente, parar, 1).velocidad > simular(frio, parar, 1).velocidad + 1);
  const reposo = simular(caliente, parar, 180);
  assert.equal(reposo.avisoFrenos, false);
  assert.equal(reposo.velocidad, 0);
});

test('al terminar el derrape no sigue girando detenido', () => {
  let e = lanzado('auto', 6);
  for (let i = 0; i < 240 && e.velocidad > 0; i++) {
    e = avanzar(e, { ...real, volante: 1, mano: 1, freno: 1 }, 1 / 120);
  }
  assert.equal(e.velocidad, 0);
  assert.equal(simular(e, {}, 1).yaw, e.yaw);
});

test('la asistencia recupera la trayectoria, no solo el ángulo de la carrocería', () => {
  const mando = { volante: .12, mano: 1 };
  const libre = simular(lanzado(), { ...mando, ...real }, 1);
  const asistido = simular(lanzado(), mando, 1);
  assert.ok(asistido.x < libre.x - .1);
});

test('mediciones en asfalto seco por vehículo', t => {
  const vehiculos = ['golfkar', 'golfkar-lang', 'scooter', 'motor', 'auto', 'taxi', 'suv', 'pickup', 'willys', 'bus'];
  const radios = new Set();
  t.diagnostic('Vehículo: aceleración media en 2 s (m/s²), frenada desde 8 m/s (m), radio a 3 m/s (m)');
  for (const tipo of vehiculos) {
    const aceleracion = simular(inicio(tipo), gas, 2).velocidad / 2;
    const parada = simular(lanzado(tipo, 8), { freno: 1 }, 3);
    const giro = simular(lanzado(tipo, 3), { volante: 1 }, .5);
    const radio = giro.recorrido / giro.yaw;
    assert.equal(parada.velocidad, 0);
    assert.ok(aceleracion > 1 && parada.recorrido > 3 && radio > 2 && radio < 10);
    radios.add(radio.toFixed(2));
    t.diagnostic(`${tipo}: ${[aceleracion, parada.recorrido, radio].map(x => x.toFixed(2)).join(', ')}`);
  }
  assert.ok(radios.size >= 5);
});
