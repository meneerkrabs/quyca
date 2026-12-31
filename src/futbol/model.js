// Lógica pura del fútbol playa: cancha propia, balón con física en la arena, seis puestos (tres
// contra tres), rondas cortas y reglas. Sin Three.js ni DOM, para probarla en Node.
// Coordenadas de la cancha: u a lo largo (el equipo 0 defiende u = -10 y ataca u = +10), v a lo ancho.
export const PITCH = { length: 20, width: 12, goal: 3, bar: 1.3, net: 1.2, margin: 2 };
export const ROUND = { goals: 3, seconds: 120 };
export const KICKOFF = 2, GOAL_PAUSE = 3, OUT_PAUSE = 1.2, FREE_WINDOW = 1.5;
export const BALL = { radius: .22, gravity: 9.81, bounce: .42, roll: 4, drag: .015 };
export const SPEED = { walk: 4.4, run: 6.2, ai: 4.7, support: 4, keeper: 4.2, accel: 18 };
export const KICK = { reach: .95, keeperReach: 1.1, min: 8, max: 16, cooldown: .35, tap: .25, charge: .8 };
export const TEAMS = ['Amarillo', 'Azul'];
// Dos de campo y un portero por equipo. Los puestos 0 a 3 son para personas; el orden de las
// personas conectadas (por id) decide quién ocupa cuál: primero amarillo, luego azul.
export const SLOTS = [
  { team: 0, role: 'field', home: [-4, -2.5] },
  { team: 1, role: 'field', home: [4, 2.5] },
  { team: 0, role: 'field', home: [-4, 2.5] },
  { team: 1, role: 'field', home: [4, -2.5] },
  { team: 0, role: 'keeper', home: [-9.2, 0] },
  { team: 1, role: 'keeper', home: [9.2, 0] },
];
const EXTRA = [[-6.5, 0], [6.5, 0], [-1.5, -4], [1.5, 4]];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hyp = Math.hypot;
// Gira un ángulo hacia otro con un paso máximo.
const turn = (a, b, max) => a + clamp(Math.atan2(Math.sin(b - a), Math.cos(b - a)), -max, max);
export const attackSign = (team) => (team === 0 ? 1 : -1);
const fmt = (n) => Math.round(n * 100) / 100;
const finite = (a, n) => Array.isArray(a) && a.length === n && a.every((x) => Number.isFinite(x));

// De cancha a mundo y de mundo a cancha. `spot` trae el centro y los ejes unitarios `u` y `v`.
export function toWorld(spot, u, v) {
  return { x: spot.x + spot.ux * u + spot.vx * v, z: spot.z + spot.uz * u + spot.vz * v };
}
export function toLocal(spot, x, z) {
  const dx = x - spot.x, dz = z - spot.z;
  return { u: dx * spot.ux + dz * spot.uz, v: dx * spot.vx + dz * spot.vz };
}
// Ángulo de mirada en la cancha (0 hacia u positivo) a rumbo del juego (0 mira al norte, -z).
export const gameYaw = (spot, facing) => Math.atan2(-(spot.ux * Math.cos(facing) + spot.vx * Math.sin(facing)), -(spot.uz * Math.cos(facing) + spot.vz * Math.sin(facing)));

export class Match {
  constructor({ seed = 20251231 } = {}) {
    this.seed = seed;
    this.players = SLOTS.map((s, index) => ({ ...s, home: [...s.home], index, human: null, u: 0, v: 0, facing: 0, speed: 0, vu: 0, vv: 0, wait: 0, hold: 0, think: 0, clip: 'idle' }));
    this.humans = [];
    this.clock = 0;
    this.hold = 0;
    this.netBall = null;
    this.reset();
  }
  rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  // Empieza una ronda: 0 a 0, dos minutos y saque para `kickoff` (0 por defecto).
  reset(kickoff = 0) {
    this.score = [0, 0];
    this.time = ROUND.seconds;
    this.phase = 'kickoff';
    this.timer = KICKOFF;
    this.kickoff = kickoff;
    this.freeFor = -1;
    this.freeTimer = 0;
    this.lastTouch = -1;
    this.lastScore = -1;
    this.over = false;
    this.winner = undefined;
    this.ball = { u: 0, v: 0, y: BALL.radius, vu: 0, vv: 0, vy: 0 };
    this.netBall = null;
    this.hold = 0;
    this.events = [{ kind: 'kickoff', team: kickoff }];
    for (const q of this.players) this.home(q, true);
    const taker = this.taker();
    if (taker) Object.assign(taker, { u: -0.9, v: 0.3 });
  }
  home(q, reset = false) {
    const [u, v] = q.home;
    Object.assign(q, { u, v, speed: 0, vu: 0, vv: 0, wait: 0, hold: 0, facing: attackSign(q.team) > 0 ? 0 : Math.PI });
    if (reset) q.think = 0;
  }
  taker() {
    // Quien hace el saque: el primero de campo del equipo que saca.
    return this.players.find((q) => q.team === this.kickoff && q.role === 'field') ?? null;
  }
  // Reparte los puestos entre las personas conectadas (ids ordenados) y crea puestos extra a partir de la quinta.
  // `me` es el id de esta pantalla: su puesto se mueve con el mando local.
  setHumans(ids, { me = ids[0] } = {}) {
    const list = [...new Set(ids)].sort();
    if (me) this.myId = me;
    this.me = this.slotOf(this.myId) ?? null;
    if (list.join('|') === this.humans.join('|')) return false;
    this.players.length = SLOTS.length;
    for (const q of this.players) q.human = null;
    list.forEach((id, i) => {
      if (i < 4) {
        this.players[i].human = id;
        return;
      }
      const extra = { ...SLOTS[i % 2], home: [...EXTRA[(i - 4) % EXTRA.length]], role: 'field', index: SLOTS.length + i - 4, human: id, u: 0, v: 0, facing: 0, speed: 0, vu: 0, vv: 0, wait: 0, hold: 0, think: 0, clip: 'idle' };
      this.players.push(extra);
      this.home(extra, true);
    });
    this.humans = list;
    this.me = this.slotOf(this.myId) ?? null;
    return true;
  }
  slotOf(id) {
    return this.players.find((q) => q.human === id) ?? null;
  }
  // Solo para pruebas: coloca el balón y los puestos donde se pida y pone el juego en marcha.
  // `me` admite [u, v, mirada].
  place({ ball, players = {}, me } = {}) {
    if (ball) Object.assign(this.ball, { u: ball[0], v: ball[1], y: ball[2] ?? BALL.radius, vu: 0, vv: 0, vy: 0 });
    for (const [i, uv] of Object.entries(players)) {
      const q = this.players[i];
      if (q) Object.assign(q, { u: uv[0], v: uv[1], speed: 0, vu: 0, vv: 0, wait: 0, hold: 0 });
    }
    if (me && this.me) Object.assign(this.me, { u: me[0], v: me[1], speed: 0, vu: 0, vv: 0, wait: 0, facing: me[2] ?? this.me.facing });
    if (this.phase !== 'play') Object.assign(this, { phase: 'play', timer: 0, freeFor: -1 });
    this.netBall = null;
    this.hold = 0;
  }
  // Un paso de simulación. `input` es el mando de la persona local en la cancha ({ u, v, run });
  // `peers` son las demás personas en la cancha ({ id, u, v, facing, speed, vx, vz }) y `remote`
  // indica que otra persona lleva el balón y la IA (aquí solo se mueve la persona local).
  // Con `ai: false` la IA se queda quieta (pruebas de física).
  step(dt, { input = null, peers = [], remote = false, me = null, ai = true } = {}) {
    dt = Math.min(0.05, Math.max(0, dt));
    this.clock += dt;
    if (this.phase === 'kickoff') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = 'play';
        this.events.push({ kind: 'play' });
        const taker = this.taker();
        // El saque lo juega la IA hacia atrás; una persona lo lleva ella misma.
        if (taker && !taker.human) this.pass(taker, .7, true);
      }
      this.freeFor = -1;
      return;
    }
    if (this.phase === 'goal') {
      this.timer -= dt;
      if (!remote) this.stepBall(dt);
      if (this.timer <= 0) this.afterGoal();
      return;
    }
    if (this.phase === 'out') {
      this.timer -= dt;
      this.stepPlayers(dt, input, peers, remote, me, ai);
      if (this.timer <= 0) {
        this.phase = 'play';
        Object.assign(this.ball, { ...this.spot, y: BALL.radius, vu: 0, vv: 0, vy: 0 });
        this.freeFor = this.awarded;
        this.freeTimer = FREE_WINDOW;
      }
      return;
    }
    if (this.phase === 'end') {
      this.stepPlayers(dt, null, peers, remote, me, ai);
      return;
    }
    // Juego.
    if (!remote) {
      this.time -= dt;
      if (this.freeFor >= 0 && (this.freeTimer -= dt) <= 0) this.freeFor = -1;
    }
    this.stepPlayers(dt, input, peers, remote, me, ai);
    if (!remote) {
      this.stepBall(dt);
      this.touches();
      this.check();
      if (this.phase === 'play' && this.time <= 0) this.finish();
    } else {
      // La persona local patea en su propia pantalla; el balón sigue la red salvo durante la predicción del toque.
      if (this.hold > 0) {
        this.hold -= dt;
        this.stepBall(dt);
      } else this.follow(dt);
    }
  }
  // En una pantalla que no lleva el partido, el balón y la IA se acercan suavemente al último estado recibido.
  follow(dt) {
    const k = Math.min(1, dt * 12);
    if (this.netBall) {
      const b = this.ball, [u, v, y, vu, vv, vy] = this.netBall;
      const d = hyp(b.u - u, b.v - v);
      if (d > 2.5 || Math.abs(b.y - y) > 2) Object.assign(b, { u, v, y });
      else Object.assign(b, { u: b.u + (u - b.u) * k, v: b.v + (v - b.v) * k, y: b.y + (y - b.y) * k });
      b.vu = vu;
      b.vv = vv;
      b.vy = vy;
    }
    this.players.forEach((q, i) => {
      const r = this.netAI?.[i];
      if (q.human || !r) return;
      Object.assign(q, { u: q.u + (r[0] - q.u) * k, v: q.v + (r[1] - q.v) * k, facing: r[2], speed: r[3] });
    });
  }
  stepPlayers(dt, input, peers, remote, me, ai = true) {
    for (const q of this.players) {
      if (q.human) continue;
      if (remote || !ai) {
        Object.assign(q, { speed: 0, vu: 0, vv: 0 });
        continue;
      }
      this.ai(q, dt);
    }
    // Las demás personas vienen por la red: se dibujan donde están y cuentan para el balón.
    for (const o of peers) {
      const q = this.slotOf(o.id);
      if (!q) continue;
      Object.assign(q, { u: o.u, v: o.v, facing: o.facing, speed: o.speed ?? 0, vu: o.vx ?? 0, vv: o.vz ?? 0 });
    }
    // La persona local se mueve con su mando.
    const local = me ?? this.me;
    if (local) {
      if (input) {
        const m = hyp(input.u ?? 0, input.v ?? 0) || 0;
        const sp = (input.run ? SPEED.run : SPEED.walk) * Math.min(1, m);
        const tu = m > 0.05 ? (input.u / m) * sp : 0, tv = m > 0.05 ? (input.v / m) * sp : 0;
        this.move(local, tu, tv, dt);
      } else Object.assign(local, { speed: 0, vu: 0, vv: 0 });
    }
    for (const q of this.players) {
      if (q.wait > 0) q.wait -= dt;
      q.clip = q.speed > 5 ? 'run' : q.speed > 0.3 ? 'walk' : 'idle';
    }
  }
  move(q, tu, tv, dt) {
    const ax = tu - q.vu, az = tv - q.vv, a = hyp(ax, az);
    const k = a > 1e-6 ? Math.min(1, (SPEED.accel * dt) / a) : 0;
    q.vu += ax * k;
    q.vv += az * k;
    q.u = clamp(q.u + q.vu * dt, -PITCH.length / 2 - PITCH.margin, PITCH.length / 2 + PITCH.margin);
    q.v = clamp(q.v + q.vv * dt, -PITCH.width / 2 - PITCH.margin, PITCH.width / 2 + PITCH.margin);
    q.speed = hyp(q.vu, q.vv);
    if (q.speed > 0.4) q.facing = turn(q.facing, Math.atan2(q.vv, q.vu), 14 * dt);
  }
  // Hacia un punto a cierta velocidad; devuelve la distancia que falta.
  seek(q, u, v, speed, dt) {
    const dx = u - q.u, dz = v - q.v, d = hyp(dx, dz);
    if (d < 0.08) {
      Object.assign(q, { speed: 0, vu: 0, vv: 0 });
      return d;
    }
    this.move(q, (dx / d) * Math.min(speed, d * 6), (dz / d) * Math.min(speed, d * 6), dt);
    return d;
  }
  // Distancia horizontal del puesto al balón.
  dist(q) {
    return hyp(this.ball.u - q.u, this.ball.v - q.v);
  }
  // Si el puesto puede patear ahora: en juego, cerca del balón, el balón bajo y sin toque del otro equipo en un saque.
  reach(q) {
    if (this.phase !== 'play' || q.wait > 0) return false;
    if (this.freeFor >= 0 && this.freeFor !== q.team) return false;
    return this.dist(q) < (q.role === 'keeper' ? KICK.keeperReach : KICK.reach) && this.ball.y < 1.4;
  }
  // Patea el balón: ángulo en la cancha (0 hacia u positivo), fuerza de 0 a 1 o velocidad fija.
  // Quien patea se gira hacia el balón.
  kick(q, { power = 1, angle = q.facing, speed, lift = .1 } = {}) {
    if (!q || !this.reach(q)) return false;
    const sp = speed ?? KICK.min + power * (KICK.max - KICK.min);
    const b = this.ball;
    b.vu = Math.cos(angle) * sp;
    b.vv = Math.sin(angle) * sp;
    b.vy = lift * sp;
    b.y = Math.max(b.y, BALL.radius + 0.01);
    q.wait = KICK.cooldown;
    q.facing = angle;
    this.lastTouch = q.team;
    this.kicker = q.index;
    return true;
  }
  // Pase al compañero que esté delante y a una distancia razonable; con `back` busca hacia atrás (saque inicial).
  // `faceTo` es la dirección que cuenta como "delante" si no es la mirada del jugador (el portero despeja).
  pass(q, power = .5, back = false, faceTo = null) {
    const mates = this.players.filter((o) => o !== q && o.team === q.team && !(back && o.role === 'keeper'));
    const facing = faceTo ?? q.facing;
    let best = null, score = -Infinity;
    for (const o of mates) {
      const dx = o.u - q.u, dz = o.v - q.v, d = hyp(dx, dz);
      if (d < 1.5 || d > 15) continue;
      const a = Math.atan2(dz, dx);
      const off = Math.abs(Math.atan2(Math.sin(a - facing), Math.cos(a - facing)));
      if (off > (back ? Math.PI : 1.3)) continue;
      const s = (back ? -1 : 1) * dx * attackSign(q.team) - Math.abs(d - 6) * 1.5 - off * 4;
      if (s > score) {
        score = s;
        best = { o, d };
      }
    }
    if (!best) return this.kick(q, { angle: facing, speed: KICK.min - 2, lift: .05 });
    const { o, d } = best;
    // Llega con algo de ritmo: la arena frena el balón a razón de BALL.roll.
    const lead = Math.min(0.6, d / 12);
    const tu = o.u + (o.vu ?? 0) * lead, tv = o.v + (o.vv ?? 0) * lead;
    const speed = Math.sqrt(2 * BALL.roll * hyp(tu - q.u, tv - q.v) + 6.25);
    return this.kick(q, { angle: Math.atan2(tv - q.v, tu - q.u), speed, lift: back ? 0.3 : 0.04 });
  }
  // La persona local patea: toque corto es pase; manteniendo, tiro con fuerza (0 a 1) y ayuda de puntería.
  humanKick(q, { power = .5, shot = false } = {}) {
    if (!q) return false;
    if (!shot) return this.pass(q, power);
    let angle = q.facing;
    const goal = attackSign(q.team) * PITCH.length / 2;
    const toGoal = Math.atan2(-q.v * 0.6, goal - q.u);
    // El giro más corto hasta el centro del arco: quien ataca hacia -u mira cerca de 180° y el
    // arco también, pero a veces a un lado y otro del cambio de signo.
    const giro = Math.atan2(Math.sin(toGoal - angle), Math.cos(toGoal - angle));
    const off = Math.abs(giro);
    // Si mira cerca del arco y está en su campo de ataque, el tiro se acerca al centro del arco.
    if (off < 0.6 && (goal - q.u) * attackSign(q.team) > 0 && Math.abs(q.u) < PITCH.length / 2) angle += giro * 0.55;
    return this.kick(q, { angle, speed: 9 + 7 * clamp(power, 0, 1), lift: 0.1 + 0.14 * clamp(power, 0, 1) });
  }
  stepBall(dt) {
    const b = this.ball, r = BALL.radius;
    b.vy -= BALL.gravity * dt;
    b.y += b.vy * dt;
    if (b.y < r) {
      b.y = r;
      b.vy = b.vy < -1.2 ? -b.vy * BALL.bounce : 0;
    }
    const sp = hyp(b.vu, b.vv);
    if (sp > 0) {
      // En la arena frena por rodadura; en el aire, solo un poco de aire.
      const dec = b.y <= r + 0.02 ? BALL.roll : BALL.drag * sp * sp;
      const k = Math.max(0, sp - dec * dt);
      const f = k < 0.08 && b.y <= r + 0.02 ? 0 : k / sp;
      b.vu *= f;
      b.vv *= f;
    }
    const pu = b.u, pv = b.v;
    b.u += b.vu * dt;
    b.v += b.vv * dt;
    this.posts(pu, pv);
  }
  // Postes y travesaño: el balón rebota; dentro del arco, la red lo frena.
  posts(pu, pv) {
    const b = this.ball, r = BALL.radius, half = PITCH.length / 2, g = PITCH.goal / 2;
    for (const side of [-1, 1]) {
      const line = side * half;
      for (const v of [-g, g]) {
        const dx = b.u - line, dz = b.v - v, d = hyp(dx, dz);
        if (b.y < PITCH.bar + r && d < r + 0.06 && d > 1e-6) {
          const nx = dx / d, nz = dz / d, into = b.vu * nx + b.vv * nz;
          if (into < 0) {
            b.vu -= 1.6 * into * nx;
            b.vv -= 1.6 * into * nz;
          }
          b.u = line + nx * (r + 0.06);
          b.v = v + nz * (r + 0.06);
        }
      }
      // Travesaño.
      if (Math.abs(b.u - line) < r + 0.05 && Math.abs(b.v) < g && Math.abs(b.y - PITCH.bar) < r + 0.05) {
        if ((pu - line) * (b.u - line) <= 0) {
          b.u = pu;
          b.vu = -b.vu * 0.5;
        } else if (b.vy > 0) {
          b.y = PITCH.bar - r - 0.05;
          b.vy = -b.vy * 0.5;
        }
      }
      // Red: el balón que entró no sale ni atraviesa el fondo.
      const inGoal = side > 0 ? b.u > half + r : b.u < -half - r;
      if (inGoal && Math.abs(b.v) < g + 0.3 && b.y < PITCH.bar + 0.2) {
        const back = side * (half + PITCH.net - r);
        if (side > 0 ? b.u > back : b.u < back) {
          b.u = back;
          b.vu = -b.vu * 0.2;
          b.vv *= 0.5;
        }
        b.v = clamp(b.v, -g + 0.05, g - 0.05);
        if (b.y < PITCH.bar && b.vy > 0 && Math.abs(b.u) > half + 0.3) b.vy = -b.vy * 0.2;
      }
    }
  }
  // Toques: el balón rebota en los jugadores y quien corre hacia él lo lleva por delante.
  touches() {
    const b = this.ball;
    for (const q of this.players) {
      if (this.freeFor >= 0 && this.freeFor !== q.team) continue;
      const rr = BALL.radius + (q.role === 'keeper' ? 0.6 : 0.38);
      const dx = b.u - q.u, dz = b.v - q.v, d = hyp(dx, dz);
      if (d >= rr || b.y > 1.0 || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d, bs = hyp(b.vu, b.vv);
      const toward = (q.vu * nx + q.vv * nz) / (q.speed || 1);
      if (q.speed > 0.8 && toward > 0.3 && bs < q.speed * 1.5 + 1) {
        // Conducción: el balón va un poco más rápido que quien lo lleva.
        const k = Math.min(9, q.speed * 1.3 + 1.2);
        b.vu = (q.vu / q.speed) * k;
        b.vv = (q.vv / q.speed) * k;
        b.vy = Math.max(0, b.vy);
      } else {
        const into = b.vu * nx + b.vv * nz;
        if (into < 0) {
          b.vu -= 1.35 * into * nx;
          b.vv -= 1.35 * into * nz;
          // Atajada: un balón rápido hacia el arco que choca con el portero.
          if (q.role === 'keeper' && bs > 7 && b.vu * attackSign(q.team) < 0) this.events.push({ kind: 'save', team: q.team });
        }
      }
      b.u = q.u + nx * rr;
      b.v = q.v + nz * rr;
      this.lastTouch = q.team;
    }
  }
  // Gol, fuera y fin de la ronda.
  check() {
    const b = this.ball, r = BALL.radius, half = PITCH.length / 2, g = PITCH.goal / 2;
    for (const side of [-1, 1]) {
      const inside = side > 0 ? b.u > half + r : b.u < -half - r;
      if (!inside) continue;
      if (Math.abs(b.v) < g - 0.05 && b.y < PITCH.bar - 0.05) {
        // Gol en el arco de `side`: marca el equipo que ataca hacia ese arco.
        const scorer = side > 0 ? 0 : 1;
        this.score[scorer]++;
        this.phase = 'goal';
        this.timer = GOAL_PAUSE;
        this.kickoff = 1 - scorer;
        this.lastScore = scorer;
        b.vu *= 0.25;
        b.vv *= 0.25;
        if (this.score[scorer] >= ROUND.goals) this.over = true;
        this.events.push({ kind: 'goal', team: scorer });
        return;
      }
      this.out(true);
      return;
    }
    if (Math.abs(b.v) > PITCH.width / 2 + r) this.out(false);
  }
  out(goalLine) {
    const b = this.ball;
    this.phase = 'out';
    this.timer = OUT_PAUSE;
    this.awarded = this.lastTouch >= 0 ? 1 - this.lastTouch : 0;
    this.spot = { u: clamp(b.u, -PITCH.length / 2 + 1.5, PITCH.length / 2 - 1.5), v: clamp(b.v, -PITCH.width / 2 + 1, PITCH.width / 2 - 1) };
    if (goalLine) this.spot.u = Math.sign(b.u) * (PITCH.length / 2 - 1.5);
    Object.assign(b, { vu: 0, vv: 0, vy: 0, y: BALL.radius });
    this.events.push({ kind: 'out', team: this.awarded });
  }
  // Después del gol: si alguien llegó a tres, se termina; si no, saque para quien lo recibió.
  afterGoal() {
    const score = [...this.score], over = this.over, time = this.time;
    this.reset(this.kickoff);
    this.score = score;
    this.time = time;
    if (over) this.finish();
  }
  finish() {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.time = Math.max(0, this.time);
    this.winner = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
    this.events.push({ kind: 'end', team: this.winner });
  }
  // Comportamiento de la IA: el portero cubre el arco y despeja; en el campo, el más cercano va al
  // balón, quien lo tiene tira cerca del arco o pasa, y los demás acompañan la jugada.
  ai(q, dt) {
    const b = this.ball, sign = attackSign(q.team), attack = sign * PITCH.length / 2, own = -attack;
    if (q.role === 'keeper') {
      // En su línea, un poco hacia adentro del campo, siguiendo el balón de lado a lado.
      const lineU = own + sign * 0.8;
      let target = clamp(b.v, -1.3, 1.3);
      if (Math.sign(b.vu) === Math.sign(own - b.u) && Math.abs(b.vu) > 3 && Math.abs(b.u - own) < 14) {
        const t = (lineU - b.u) / b.vu;
        if (t > 0 && t < 2.5) target = clamp(b.v + b.vv * t, -1.6, 1.6);
      }
      this.seek(q, lineU, target, SPEED.keeper, dt);
      if (this.reach(q)) {
        if ((q.hold += dt) > 0.45) {
          q.hold = 0;
          // Despeje: mira hacia el campo y busca a un compañero adelantado.
          this.pass(q, 1, false, Math.atan2(-q.v, -own));
        }
      } else q.hold = 0;
      return;
    }
    const mine = this.dist(q) < 1.1 && b.y < 1.2;
    const chaser = this.chaser(q.team) === q;
    q.think -= dt;
    if (mine) {
      if (q.think <= 0) {
        q.think = 0.25 + this.rand() * 0.25;
        const dGoal = hyp(attack - q.u, q.v);
        if (dGoal < 9.5 && Math.abs(q.v) < 5.5 && this.rand() < 0.85) {
          // Tiro: a una esquina del arco, con algo de dispersión.
          const corner = (this.rand() < 0.5 ? -1 : 1) * (0.6 + this.rand() * 0.6);
          this.kick(q, { angle: Math.atan2(corner - q.v, attack - q.u) + (this.rand() - 0.5) * 0.22, power: clamp(0.55 + dGoal / 20, 0.6, 1), lift: 0.12 });
        } else if (this.rand() < 0.7) this.pass(q);
      }
      // Conduce hacia el arco sin ir más rápido que el balón.
      this.seek(q, attack, q.v * 0.5, 3.6, dt);
      return;
    }
    if (chaser) {
      this.seek(q, b.u + b.vu * 0.3, b.v + b.vv * 0.3, SPEED.ai, dt);
      return;
    }
    // Acompaña: su posición de base se corre hacia el balón; defendiendo, se pone entre el balón y su arco.
    let tu = q.home[0] + b.u * 0.35, tv = q.home[1] + b.v * 0.3;
    if ((b.u - own) * sign < 0 && this.lastTouch === 1 - q.team) {
      tu = (b.u + own) / 2;
      tv = b.v * 0.6;
    }
    this.seek(q, clamp(tu, -9, 9), clamp(tv, -5, 5), SPEED.support, dt);
  }
  chaser(team) {
    let best = null, d = Infinity;
    for (const q of this.players) {
      if (q.team !== team || q.role === 'keeper' || q.human) continue;
      const x = this.dist(q);
      if (x < d) {
        d = x;
        best = q;
      }
    }
    return best;
  }
  // Estado compacto para la red (lo manda quien lleva el partido).
  pack() {
    return {
      b: [this.ball.u, this.ball.v, this.ball.y, this.ball.vu, this.ball.vv, this.ball.vy].map(fmt),
      s: [...this.score],
      t: Math.round(this.time * 10) / 10,
      ph: this.phase,
      ff: this.freeFor,
      lt: this.lastTouch,
      ls: this.lastScore,
      win: this.winner ?? -2,
      ai: this.players.map((q) => (q.human ? null : [fmt(q.u), fmt(q.v), fmt(q.facing), fmt(q.speed)])),
    };
  }
  // Aplica el estado de quien lleva el partido. Devuelve 1 si la fase cambió, 0 si es la misma y -1 si el dato no sirve.
  apply(s) {
    if (!s || !finite(s.b, 6) || !finite(s.s, 2) || !Array.isArray(s.ai) || typeof s.ph !== 'string') return -1;
    const changed = this.phase !== s.ph ? 1 : 0;
    this.netBall = s.b;
    this.netAI = s.ai;
    this.score = [s.s[0] | 0, s.s[1] | 0];
    this.time = Number.isFinite(s.t) ? s.t : this.time;
    this.phase = s.ph;
    this.freeFor = Number.isFinite(s.ff) ? s.ff : -1;
    this.lastTouch = Number.isFinite(s.lt) ? s.lt : -1;
    this.lastScore = Number.isFinite(s.ls) ? s.ls : -1;
    this.winner = s.win === -2 ? undefined : s.win;
    if (changed) {
      // Un cambio de fase manda: el balón y los puestos saltan a su sitio.
      const [u, v, y, vu, vv, vy] = s.b;
      Object.assign(this.ball, { u, v, y, vu, vv, vy });
      this.players.forEach((q, i) => {
        const r = s.ai[i];
        if (q.human) {
          if (s.ph === 'kickoff') this.home(q, true);
        } else if (r) Object.assign(q, { u: r[0], v: r[1], facing: r[2], speed: r[3] });
      });
    }
    return changed;
  }
}

// Fin de ronda: primero a tres o al cumplirse los dos minutos.
export function roundOver(score, time) {
  return score[0] >= ROUND.goals || score[1] >= ROUND.goals || time <= 0;
}
