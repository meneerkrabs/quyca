// Grafische niveaus. Alleen uiterlijk: spelregels en botsingen mogen hier nooit van afhangen.
export const levels = {
  basico: { pixelRatio: 1, minRatio: 0.6, water: 0, view: 0.7, crowd: 0.6, antialias: false, shadows: false },
  medio: { pixelRatio: 1.25, minRatio: 0.75, water: 1, view: 1, crowd: 1, antialias: false, shadows: false },
  alto: { pixelRatio: 1.75, minRatio: 1, water: 2, view: 1.25, crowd: 1, antialias: false, shadows: false },
  escritorio: { pixelRatio: 2, minRatio: 1, water: 2, view: 1.25, crowd: 1, antialias: true, shadows: true },
};
export const makeGfx = (level) => ({ level, ...levels[level] });

export const storageKey = 'quyca.gfx.v1';
const ladder = Object.keys(levels);
export function initial(q, mobile, saved) {
  const legacy = q.get('kwaliteit');
  const forced = ladder.includes(q.get('nivel')) ? q.get('nivel') :
    legacy === 'laag' ? 'medio' : legacy === 'hoog' ? 'escritorio' : null;
  const fallback = mobile ? 'medio' : 'escritorio';
  if (q.has('test') || forced) return { mode: forced || fallback, level: forced || fallback, fixed: true };
  const mode = ladder.includes(saved?.mode) ? saved.mode : 'auto';
  const level = ladder.includes(saved?.level) && !(mobile && saved.level === 'escritorio') ? saved.level : fallback;
  return { mode, level: mode === 'auto' ? level : mode };
}

export function stats(samples) {
  const a = samples.slice().sort((x, y) => x - y);
  const at = p => a[Math.ceil(a.length * p) - 1] ?? 0;
  return { median: (at(.5) + (a[Math.floor(a.length / 2)] ?? 0)) / 2, p95: at(.95), fps: a.length ? 1000 * a.length / a.reduce((x,y) => x+y) : 0 };
}

// Un tirón aislado (carga, otra app) no cuenta. Varios cuadros lentos seguidos sí: es un equipo muy lento.
export function hitches() {
  let late = 0;
  return dt => {
    if (!(dt > 0 && dt <= 2000)) return false;
    late = dt > 150 ? late + 1 : 0;
    return !late || late > 3;
  };
}

// Ventanas de tiempo, no de número de cuadros. Una pausa no cuenta como carga continua.
export function controller(gfx, mobile, dpr, change = () => {}) {
  let recovery = 8400, sinceRaise = Infinity;
  // A 30 fps estables y sin tiempo de GPU: bajar un momento para saber si es ahorro o falta de potencia.
  let probe = null, proven = false, quiet = 0, steady = 0;
  let frames = [], gpu = [], elapsed = 0, slow = 0, fast = 0, stable = 0, lock = 0;
  const counts = hitches();
  const ceiling = () => Math.max(gfx.minRatio, Math.min(dpr, gfx.pixelRatio));
  gfx.ratio = ceiling();
  function reset() {
    frames = []; gpu = []; elapsed = slow = fast = stable = 0;
  }
  function set(level, ratio) {
    const aa = gfx.antialias;
    Object.assign(gfx, makeGfx(level), { antialias: aa });
    gfx.ratio = Math.max(gfx.minRatio, Math.min(ceiling(), ratio ?? Infinity));
    reset();
    change();
  }
  function select(level, ratio) {
    probe = null;
    steady = 0;
    set(level, ratio);
  }
  function test30(half) {
    if (!probe) {
      steady = half ? steady + elapsed : 0;
      if (steady < 3600 || quiet || (gfx.ratio <= gfx.minRatio && gfx.level === 'basico')) return false;
      probe = { level: gfx.level, ratio: gfx.ratio, time: 0 };
      steady = 0;
      set(gfx.level, gfx.minRatio);
      return true;
    }
    if ((probe.time += elapsed) < 2400) {
      frames = []; gpu = []; elapsed = 0;
      return true;
    }
    const { level, ratio } = probe;
    if (!half) {
      proven = true;
      probe = null;
      lock = 60000;
      reset();
    } else if (gfx.level !== 'basico') {
      probe.time = 0;
      set('basico', 0);
    } else {
      probe = null;
      quiet = 600000;
      set(level, ratio);
    }
    return true;
  }
  function sample(dt, ms) {
    if (!counts(dt)) return;
    frames.push(dt);
    if (ms > 0 && ms <= 2000) gpu.push(ms);
    elapsed += dt;
    if (elapsed < 1200) return;
    const { median, p95 } = stats(frames), cost = stats(gpu).median;
    // No se puede distinguir un límite estable de 30 Hz de vsync a media frecuencia
    // sin una consulta GPU. No bajar por esa cadencia sola ni exigir 120 fps.
    const half = median >= 31 && median <= 35 && p95 < 37;
    quiet = Math.max(0, quiet - elapsed);
    if (!proven && !cost && test30(half)) return;
    const capped = half && !proven;
    const budget = capped ? 33.33 : median < 9.6 ? 8.33 : median < 13 ? 11.11 : 16.67;
    const overloaded = cost > budget * (capped ? .85 : 1.08) || (!capped && median > 21 && (!cost || cost > 13));
    const room = !capped && p95 < budget * 1.16 && (!cost || cost < budget * .72);
    slow = overloaded ? slow + elapsed : 0;
    fast = room ? fast + elapsed : 0;
    stable = room ? stable + elapsed : 0;
    lock = Math.max(0, lock - elapsed);
    sinceRaise += elapsed;
    frames = []; gpu = []; elapsed = 0;
    const i = ladder.indexOf(gfx.level);
    if (slow >= 1200 && gfx.ratio > gfx.minRatio) {
      // Si un intento de recuperación falla, espaciar los siguientes intentos.
      if (sinceRaise < 6000) recovery = Math.min(90000, recovery * 2);
      sinceRaise = Infinity;
      set(gfx.level, gfx.ratio - .15);
    } else if (slow >= 4800 && i > 0) {
      set(ladder[i-1], gfx.ratio);
      lock = 60000;
    } else if (fast >= recovery && gfx.ratio < ceiling()) {
      const streak = stable;
      set(gfx.level, gfx.ratio + .05);
      stable = streak;
      sinceRaise = 0;
    } else if (!lock && gfx.ratio >= ceiling() && stable >= 45000 && fast >= 8400 && i < (mobile ? 2 : 3)) {
      set(ladder[i+1], gfx.ratio);
    }
  }
  return { sample, select, reset };
}
