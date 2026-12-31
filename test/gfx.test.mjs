import { Scene, PerspectiveCamera } from 'three';
import { people } from '../src/models/people.js';
import { vehicles } from '../src/models/vehicles.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, controller, makeGfx, stats } from '../src/gfx.js';

const pick = (url, saved) => initial(new URLSearchParams(url), true, saved);
test('preferencias locales, URL y perfiles de prueba', () => {
  const saved = { mode: 'auto', level: 'alto' };
  assert.equal(pick('').level, 'medio');
  assert.equal(pick('', saved).level, 'alto');
  assert.equal(pick('test', saved).level, 'medio');
  assert.equal(pick('nivel=basico&kwaliteit=hoog', saved).level, 'basico');
  assert.equal(pick('kwaliteit=hoog').level, 'escritorio');
  assert.equal(pick('nivel=constructor', {mode:'bad'}).level, 'medio');
});
test('un equipo por debajo de 7 fps también baja; un tirón aislado no', () => {
  const slow = makeGfx('medio'), a = controller(slow, true, 2);
  for (let i = 0; i < 200; i++) a.sample(300);
  assert.equal(slow.level, 'basico');
  assert.equal(slow.ratio, slow.minRatio);
  const fine = makeGfx('medio'), b = controller(fine, true, 2);
  for (let i = 0; i < 3000; i++) b.sample(i % 50 ? 16.7 : 400);
  assert.notEqual(fine.level, 'basico');
  assert.ok(fine.ratio >= 1.25);
});
test('30 fps sin tiempo de GPU: distingue ahorro de energía de una GPU lenta', () => {
  const run = (cost, seconds) => {
    const gfx = makeGfx('medio'), control = controller(gfx, true, 2);
    let low = false, sum = 0;
    for (let t = 0; t < seconds * 1000;) {
      // Pantalla de 60 Hz: cada cuadro espera al siguiente refresco.
      const dt = cost ? Math.ceil(cost(gfx) / 16.67) * 16.67 : 33.33;
      control.sample(dt);
      t += dt;
      if (t > seconds * 500) sum += dt > 20 ? dt : 0;
      low ||= gfx.ratio < 1;
    }
    return { gfx, low, slow: sum / (seconds * 500) };
  };
  const saver = run(null, 60);
  assert.ok(saver.low);
  assert.equal(saver.gfx.level, 'medio');
  assert.equal(saver.gfx.ratio, 1.25);
  // El costo crece con los píxeles; a resolución completa no llega a 60 fps.
  const weak = run((g) => 4 + 13 * g.ratio ** 2, 240);
  assert.ok(weak.gfx.ratio < 1, JSON.stringify(weak));
  assert.ok(weak.slow < .15, JSON.stringify(weak));
});
function frames(dt, gpu, seconds, level = 'medio') {
  const gfx = makeGfx(level), control = controller(gfx, true, 2);
  for (let i = 0; i < seconds * 1000 / dt; i++) control.sample(dt, gpu);
  return { gfx, control };
}
test('ritmos estables, ahorro, pausas y percentiles', () => {
  for (const hz of [30,60,90,120]) {
    const { gfx, control } = frames(1000 / hz, null, 12);
    // Pausas sueltas entre cuadros normales; una serie larga sí es un equipo lento.
    for (let i=0; i<150; i++) control.sample(...(i % 30 < 3 ? [500, 500] : [1000 / hz]));
    assert.equal(gfx.ratio, 1.25);
    assert.equal(gfx.level, 'medio');
  }
  assert.equal(stats([1,3,2,4,9]).p95, 9);
});
test('primero reduce píxeles, luego detalle y tarda en recuperar', () => {
  const {gfx, control} = frames(42, 37, 3);
  assert.ok(gfx.ratio < 1.25 && gfx.ratio >= .75);
  assert.equal(gfx.level, 'medio');
  for (let i=0; i<500; i++) control.sample(42, 37);
  assert.equal(gfx.level, 'basico');
  assert.equal(gfx.ratio, .6);
  for (let i=0; i<1200; i++) control.sample(16.67, 4);
  assert.equal(gfx.level, 'basico');
  for (let i=0; i<4500; i++) control.sample(16.67, 4);
  assert.equal(gfx.level, 'medio');
});

test('una GPU saturada durante varios intervalos no es ahorro de energía', () => {
  assert.equal(frames(33.33, 7, 10).gfx.level, 'medio');
  assert.equal(frames(33.33, 7, 10).gfx.ratio, 1.25);
  assert.ok(frames(33.33, 29, 3).gfx.ratio < 1.25);
  assert.equal(frames(48, 4, 8).gfx.ratio, 1.25);
  assert.ok(frames(48, undefined, 3).gfx.ratio < 1.25);
  assert.equal(stats([10,20]).median,15);
});

test('selección en vivo conserva AA y la identidad del objeto', () => {
  const gfx = makeGfx('escritorio'), control = controller(gfx, false, 3);
  control.select('basico');
  assert.equal(gfx.antialias,true);
  assert.equal(gfx.ratio,1);
  assert.equal(gfx.crowd,.6);
  assert.equal(gfx.shadows,false);
});

test('prioridad a 60 m del jugador, no de la cámara, incluso con la cola llena', async () => {
  const ctx = { scene: new Scene(), player: {x:0,z:0}, camera: new PerspectiveCamera(), gfx:makeGfx('basico') };
  ctx.camera.position.x = 300;
  const crowd = await people(ctx,1);
  crowd.add({x:300,y:0,z:0,look:1});
  crowd.add({x:60,y:0,z:0,look:1});
  crowd.flush(.016);
  assert.ok(ctx.scene.children.some(m => m.visible && m.instanceMatrix.array[12] === 60));
  crowd.add({x:100,y:0,z:0,look:1});
  crowd.flush(.016);
  assert.ok(!ctx.scene.children.some(m => m.visible));
  const fleet = vehicles(ctx,15);
  for (let i=0;i<40;i++) fleet.add({id:i,x:i,y:0,z:0,kind:'auto'});
  fleet.flush(.016);
  assert.equal(ctx.scene.children.filter(m=>m.visible).reduce((s,m)=>s+m.count,0),40);
});
