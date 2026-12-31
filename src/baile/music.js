// Música propia sintetizada en el navegador: percusión, bajo y acordes por ritmo, sin grabaciones
// ni melodías conocidas. Los patrones cubren ocho tiempos y se repiten.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const MAJOR = [0, 4, 7],
  MINOR = [0, 3, 7],
  SEVEN = [0, 4, 7, 10];
export const SCORES = {
  cumbia: {
    kick: [0, 2, 4, 6], conga: { lo: [1, 3, 5, 7], hi: [1.5, 3.5, 5.5, 7.5] }, shaker: 0.5, clave: [0, 1.5, 3, 4, 5.5, 7],
    bass: [[0, 0], [1.5, 7], [2, 0], [3.5, 4], [4, 0], [5.5, 7], [6, 0], [7.5, 4]], root: 36,
    chords: [[0, 0, MAJOR], [2, 0, MAJOR], [4, 5, MAJOR], [6, 7, MAJOR]], stabs: [0, 2],
  },
  salsa: {
    kick: [0, 1, 2, 3, 4, 5, 6, 7], conga: { lo: [1.5, 5.5], hi: [3, 3.5, 7, 7.5] }, shaker: 0.5, clave: [0, 1.5, 3, 5, 6.5],
    bass: [[0, 0], [1.5, 0], [2.5, 12], [4, 0], [5.5, 0], [6.5, 12]], root: 33,
    chords: [[0, 0, MINOR], [2, 5, MINOR], [4, 7, SEVEN], [6, 0, MINOR]], stabs: [1, 3, 5, 7],
  },
  champeta: {
    kick: [0, 1.5, 2, 4, 5.5, 6], clap: [1, 3, 5, 7], conga: { lo: [], hi: [0.75, 2.75, 4.75, 6.75] }, shaker: 0.5,
    bass: [[0, 0], [0.75, 0], [1.5, 10], [2.5, 0], [4, 0], [4.75, 0], [5.5, 10], [6.5, 7]], root: 36,
    chords: [[0.5, 0, MINOR], [2.5, 0, MINOR], [4.5, 5, MINOR], [6.5, 7, SEVEN]], stabs: [0.5, 2.5, 4.5, 6.5],
  },
  reggae: {
    kick: [1, 3, 5, 7], rim: [1, 3, 5, 7], shaker: 1,
    bass: [[0, 0], [1.5, 4], [2.5, 7], [4, 0], [5.5, 4], [6.5, 7]], root: 36,
    chords: [[0.5, 0, MAJOR], [2.5, 9, MINOR], [4.5, 5, MAJOR], [6.5, 7, MAJOR]], stabs: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5],
  },
  vallenato: {
    kick: [0, 2, 4, 6], rim: [1, 3, 5, 7], shaker: 0.5,
    bass: [[0, 0], [2, 0], [4, 0], [6, 0]], root: 36,
    chords: [[0, 0, MAJOR], [2, 7, MAJOR], [4, 9, MINOR], [6, 5, MAJOR]], stabs: [0, 1.5, 2, 3, 4, 5.5, 6, 7], bell: true,
  },
};

// Lo que suena en un tiempo del patrón (entero, medio o cuarto, por ejemplo 1,5 o 0,75): instrumentos por nombre,
// bajo y acorde con sus datos. Puro y sin audio: la prueba revisa con esto cada ritmo.
export function events(score, beat) {
  const b = beat % 8,
    out = [];
  if (score.kick.includes(b)) out.push('kick');
  if (score.rim?.includes(b)) out.push('rim');
  if (score.clap?.includes(b)) out.push('clap');
  if (score.conga?.lo.includes(b)) out.push('conga');
  if (score.conga?.hi.includes(b)) out.push('congaHi');
  if (score.clave?.includes(b)) out.push('clave');
  if (score.shaker && Math.abs((b / score.shaker) % 1) < 1e-6) out.push('shaker');
  for (const [at, semis] of score.bass) if (at === b) out.push(['bass', semis]);
  for (const [at, root, tri] of score.chords) if (at === b) out.push(['chord', root, tri, score.stabs.includes(at)]);
  return out;
}

export function band({ enabled = () => true } = {}) {
  let ac, master, noise, timer, score, bpm, loop = 0, nextBeat = 0, beatIndex = 0, startAt = 0;
  function env(t, peak, attack, decay) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0.0001, t + attack, decay / 3);
    g.connect(master);
    return g;
  }
  function tone(t, type, f0, f1, peak, attack, decay, filter) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + attack + decay * 0.6);
    const g = env(t, peak, attack, decay);
    if (filter) {
      const bq = ac.createBiquadFilter();
      bq.type = 'lowpass';
      bq.frequency.value = filter;
      o.connect(bq).connect(g);
    } else o.connect(g);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }
  function hiss(t, type, freq, q, peak, decay) {
    const s = ac.createBufferSource();
    s.buffer = noise;
    const bq = ac.createBiquadFilter();
    bq.type = type;
    bq.frequency.value = freq;
    bq.Q.value = q;
    s.connect(bq).connect(env(t, peak, 0.004, decay));
    s.start(t);
    s.stop(t + decay + 0.05);
  }
  function kick(t) {
    tone(t, 'sine', 130, 44, 0.9, 0.004, 0.22);
  }
  function conga(t, high) {
    tone(t, 'sine', high ? 420 : 215, high ? 380 : 190, high ? 0.35 : 0.5, 0.003, high ? 0.1 : 0.2);
  }
  const clave = (t) => hiss(t, 'bandpass', 3100, 9, 0.5, 0.045),
    shaker = (t) => hiss(t, 'highpass', 6500, 0.7, 0.13, 0.04),
    rim = (t) => hiss(t, 'bandpass', 1900, 6, 0.4, 0.035),
    clap = (t) => hiss(t, 'bandpass', 1300, 3, 0.5, 0.14);
  function bass(t, semis, dur) {
    tone(t, 'triangle', hz(score.root + semis), hz(score.root + semis), 0.6, 0.01, dur, 500);
  }
  function chord(t, root, third, dur, bell) {
    for (const s of third) tone(t, bell ? 'triangle' : 'sawtooth', hz(60 + root + s), hz(60 + root + s), bell ? 0.11 : 0.06, 0.01, dur, 1500);
  }
  function schedule(beat, t) {
    const s = score;
    for (const e of events(s, beat)) {
      if (e === 'kick') kick(t);
      else if (e === 'rim') rim(t);
      else if (e === 'clap') clap(t);
      else if (e === 'conga') conga(t, false);
      else if (e === 'congaHi') conga(t, true);
      else if (e === 'clave') clave(t);
      else if (e === 'shaker') shaker(t);
      else if (e[0] === 'bass') bass(t, e[1], (60 / bpm) * 0.9);
      else chord(t, e[1], e[2], (60 / bpm) * (e[3] ? 0.9 : 1.6), s.bell);
    }
  }
  // Cada paso del temporizador es un cuarto de tiempo: así suenan las entradas de 1,5, 0,75 o 0,5
  // y el patrón de ocho tiempos dura ocho tiempos, no cuatro.
  function tick() {
    while (nextBeat < ac.currentTime + 0.25) {
      schedule(beatIndex / 4, nextBeat);
      beatIndex++;
      nextBeat += 60 / bpm / 4;
    }
  }
  return {
    start(kind, tempo, lead = 0.2) {
      const s = SCORES[kind];
      if (!s || !enabled()) return false;
      this.stop();
      score = s;
      bpm = tempo;
      ac = new AudioContext();
      master = ac.createGain();
      master.gain.value = 0.22;
      master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      ac.resume();
      startAt = ac.currentTime + lead;
      nextBeat = startAt;
      beatIndex = 0;
      tick();
      timer = setInterval(tick, 60);
      return true;
    },
    // Un solo golpe de metrónomo para calibrar; crea el contexto si hace falta.
    click() {
      if (!enabled()) return;
      if (!ac) {
        ac = new AudioContext();
        master = ac.createGain();
        master.gain.value = 0.22;
        master.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      }
      ac.resume();
      tone(ac.currentTime, 'sine', 1000, 1000, 0.5, 0.003, 0.12);
    },
    stop() {
      clearInterval(timer);
      timer = null;
      ac?.close();
      ac = master = noise = null;
    },
    get playing() {
      return !!ac;
    },
    // Segundos desde el arranque de la ronda según el reloj del audio (negativo durante la entrada).
    since() {
      return ac ? ac.currentTime - startAt : null;
    },
  };
}