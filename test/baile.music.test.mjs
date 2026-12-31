import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCORES, events, band } from '../src/baile/music.js';

// Ocho tiempos son treinta y dos cuartos de tiempo: cada entrada del patrón suena una vez por
// vuelta, también las de 1,5, 0,75 y 0,5, y en los cinco ritmos (reggae y vallenato no tienen conga).
test('cada entrada del patrón suena una vez por vuelta de ocho tiempos', () => {
  for (const [kind, s] of Object.entries(SCORES)) {
    const got = {};
    for (let i = 0; i < 32; i++)
      for (const e of events(s, i / 4)) {
        const k = Array.isArray(e) ? e[0] : e;
        got[k] = (got[k] ?? 0) + 1;
      }
    assert.equal(got.kick, s.kick.length, kind + ': kick');
    assert.equal(got.rim ?? 0, s.rim?.length ?? 0, kind + ': rim');
    assert.equal(got.clap ?? 0, s.clap?.length ?? 0, kind + ': clap');
    assert.equal(got.conga ?? 0, s.conga?.lo.length ?? 0, kind + ': conga grave');
    assert.equal(got.congaHi ?? 0, s.conga?.hi.length ?? 0, kind + ': conga aguda');
    assert.equal(got.clave ?? 0, s.clave?.length ?? 0, kind + ': clave');
    assert.equal(got.shaker ?? 0, s.shaker ? 8 / s.shaker : 0, kind + ': shaker');
    assert.equal(got.bass, s.bass.length, kind + ': bajo');
    assert.equal(got.chord, s.chords.length, kind + ': acorde');
  }
});

test('las entradas a medio tiempo suenan en su sitio', () => {
  assert.deepEqual(events(SCORES.cumbia, 1.5), ['congaHi', 'clave', 'shaker', ['bass', 7]]);
  assert.deepEqual(events(SCORES.cumbia, 1), ['conga', 'shaker']);
  assert.deepEqual(events(SCORES.reggae, 1), ['kick', 'rim', 'shaker']);
  assert.deepEqual(events(SCORES.reggae, 0.5), [['chord', 0, [0, 4, 7], true]]);
  assert.deepEqual(events(SCORES.champeta, 0.75), ['congaHi', ['bass', 0]]);
  assert.deepEqual(events(SCORES.vallenato, 8), ['kick', 'shaker', ['bass', 0], ['chord', 0, [0, 4, 7], true]]);
});

// Con un audio falso que solo conoce los métodos reales de WebAudio la banda arranca en los cinco
// ritmos: antes reggae y vallenato caían al leer una conga que no tienen, y el primer golpe de
// cualquier ritmo llamaba métodos que no existen (`exponentialRampToValueAt`, `exponentialRampToValue`).
test('la banda arranca en los cinco ritmos', () => {
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  let ultimo;
  class Fake {
    constructor() {
      this.currentTime = 0;
      ultimo = this;
      this.sampleRate = 8000;
      this.destination = {};
    }
    createGain() {
      return { gain: param(), connect() {} };
    }
    createOscillator() {
      return { type: '', frequency: param(), connect() { return this; }, start() {}, stop() {} };
    }
    createBiquadFilter() {
      return { type: '', frequency: param(), Q: param(), connect() { return this; } };
    }
    createBufferSource() {
      return { buffer: null, connect() { return this; }, start() {}, stop() {} };
    }
    createBuffer() {
      return { getChannelData: () => new Float32Array(this.sampleRate) };
    }
    resume() {}
    close() {}
  }
  const real = globalThis.AudioContext;
  globalThis.AudioContext = Fake;
  try {
    const b = band();
    for (const kind of Object.keys(SCORES)) {
      assert.equal(b.start(kind, 120, 0), true, kind);
      assert.ok(b.playing, kind);
      // El reloj de la ronda es el del audio: desde el arranque, negativo durante la entrada.
      assert.equal(b.since(), 0, kind);
      ultimo.currentTime = 1.5;
      assert.equal(b.since(), 1.5, kind);
      b.stop();
      assert.ok(!b.playing, kind);
      assert.equal(b.since(), null, kind);
    }
    assert.equal(b.start('no-existe', 120), false);
    assert.equal(band({ enabled: () => false }).start('cumbia', 96), false, 'sin sonido no arranca');
  } finally {
    globalThis.AudioContext = real;
  }
});
