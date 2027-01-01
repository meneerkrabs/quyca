import test from 'node:test';
import assert from 'node:assert/strict';
import { RHYTHMS, round, Game, judge, calibrate, spread, verdictWord } from '../src/baile/model.js';
import { SCORES } from '../src/baile/music.js';
import { valid } from '../src/net/protocol.js';

test('cada ritmo da una ronda ordenada de notas en cuatro carriles', () => {
  for (const [kind, r] of Object.entries(RHYTHMS)) {
    const g = round(kind);
    assert.equal(g.notes.length, 8 * r.steps.length, kind);
    assert.equal(g.bpm, r.bpm);
    assert.ok(g.notes.every((n, i) => n.lane >= 0 && n.lane < 4 && (!i || n.t >= g.notes[i - 1].t) && n.t >= 0 && n.t < g.duration), kind);
    assert.equal(g.duration, 32 * (60 / r.bpm));
  }
  assert.throws(() => round('tango'));
});

test('ventanas de juicio, puntaje, combo y fallos', () => {
  assert.equal(judge(0.03), 'perfect');
  assert.equal(judge(-0.08), 'good');
  assert.equal(judge(0.15), 'ok');
  assert.equal(judge(0.2), null);
  const g = new Game([{ t: 1, lane: 0 }, { t: 1, lane: 1 }, { t: 2, lane: 0 }, { t: 3, lane: 2 }]);
  assert.equal(g.hit(0, 0.5), null, 'demasiado pronto no cuenta');
  assert.deepEqual(g.hit(0, 1), { verdict: 'perfect', dt: 0 });
  assert.equal(g.hit(0, 1), null, 'la misma nota no cuenta dos veces');
  assert.equal(g.hit(0, 1.2), null, 'sin nota en esa carril');
  assert.equal(g.hit(1, 1.09).verdict, 'good');
  g.update(2.3);
  assert.equal(g.count.miss, 1);
  assert.equal(g.combo, 0);
  assert.equal(g.hit(2, 2.9).verdict, 'ok');
  assert.equal(g.maxCombo, 2);
  // 105 + 66 + 31.5 de 450 posibles con multiplicador: 45 %.
  assert.equal(g.percent, 45);
  g.update(5);
  assert.ok(g.done);
  assert.equal(g.count.miss + g.count.perfect + g.count.good + g.count.ok, 4);
  assert.equal(Object.keys(verdictWord).length, 4);
});

test('el retraso del dispositivo se resta y la calibración usa la mediana', () => {
  const g = new Game([{ t: 1, lane: 0 }], 0.08);
  assert.equal(g.upcoming(0.2).length, 1);
  assert.equal(g.next(0.2).lane, 0);
  assert.equal(g.hit(0, 1.12).verdict, 'perfect');
  assert.equal(g.next(0.2), null);
  const beats = [0, 0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2];
  assert.equal(Math.round(calibrate(beats.map((b) => b + 0.05), beats) * 1000), 50);
  assert.equal(Math.round(calibrate([0.1, 5, 1.3, 1.9, 2.5, 3.1, 3.7, 4.3], beats) * 1000), 100);
  assert.equal(calibrate([], beats), 0);
});

test('partitura propia: patrones dentro de ocho tiempos y mensajes de baile válidos', () => {
  for (const [kind, s] of Object.entries(SCORES)) {
    assert.ok(RHYTHMS[kind], kind);
    const beats = [...s.kick, ...(s.conga?.lo ?? []), ...(s.conga?.hi ?? []), ...(s.rim ?? []), ...(s.clap ?? []), ...(s.clave ?? []), ...s.bass.map((b) => b[0]), ...s.chords.map((c) => c[0]), ...(s.stabs ?? [])];
    assert.ok(beats.every((b) => b >= 0 && b < 8), kind);
    assert.ok(s.chords.length >= 4 && s.bass.length >= 4, kind);
  }
  assert.ok(valid(['p', [1, 0, 2, 0], 0, 'voet', 'baile', 'Ana', 3]));
  assert.ok(!valid(['p', [1, 0, 2, 0], 0, 'auto', 'baile', 'Ana', 3]));
  assert.ok(valid(['m', 'dance:ask', { kind: 'salsa', to: null, group: false, spot: [2149, -5074] }]));
  assert.ok(valid(['m', 'dance:yes', { kind: 'salsa', to: 'abc', group: true }]));
  assert.ok(!valid(['m', 'dance:ask', { kind: 'salsa\n' }]));
});

test('spread: pulsaciones que siguen el pulso dan una dispersión casi nula y las al azar una alta', () => {
  const beats = [0, 0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2];
  assert.ok(spread(beats.map((b) => b + 0.05), beats) < 0.001);
  assert.ok(spread(beats.map((b, i) => b + (i % 2 ? 0.4 : -0.4)), beats) > 0.3);
  assert.equal(spread([], beats), Infinity);
});
