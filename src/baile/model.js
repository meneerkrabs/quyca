// Lógica pura del juego de ritmo: patrones por ritmo, juicio de timing, puntaje y calibración.
export const RHYTHMS = {
  cumbia: { bpm: 96, name: 'Cumbia', steps: [0, 1.5, 2, 3.5] },
  salsa: { bpm: 180, name: 'Salsa', steps: [0, 0.5, 1, 2, 2.5, 3] },
  champeta: { bpm: 130, name: 'Champeta', steps: [0, 1, 1.75, 2, 3, 3.5] },
  reggae: { bpm: 76, name: 'Reggae', steps: [1, 3, 3.75] },
  vallenato: { bpm: 120, name: 'Vallenato', steps: [0, 1, 2, 2.5, 3] },
};
export const LANES = 4,
  WINDOWS = { perfect: 0.05, good: 0.1, ok: 0.16 },
  POINTS = { perfect: 100, good: 60, ok: 30 },
  FALL_SECONDS = 1.6;
const laneWalk = [0, 1, 2, 3, 2, 1, 0, 2];

// Notas de una ronda: `bars` compases de cuatro tiempos, la misma secuencia para todos los clientes.
export function round(kind, { bars = 8 } = {}) {
  const r = RHYTHMS[kind];
  if (!r) throw Error(kind);
  const beat = 60 / r.bpm,
    notes = [];
  for (let b = 0; b < bars; b++)
    for (const [i, s] of r.steps.entries()) {
      const lane = laneWalk[(b * 2 + i) % laneWalk.length];
      notes.push({ beat: b * 4 + s, t: (b * 4 + s) * beat, lane });
    }
  return { kind, bpm: r.bpm, beat, notes, duration: bars * 4 * beat };
}

export function judge(dt) {
  const a = Math.abs(dt);
  if (a <= WINDOWS.perfect) return 'perfect';
  if (a <= WINDOWS.good) return 'good';
  if (a <= WINDOWS.ok) return 'ok';
  return null;
}

// Una partida local. `now` y los tiempos de nota están en segundos desde el inicio de la ronda;
// `offset` en segundos (positivo: el dispositivo va atrasado, se resta al momento del golpe).
export class Game {
  constructor(notes, offset = 0) {
    this.notes = notes.map((n) => ({ ...n, state: null, dt: 0 }));
    this.offset = offset;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.count = { perfect: 0, good: 0, ok: 0, miss: 0 };
    this.last = null;
    this.lastAt = -Infinity;
    this.cursor = 0;
  }
  hit(lane, now) {
    if (!Number.isInteger(lane) || lane < 0 || lane >= LANES) return null;
    const t = now - this.offset;
    let best = null;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t < t - WINDOWS.ok) continue;
      if (n.t > t + WINDOWS.ok) break;
      if (n.state || n.lane !== lane) continue;
      if (!best || Math.abs(n.t - t) < Math.abs(best.t - t)) best = n;
    }
    if (!best) return null;
    const dt = t - best.t,
      verdict = judge(dt);
    if (!verdict) return null;
    best.state = verdict;
    best.dt = dt;
    this.count[verdict]++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += POINTS[verdict] * (1 + Math.min(1, this.combo / 20));
    this.last = verdict;
    this.lastAt = now;
    this.lastLane = lane;
    return { verdict, dt };
  }
  update(now) {
    const t = now - this.offset;
    while (this.cursor < this.notes.length && this.notes[this.cursor].t < t - WINDOWS.ok) {
      const n = this.notes[this.cursor++];
      if (!n.state) {
        n.state = 'miss';
        this.count.miss++;
        this.combo = 0;
        this.last = 'miss';
        this.lastAt = now;
        this.lastLane = -1;
      }
    }
  }
  get done() {
    return this.cursor >= this.notes.length;
  }
  // Porcentaje sobre una ronda perfecta, multiplicador de combo incluido.
  get percent() {
    const max = this.notes.reduce((m, _, i) => m + POINTS.perfect * (1 + Math.min(1, (i + 1) / 20)), 0);
    return max ? Math.min(100, Math.round((100 * this.score) / max)) : 0;
  }
  upcoming(now, within = FALL_SECONDS) {
    const t = now - this.offset,
      out = [];
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t > t + within) break;
      out.push(n);
    }
    return out;
  }
  next(now) {
    const t = now - this.offset;
    for (let i = this.cursor; i < this.notes.length; i++) if (!this.notes[i].state && this.notes[i].t >= t - WINDOWS.ok) return this.notes[i];
    return null;
  }
}

// Mediana de los desfases de unas pulsaciones respecto a los tiempos del pulso, en segundos.
export function calibrate(taps, beats) {
  const d = taps.map((t, i) => t - beats[i]).filter(Number.isFinite).sort((a, b) => a - b);
  if (!d.length) return 0;
  return d.length % 2 ? d[(d.length - 1) / 2] : (d[d.length / 2 - 1] + d[d.length / 2]) / 2;
}

// Mediana de las distancias de unas pulsaciones a su mediana, en segundos. Alta significa que no se
// midió el retraso sino que se tocó sin seguir el pulso.
export function spread(taps, beats, mid = calibrate(taps, beats)) {
  const d = taps.map((t, i) => Math.abs(t - beats[i] - mid)).filter(Number.isFinite).sort((a, b) => a - b);
  return d.length ? d[Math.floor(d.length / 2)] : Infinity;
}

export const verdictWord = { perfect: '¡Perfecto!', good: '¡Bien!', ok: 'Regular', miss: 'Fallo' };
