import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVISO, EJEMPLOS, alcance, colorEn, crearCaracter, crearFaro, encendido, fase, faseCaracter, luz, visibilidad,
} from '../src/faros/index.js';

const CLARO = Object.freeze({ noche: 1, niebla: 0, lluvia: 0 });
const NIEBLA = Object.freeze({ noche: 1, niebla: 1, lluvia: 0 });
const AGUACERO = Object.freeze({ noche: 1, niebla: 0, lluvia: 1 });
const DIA = Object.freeze({ noche: 0, niebla: 0, lluvia: 0 });
const base = { id: 'prueba', nombre: 'Faro de prueba', x: 0, z: 0, alcance: 1000, color: 'blanco', caracter: { tipo: 'fija' } };
const norte = (f, metros = 500) => ({ x: f.x, z: f.z - metros });
const ejemplo = id => EJEMPLOS.find(f => f.id === id);

// Primer instante con destello completo hacia el norte del faro.
function pleno(f, rumbo = 0) {
  if (f.caracter.tipo === 'giratorio') return rumbo / 360 * f.caracter.periodo;
  for (let t = 0; t < f.caracter.periodo; t += 0.01) if (fase(f, t).intensidad === 1) return t;
  throw new Error(`${f.id} sin destello`);
}

test('Se rechazan faros mal definidos', () => {
  assert.ok(crearFaro(base));
  for (const cambio of [
    { id: '' }, { id: 7 }, { nombre: '' }, { x: NaN }, { x: '0' }, { z: Infinity },
    { alcance: NaN }, { alcance: '1000' }, { caracter: null }, { sectores: [null] },
  ]) assert.throws(() => crearFaro({ ...base, ...cambio }), TypeError, JSON.stringify(cambio));
  for (const cambio of [
    { alcance: 0 }, { alcance: -5 }, { color: 'azul' }, { color: null }, { resplandor: 1 }, { resplandor: -0.1 },
    { caracter: { tipo: 'rayo' } }, { caracter: { tipo: 'isofaso', periodo: 0 } }, { caracter: { tipo: 'isofaso', periodo: -4 } },
    { caracter: { tipo: 'destellos', grupo: 0, duracion: 1, periodo: 4 } },
    { caracter: { tipo: 'destellos', grupo: 1.5, duracion: 1, periodo: 4 } },
    { caracter: { tipo: 'destellos', grupo: 1, duracion: 0, periodo: 4 } },
    { caracter: { tipo: 'destellos', grupo: 1, duracion: 4, periodo: 4 } },
    { caracter: { tipo: 'destellos', grupo: 2, duracion: 1, pausa: 1, periodo: 3 } },
    { caracter: { tipo: 'destellos', grupo: 2, duracion: 1, periodo: 4 } },
    { caracter: { tipo: 'giratorio', periodo: 8, haces: 0, ancho: 4 } },
    { caracter: { tipo: 'giratorio', periodo: 8, haces: 2, ancho: 0 } },
    { caracter: { tipo: 'giratorio', periodo: 8, haces: 2, ancho: 181 } },
    { sectores: [] },
    { sectores: [{ desde: 0, hasta: 180, color: 'azul' }] },
    { sectores: [{ desde: 0, hasta: 90, color: 'rojo' }, { desde: 120, hasta: 360, color: 'blanco' }] },
    { sectores: [{ desde: 0, hasta: 200, color: 'rojo' }, { desde: 100, hasta: 360, color: 'blanco' }] },
    { sectores: [{ desde: 0, hasta: 370, color: 'rojo' }] },
    { sectores: [{ desde: 360, hasta: 360, color: 'rojo' }] },
    { sectores: [{ desde: 0, hasta: 360, color: 'rojo' }, { desde: 0, hasta: 360, color: 'verde' }] },
  ]) assert.throws(() => crearFaro({ ...base, ...cambio }), RangeError, JSON.stringify(cambio));
  assert.throws(() => crearFaro(null), TypeError);
  assert.throws(() => crearFaro({}), TypeError);
});

test('Un sector que falta en la lista se rechaza como ausente', () => {
  const entero = { desde: 0, hasta: 360, color: 'rojo' };
  const ausente = { name: 'TypeError', message: 'Sector ausente' };
  const tercios = (...indices) => {
    const lista = Array(3);
    for (const i of indices) lista[i] = { desde: i * 120, hasta: (i + 1) * 120, color: 'rojo' };
    return lista;
  };
  for (const sectores of [
    Array(1), Array(3), [, entero], [entero, ,], tercios(1, 2), tercios(0, 2), tercios(0, 1), [undefined], [entero, null],
  ]) assert.throws(() => crearFaro({ ...base, sectores }), ausente, `largo ${sectores.length}, presentes ${Object.keys(sectores)}`);
  assert.equal(crearFaro({ ...base, sectores: tercios(0, 1, 2) }).sectores.length, 3);
});

test('Cada carácter guarda su ritmo con inicio incluido y fin excluido', () => {
  const ver = (def, encendidos, apagados) => {
    const c = crearCaracter(def);
    for (const t of encendidos) assert.equal(faseCaracter(c, t).intensidad, 1, `${def.tipo} encendido en ${t}`);
    for (const t of apagados) assert.equal(faseCaracter(c, t).intensidad, 0, `${def.tipo} apagado en ${t}`);
    return c;
  };
  const fija = ver({ tipo: 'fija' }, [0, 0.5, 123.456, -7], []);
  assert.equal(faseCaracter(fija, 0).azimut, null);
  assert.ok(Object.isFrozen(fija) && Object.isFrozen(fija.pulsos) && Object.isFrozen(fija.pulsos[0]));
  ver({ tipo: 'isofaso', periodo: 4 }, [0, 1.999, 4, -4], [2, 3.9, -2]);
  assert.deepEqual(crearCaracter({ tipo: 'destellos', grupo: 2, duracion: 0.5, pausa: 1.5, periodo: 6 }).pulsos, [[0, 0.5], [2, 2.5]]);
  ver({ tipo: 'destellos', grupo: 2, duracion: 0.5, pausa: 1.5, periodo: 6 }, [0, 0.499, 2, 2.49, 6, -6], [0.5, 1.9, 2.5, 5.99, -0.5]);
  ver({ tipo: 'destellos', grupo: 1, duracion: 0.3, periodo: 1 }, [0, 0.29, 1, -1], [0.3, 0.99]);
  assert.deepEqual(crearCaracter({ tipo: 'ocultaciones', grupo: 2, duracion: 1, pausa: 1, periodo: 8 }).pulsos, [[1, 2], [3, 8]]);
  ver({ tipo: 'ocultaciones', grupo: 2, duracion: 1, pausa: 1, periodo: 8 }, [1, 1.5, 3, 7.99, -5], [0, 0.99, 2, 2.99, -8]);
});

test('El haz giratorio barre el horizonte y destella al pasar por el rumbo', () => {
  const gira = crearCaracter({ tipo: 'giratorio', periodo: 10, haces: 1, ancho: 4 });
  assert.equal(faseCaracter(gira, 0, 0).intensidad, 1);
  assert.ok(Math.abs(faseCaracter(gira, 2.5, 90).azimut - 90) < 1e-9);
  assert.equal(faseCaracter(gira, 2.5, 90).intensidad, 1);
  assert.equal(faseCaracter(gira, 2.5, 270).intensidad, 0);
  assert.equal(faseCaracter(gira, -2.5, 270).intensidad, 1);
  // A media anchura ya no hay luz; a un cuarto, media luz.
  assert.ok(faseCaracter(gira, 10 * 2 / 360, 0).intensidad < 1e-12);
  assert.ok(Math.abs(faseCaracter(gira, 10 / 360, 0).intensidad - 0.5) < 1e-9);
  const antes = faseCaracter(gira, 10 * (2 - 1e-7) / 360, 0).intensidad;
  const despues = faseCaracter(gira, 10 * (2 + 1e-7) / 360, 0).intensidad;
  assert.ok(Math.abs(antes - despues) < 1e-9);
  // El destello dura la anchura entre 360 partes del período: 0,111 s.
  let muestras = 0;
  for (let t = 0; t < 10; t += 0.001) if (faseCaracter(gira, t, 0).intensidad > 0) muestras++;
  assert.ok(muestras >= 108 && muestras <= 114, `muestras ${muestras}`);
  // Dos haces: dos destellos por vuelta en el mismo rumbo.
  const dos = crearCaracter({ tipo: 'giratorio', periodo: 10, haces: 2, ancho: 4 });
  assert.equal(faseCaracter(dos, 0, 0).intensidad, 1);
  assert.equal(faseCaracter(dos, 5, 0).intensidad, 1);
  assert.equal(faseCaracter(dos, 2.5, 0).intensidad, 0);
  muestras = 0;
  for (let t = 0; t < 10; t += 0.001) if (faseCaracter(dos, t, 0).intensidad > 0) muestras++;
  assert.ok(muestras >= 216 && muestras <= 230, `muestras ${muestras}`);
});

test('La fase no cambia con los saltos de tiempo ni con el signo', () => {
  for (const f of EJEMPLOS) {
    const referencia = fase(f, 4.25, 37);
    for (const ciclos of [1, -1, 999983, -1000000]) {
      assert.deepEqual(fase(f, ciclos * f.caracter.periodo + 4.25, 37), referencia, f.id);
      assert.deepEqual(luz(f, norte(f), ciclos * f.caracter.periodo + 4.25, CLARO), luz(f, norte(f), 4.25, CLARO), f.id);
    }
  }
});

test('Los sectores cambian el color según el rumbo y dejan a oscuras hacia tierra', () => {
  const f = crearFaro({ ...base, alcance: 10000, sectores: [
    { desde: 350, hasta: 10, color: 'rojo' }, { desde: 10, hasta: 180, color: 'blanco' },
    { desde: 180, hasta: 270, color: null }, { desde: 270, hasta: 350, color: 'verde' },
  ] });
  assert.equal(colorEn(f, 0), 'rojo');
  assert.equal(colorEn(f, 9.99), 'rojo');
  assert.equal(colorEn(f, 10), 'blanco');
  assert.equal(colorEn(f, 179.9), 'blanco');
  assert.equal(colorEn(f, 200), null);
  assert.equal(colorEn(f, 300), 'verde');
  assert.equal(colorEn(f, 349.9), 'verde');
  assert.equal(colorEn(f, -10), 'rojo');
  assert.equal(luz(f, { x: 0, z: -500 }, 0, CLARO).color, 'rojo');
  const este = luz(f, { x: 500, z: 0 }, 0, CLARO);
  assert.equal(este.color, 'blanco');
  assert.equal(este.distancia, 500);
  assert.equal(este.rumbo, 270);
  assert.equal(este.visible, true);
  const oeste = luz(f, { x: -500, z: 0 }, 0, CLARO);
  assert.equal(oeste.color, 'verde');
  const sur = luz(f, { x: 0, z: 500 }, 0, CLARO);
  assert.equal(sur.color, null);
  assert.equal(sur.encendido, true);
  assert.equal(sur.intensidad, 0);
  assert.equal(sur.luminosidad, 0);
  assert.equal(sur.visible, false);
  // Sin sectores, el color vale para toda la vuelta.
  assert.equal(colorEn(crearFaro({ ...base, color: 'verde' }), 123), 'verde');
  // En el ejemplo, el sector rojo de Punta Norte mira al Bajo Sirí.
  const puntaNorte = ejemplo('punta-norte'), bajo = ejemplo('bajo-siri');
  assert.equal(luz(puntaNorte, bajo, 0, CLARO).color, 'rojo');
  assert.equal(luz(puntaNorte, norte(puntaNorte, 2000), 0, CLARO).color, 'blanco');
});

test('El rumbo va del observador al faro, 0 al norte y 90 al este', () => {
  const f = crearFaro(base);
  assert.equal(luz(f, { x: 0, z: -300 }, 0, CLARO).rumbo, 180);
  assert.equal(luz(f, { x: 0, z: 300 }, 0, CLARO).rumbo, 0);
  assert.equal(luz(f, { x: 300, z: 0 }, 0, CLARO).rumbo, 270);
  assert.equal(luz(f, { x: -300, z: 0 }, 0, CLARO).rumbo, 90);
  const sureste = luz(f, { x: 300, z: -300 }, 0, CLARO);
  assert.ok(Math.abs(sureste.rumbo - 225) < 1e-9);
  assert.equal(luz(f, { x: 300, z: 400 }, 0, CLARO).distancia, 500);
  assert.equal(luz(f, f, 0, CLARO).distancia, 0);
});

test('De noche se enciende, de día se apaga, salvo con niebla', () => {
  const f = crearFaro(base);
  assert.equal(encendido(CLARO), true);
  assert.equal(encendido({ noche: 0.5, niebla: 0, lluvia: 0 }), true);
  assert.equal(encendido({ noche: 0.49, niebla: 0.49, lluvia: 1 }), false);
  assert.equal(encendido({ noche: 0, niebla: 0.5, lluvia: 0 }), true);
  const apagado = luz(f, norte(f), 0, DIA);
  assert.equal(apagado.encendido, false);
  assert.equal(apagado.intensidad, 0);
  assert.equal(apagado.luminosidad, 0);
  assert.equal(apagado.visible, false);
  assert.equal(apagado.haz, 0);
  assert.equal(apagado.color, 'blanco');
  // Con niebla densa un faro de 1 km ya no se ve a 500 m, pero sí a 200 m.
  assert.equal(luz(f, norte(f), 0, { noche: 0, niebla: 0, lluvia: 1 }).visible, false);
  assert.equal(luz(f, norte(f), 0, { noche: 0, niebla: 1, lluvia: 0 }).visible, false);
  assert.equal(luz(f, norte(f, 200), 0, { noche: 0, niebla: 1, lluvia: 0 }).visible, true);
});

test('La niebla y la lluvia acortan el alcance', () => {
  assert.equal(visibilidad(CLARO), 40000);
  assert.ok(Math.abs(visibilidad(NIEBLA) - 300) < 3);
  assert.ok(visibilidad(AGUACERO) > 6000 && visibilidad(AGUACERO) < 7000);
  assert.ok(visibilidad({ noche: 1, niebla: 1, lluvia: 1 }) < visibilidad(NIEBLA));
  let anterior = Infinity;
  for (let n = 0; n <= 1.0001; n += 0.1) {
    const v = visibilidad({ noche: 1, niebla: n, lluvia: 0.5 });
    assert.ok(v <= anterior);
    anterior = v;
  }
  for (const f of EJEMPLOS) {
    assert.ok(Math.abs(alcance(f, CLARO) - f.alcance) < 1e-6, f.id);
    assert.ok(alcance(f, AGUACERO) < f.alcance, f.id);
    assert.ok(alcance(f, NIEBLA) < alcance(f, AGUACERO), f.id);
    assert.equal(alcance(f, DIA), 0);
    let previo = f.alcance;
    for (let n = 0.1; n <= 1.0001; n += 0.1) {
      const a = alcance(f, { noche: 1, niebla: n, lluvia: 0 });
      assert.ok(a < previo, `${f.id} niebla ${n}`);
      previo = a;
    }
    // En el borde del alcance la luz queda justo en el umbral: antes se ve, después no.
    const t = pleno(f);
    for (const clima of [CLARO, NIEBLA, AGUACERO]) {
      const a = alcance(f, clima);
      const cerca = luz(f, norte(f, a - 0.01), t, clima), lejos = luz(f, norte(f, a + 0.01), t, clima);
      assert.ok(cerca.visible && cerca.luminosidad >= 1, `${f.id} antes de ${a}`);
      assert.equal(lejos.visible, false, `${f.id} después de ${a}`);
      assert.ok(Math.abs(lejos.luminosidad - 1) < 0.001, `${f.id} umbral ${lejos.luminosidad}`);
    }
  }
});

test('El haz se nota en niebla y lluvia, no con aire claro', () => {
  const f = ejemplo('muelle-viejo');
  const barco = norte(f, 2000);
  const t = pleno(f);
  assert.equal(luz(f, barco, t, CLARO).haz, 0);
  const conNiebla = luz(f, barco, t, { noche: 1, niebla: 0.6, lluvia: 0 });
  assert.ok(Math.abs(conNiebla.haz - 0.6) < 0.02, conNiebla.haz);
  const conLluvia = luz(f, barco, t, AGUACERO);
  assert.ok(conLluvia.haz > 0.3 && conLluvia.haz < 0.36, conLluvia.haz);
  // Niebla y lluvia juntas: el haz se nota, algo menos porque el aire corta antes.
  const ambos = luz(f, barco, t, { noche: 1, niebla: 1, lluvia: 1 });
  assert.ok(ambos.haz > 0.4 && ambos.haz < 0.5, ambos.haz);
  assert.equal(luz(f, barco, t, DIA).haz, 0);
  // De día con niebla la luz se enciende y el haz se nota igual.
  const diaNiebla = luz(f, barco, t, { noche: 0, niebla: 1, lluvia: 0 });
  assert.equal(diaNiebla.encendido, true);
  assert.equal(diaNiebla.haz, luz(f, barco, t, NIEBLA).haz);
  // Entre destellos solo queda el resplandor dentro del haz.
  const oscuro = luz(f, barco, t + 2, NIEBLA);
  assert.ok(oscuro.haz > 0 && oscuro.haz < 0.1, oscuro.haz);
  // Con niebla densa, el haz se nota a 2 km aunque la luz puntual ya no llegue al umbral.
  const denso = luz(f, barco, t, NIEBLA);
  assert.equal(denso.visible, false);
  assert.ok(denso.haz > 0.05, denso.haz);
  // Muy lejos, el haz se apaga junto con la luz.
  assert.ok(luz(f, norte(f, 60000), t, NIEBLA).haz < 1e-6);
  // Mismo instante, misma respuesta: el haz solo depende del clima y la posición.
  assert.equal(luz(f, barco, t, NIEBLA).haz, denso.haz);
});

test('Entre destellos queda un resplandor que alcanza menos que el destello', () => {
  const f = crearFaro({ ...base, alcance: 10000, caracter: { tipo: 'destellos', grupo: 1, duracion: 0.5, periodo: 5 } });
  assert.equal(f.resplandor, 0.05);
  assert.equal(fase(f, 1).intensidad, 0.05);
  assert.equal(fase(f, 0.25).intensidad, 1);
  assert.equal(luz(f, norte(f, 1000), 1, CLARO).visible, true);
  assert.equal(luz(f, norte(f, 3000), 1, CLARO).visible, false);
  assert.equal(luz(f, norte(f, 3000), 0.25, CLARO).visible, true);
  assert.equal(luz(f, norte(f, 12000), 0.25, CLARO).visible, false);
  assert.equal(luz(f, norte(f, 2200), 1, CLARO).visible, true);
  assert.equal(luz(f, norte(f, 2600), 1, CLARO).visible, false);
  // Se puede apagar el resplandor y entonces solo se ve el destello.
  const seco = crearFaro({ ...base, alcance: 10000, resplandor: 0, caracter: { tipo: 'destellos', grupo: 1, duracion: 0.5, periodo: 5 } });
  assert.equal(luz(seco, norte(seco, 100), 1, CLARO).visible, false);
  assert.equal(fase(seco, 1).intensidad, 0);
});

test('De noche se entra al puerto ficticio guiándose solo por las luces', () => {
  for (let z = -20000; z <= -1700; z += 250) {
    const barco = { x: 0, z };
    const vistos = new Set();
    for (let t = 0; t < 10; t += 0.05) for (const f of EJEMPLOS) if (luz(f, barco, t, CLARO).visible) vistos.add(f.id);
    assert.ok(vistos.size >= 1, `ninguna luz visible en z=${z}`);
  }
  // A la entrada, rumbo sur, la boya roja queda a estribor y la verde a babor.
  const roja = ejemplo('boya-roja'), verde = ejemplo('boya-verde');
  assert.equal(roja.color, 'rojo');
  assert.equal(verde.color, 'verde');
  const rumboRoja = luz(roja, { x: 0, z: -2400 }, 0, CLARO).rumbo;
  const rumboVerde = luz(verde, { x: 0, z: -2400 }, 0, CLARO).rumbo;
  assert.ok(rumboRoja > 180 && rumboRoja < 190, rumboRoja);
  assert.ok(rumboVerde > 170 && rumboVerde < 180, rumboVerde);
  assert.ok(luz(roja, { x: 0, z: -2400 }, 0, CLARO).visible);
});

test('Los ejemplos ficticios son válidos, distintos y llevan aviso', () => {
  assert.equal(EJEMPLOS.length, 8);
  assert.equal(new Set(EJEMPLOS.map(f => f.id)).size, EJEMPLOS.length);
  assert.deepEqual(new Set(EJEMPLOS.map(f => f.caracter.tipo)), new Set(['fija', 'destellos', 'ocultaciones', 'isofaso', 'giratorio']));
  assert.deepEqual(new Set(EJEMPLOS.map(f => f.color)), new Set(['blanco', 'rojo', 'verde', 'ambar']));
  for (const f of EJEMPLOS) {
    assert.ok(Object.isFrozen(f) && Object.isFrozen(f.sectores) && Object.isFrozen(f.caracter));
    assert.ok(f.alcance > 0 && f.alcance <= 30000, f.id);
    assert.ok(f.caracter.periodo > 0 && f.caracter.periodo <= 12, f.id);
    assert.ok(f.nombre.length > 3);
  }
  assert.match(AVISO, /navegar/);
  assert.match(AVISO, /fictici/);
  for (const texto of [AVISO, ...EJEMPLOS.map(f => f.nombre)]) {
    assert.ok(!texto.includes('\u2014') && !texto.includes('\u2013'), texto);
  }
});

test('Se rechazan clima, tiempo y observador inválidos', () => {
  const f = crearFaro(base);
  for (const valor of [NaN, Infinity, -Infinity, '0', null, undefined]) {
    assert.throws(() => luz(f, { x: 0, z: 0 }, valor, CLARO), TypeError);
    assert.throws(() => luz(f, { x: valor, z: 0 }, 0, CLARO), TypeError);
    assert.throws(() => luz(f, { x: 0, z: valor }, 0, CLARO), TypeError);
    assert.throws(() => fase(f, valor), TypeError);
  }
  // Sin rumbo vale 0; con un rumbo que no es un número finito, se rechaza.
  assert.equal(fase(f, 0, undefined).intensidad, 1);
  for (const valor of [NaN, Infinity, -Infinity, '0', null]) assert.throws(() => fase(f, 0, valor), TypeError);
  for (const c of [null, undefined, {}, { noche: 1, niebla: 0 }, { noche: NaN, niebla: 0, lluvia: 0 }, { noche: '1', niebla: 0, lluvia: 0 }]) {
    assert.throws(() => luz(f, { x: 0, z: 0 }, 0, c), TypeError);
    assert.throws(() => visibilidad(c), TypeError);
    assert.throws(() => encendido(c), TypeError);
  }
  for (const c of [{ noche: 1.5, niebla: 0, lluvia: 0 }, { noche: 1, niebla: -0.1, lluvia: 0 }, { noche: 1, niebla: 0, lluvia: 2 }]) {
    assert.throws(() => luz(f, { x: 0, z: 0 }, 0, c), RangeError);
    assert.throws(() => alcance(f, c), RangeError);
    assert.throws(() => visibilidad(c), RangeError);
  }
  assert.throws(() => luz(null, { x: 0, z: 0 }, 0, CLARO), TypeError);
  assert.throws(() => luz(f, null, 0, CLARO), TypeError);
  assert.throws(() => luz(f, {}, 0, CLARO), TypeError);
});

test('La luz no depende del terreno ni del orden de las llamadas', () => {
  const f = ejemplo('punta-norte');
  const lejos = norte(f, 20000);
  // A 20 km el faro se ve sin terreno cargado alrededor: solo cuenta la geometría.
  const vistos = [];
  for (let t = 0; t < 10; t += 0.1) vistos.push(luz(f, lejos, t, CLARO));
  assert.ok(vistos.some(v => v.visible));
  assert.ok(vistos.every(v => Math.abs(v.distancia - 20000) < 1e-6));
  const solo = luz(f, lejos, 1.5, NIEBLA);
  luz(f, { x: 0, z: 0 }, 99, AGUACERO);
  luz(EJEMPLOS[0], lejos, -3, CLARO);
  alcance(f, AGUACERO);
  assert.deepEqual(luz(f, lejos, 1.5, NIEBLA), solo);
  for (const t of [1e9, -1e9, 1e12]) {
    const v = luz(f, lejos, t, CLARO);
    assert.ok(Number.isFinite(v.luminosidad) && Number.isFinite(v.haz));
  }
});

// Los dos números representables más próximos a uno dado, el menor primero.
function vecinos(valor) {
  const numero = new Float64Array([valor]);
  const bits = new BigInt64Array(numero.buffer);
  const original = bits[0];
  bits[0] = original + 1n;
  const mayorModulo = numero[0];
  bits[0] = original - 1n;
  const menorModulo = numero[0];
  return valor > 0 ? [menorModulo, mayorModulo] : [mayorModulo, menorModulo];
}

test('El destello decimal termina justo en su borde en cualquier período', () => {
  const f = ejemplo('muelle-viejo');
  for (const ciclo of [0, 1, 2, 7, 25, 999983, -1, -2, -7, -25, -1000000]) {
    // El borde es el decimal exacto, como lo escribiría quien llama.
    const fin = (ciclo * 40 + 6) / 10;
    const [antes, despues] = vecinos(fin);
    assert.equal(fase(f, antes).intensidad, 1, `antes de ${fin}`);
    assert.equal(fase(f, fin).intensidad, f.resplandor, `en ${fin}`);
    assert.equal(fase(f, despues).intensidad, f.resplandor, `después de ${fin}`);
    assert.equal(fase(f, fin).fase, 0.6, `fase en ${fin}`);
    assert.equal(luz(f, norte(f), fin, CLARO).intensidad, f.resplandor, `luz en ${fin}`);
    if (ciclo === 0) continue;
    const inicio = ciclo * 4;
    const [previo, siguiente] = vecinos(inicio);
    assert.equal(fase(f, previo).intensidad, f.resplandor, `antes de ${inicio}`);
    assert.equal(fase(f, inicio).intensidad, 1, `en ${inicio}`);
    assert.equal(fase(f, siguiente).intensidad, 1, `después de ${inicio}`);
  }
});

test('Los ritmos decimales coinciden con la cuenta en décimas enteras', () => {
  const grupo = { grupo: 3, duracion: 0.1, pausa: 0.2, periodo: 1.1 };
  const casos = [
    [{ tipo: 'destellos', ...grupo }, 11, d => d === 0 || d === 3 || d === 6],
    [{ tipo: 'ocultaciones', ...grupo }, 11, d => d !== 0 && d !== 3 && d !== 6],
    [{ tipo: 'isofaso', periodo: 0.6 }, 6, d => d < 3],
    [{ tipo: 'destellos', grupo: 1, duracion: 0.3, periodo: 0.7 }, 7, d => d < 3],
  ];
  for (const [def, periodo, prendido] of casos) {
    const c = crearCaracter(def);
    for (let n = -3000; n <= 3000; n++) {
      const d = ((n % periodo) + periodo) % periodo;
      const estado = faseCaracter(c, n / 10);
      assert.equal(estado.fase, d / 10, `${def.tipo} fase en ${n / 10}`);
      assert.equal(estado.intensidad, prendido(d) ? 1 : 0, `${def.tipo} en ${n / 10}`);
    }
  }
});

test('Junto a un borde negativo el redondeo no cruza el borde', () => {
  // Cerca de cero hay números más finos que junto a 3,9: la fase exacta no es representable.
  const c = crearCaracter({ tipo: 'destellos', grupo: 1, duracion: 3.9, periodo: 4 });
  const [antes, despues] = vecinos(-0.1);
  assert.equal(faseCaracter(c, antes).intensidad, 1);
  assert.equal(faseCaracter(c, -0.1).intensidad, 0);
  assert.equal(faseCaracter(c, despues).intensidad, 0);
  const f = crearFaro({ ...base, sectores: [{ desde: 0, hasta: 359.9, color: 'rojo' }, { desde: 359.9, hasta: 360, color: 'verde' }] });
  assert.equal(colorEn(f, antes), 'rojo');
  assert.equal(colorEn(f, -0.1), 'verde');
  assert.equal(colorEn(f, despues), 'verde');
});

test('Los tramos de un grupo se suman en decimal', () => {
  const grupo = crearCaracter({ tipo: 'destellos', grupo: 3, duracion: 0.1, pausa: 0.2, periodo: 1.1 });
  assert.deepEqual(grupo.pulsos, [[0, 0.1], [0.3, 0.4], [0.6, 0.7]]);
  // Tres destellos de 0,1 con pausas de 0,2 llenan justo 0,7 s: no cabe apagado final.
  const def = { tipo: 'destellos', grupo: 3, duracion: 0.1, pausa: 0.2 };
  assert.throws(() => crearCaracter({ ...def, periodo: 0.7 }), RangeError);
  assert.ok(crearCaracter({ ...def, periodo: vecinos(0.7)[1] }));
});

test('Un instante negativo mínimo queda al final del período, sin llegar a él', () => {
  const destello = crearCaracter({ tipo: 'destellos', grupo: 1, duracion: 0.6, periodo: 4 });
  const eclipse = crearCaracter({ tipo: 'ocultaciones', grupo: 1, duracion: 0.6, periodo: 4 });
  const gira = crearCaracter({ tipo: 'giratorio', periodo: 4, haces: 1, ancho: 4 });
  for (const t of [-1e-20, -Number.MIN_VALUE]) {
    assert.equal(faseCaracter(destello, t).intensidad, 0);
    assert.equal(faseCaracter(eclipse, t).intensidad, 1);
    const estado = faseCaracter(gira, t);
    assert.ok(estado.fase > 3.99 && estado.fase < 4, `fase ${estado.fase}`);
    assert.ok(estado.azimut > 359 && estado.azimut < 360, `azimut ${estado.azimut}`);
  }
  for (const t of [-0, -4, 4]) assert.ok(Object.is(faseCaracter(destello, t).fase, 0), `fase en ${t}`);
});

test('Los sectores con bordes decimales empiezan justo en su rumbo', () => {
  const f = crearFaro({ ...base, sectores: [
    { desde: 359.5, hasta: 10.2, color: 'rojo' }, { desde: 10.2, hasta: 123.4, color: 'blanco' },
    { desde: 123.4, hasta: 359.5, color: 'verde' },
  ] });
  for (const [decimas, previo, propio] of [[102, 'rojo', 'blanco'], [1234, 'blanco', 'verde'], [3595, 'verde', 'rojo']]) {
    for (const vuelta of [0, 1, 2, 1000, -1, -2, -1000]) {
      const borde = (vuelta * 3600 + decimas) / 10;
      const [antes, despues] = vecinos(borde);
      assert.equal(colorEn(f, antes), previo, `antes de ${borde}`);
      assert.equal(colorEn(f, borde), propio, `en ${borde}`);
      assert.equal(colorEn(f, despues), propio, `después de ${borde}`);
    }
  }
  for (const r of [0, 360, -360, -1e-20]) assert.equal(colorEn(f, r), 'rojo', `en ${r}`);
});

// Límite conocido: las coordenadas y atan2 redondean, así que una posición no
// representa 10.2 grados exactos. Justo en el borde vale cualquiera de los dos
// colores; a una milmillonésima de grado ya debe ser el correcto.
test('Desde una posición, el borde del sector solo es incierto por el redondeo trigonométrico', () => {
  const sectores = [
    { desde: 359.5, hasta: 10.2, color: 'rojo' }, { desde: 10.2, hasta: 123.4, color: 'blanco' },
    { desde: 123.4, hasta: 359.5, color: 'verde' },
  ];
  for (const [x, z] of [[0, 0], [1234.5, -987.6]]) {
    const f = crearFaro({ ...base, x, z, sectores });
    for (const [borde, previo, propio] of [[10.2, 'rojo', 'blanco'], [123.4, 'blanco', 'verde'], [359.5, 'verde', 'rojo']]) {
      for (const metros of [100, 500, 5000]) {
        const desde = grados => {
          const a = grados * Math.PI / 180;
          return luz(f, { x: x + metros * Math.sin(a), z: z - metros * Math.cos(a) }, 0, CLARO);
        };
        const donde = `${borde} a ${metros} m de (${x}, ${z})`;
        const justo = desde(borde);
        const calculado = (justo.rumbo + 180) % 360;
        assert.ok(Math.abs(calculado - borde) < 1e-10, `rumbo ${calculado} en ${donde}`);
        assert.equal(justo.color, calculado < borde ? previo : propio, `en ${donde}`);
        assert.equal(desde(borde - 1e-9).color, previo, `antes de ${donde}`);
        assert.equal(desde(borde + 1e-9).color, propio, `después de ${donde}`);
      }
    }
  }
});

test('Los sectores cierran la vuelta sin redondear sus bordes', () => {
  // Un solo sector puede dar la vuelta desde cualquier rumbo.
  const vuelta = crearFaro({ ...base, sectores: [{ desde: 10.2, hasta: 10.2, color: 'verde' }] });
  for (const r of [0, ...vecinos(10.2), 10.2, 359.9]) assert.equal(colorEn(vuelta, r), 'verde', `en ${r}`);
  // Un hueco o un solape mínimo se rechaza también al cruzar el norte.
  for (const hasta of vecinos(10.2)) {
    assert.throws(() => crearFaro({ ...base, sectores: [
      { desde: 10.2, hasta: 200, color: 'rojo' }, { desde: 200, hasta, color: 'verde' },
    ] }), RangeError, `hasta ${hasta}`);
  }
  assert.throws(() => crearFaro({ ...base, sectores: [
    { desde: 10, hasta: 10, color: 'rojo' }, { desde: 10, hasta: 10, color: 'verde' },
  ] }), RangeError);
});
