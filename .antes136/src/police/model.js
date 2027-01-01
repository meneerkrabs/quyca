// Lógica pura del control de policía: un puesto en la Vía Circunvalar junto al cuartel más cercano.
// Sin DOM ni Three.js, así que se prueba con node. Todo lo que se dice en el mundo es español.

export const RING = 'w335813813',
  KIND = 'amenity=police';
export const RADIUS = 30; // metros alrededor del puesto: aquí dentro se fija al conductor
export const NEAR = 15; // parado tan cerca y con casco, el agente saluda
export const STOP_TIME = 6; // segundos para detenerse después de la señal
export const STILL_TIME = 1.5; // segundos parado antes del saludo
export const COOLDOWN = 60; // como máximo un control por minuto
export const FINE = 180000;
export const BIKES = /^(scooter|motor)$/;

// Hombrillo derecho para quien conduce en el rumbo de la vía (como space.js: adelante es (-sin, -cos)).
export function shoulder(x, z, yaw, d) {
  return { x: x + Math.cos(yaw) * d, z: z - Math.sin(yaw) * d };
}

function project(x, z, a, b) {
  const u = b[0] - a[0],
    v = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1)));
  return { x: a[0] + t * u, z: a[1] + t * v, d2: (x - a[0] - t * u) ** 2 + (z - a[1] - t * v) ** 2 };
}

// El punto de la vía más cercano al cuartel más cercano, con el rumbo de la vía y el agente en el hombrillo derecho.
export function checkpoint(world, { ring = RING, kind = KIND, margin = 1.6 } = {}) {
  const road = world.roads.find((r) => r.id === ring);
  const line = road.line;
  let best = { d2: Infinity };
  for (const place of world.places.filter((v) => v.kind === kind))
    for (let i = 1; i < line.length; i++) {
      const q = project(place.x, place.z, line[i - 1], line[i]);
      if (q.d2 < best.d2) best = { d2: q.d2, place, i, x: q.x, z: q.z };
    }
  const [a, b] = [line[best.i - 1], line[best.i]];
  const yaw = Math.atan2(a[0] - b[0], a[1] - b[1]);
  return { x: best.x, z: best.z, yaw, road, place: best.place, officer: shoulder(best.x, best.z, yaw, road.width / 2 + margin) };
}

// Al mostrar los papeles: con casco todo en orden, la primera vez una advertencia, después una multa.
export function verdict(helmet, warnings) {
  return helmet ? 'ok' : warnings > 0 ? 'fine' : 'warning';
}

export function createControl() {
  return { phase: 'idle', timer: 0, cooldown: 0, still: 0, wave: 0 };
}

// Cierra un control abierto (botón Continuar) y empieza el enfriamiento.
export function settle(c) {
  c.phase = 'idle';
  c.cooldown = COOLDOWN;
  c.timer = 0;
  c.still = 0;
}

// La señal: el agente levanta la mano a quien pasa en dos ruedas sin casco. Devuelve si ocurrió.
export function signal(c, pose) {
  if (c.phase !== 'idle' || !BIKES.test(pose.vehicle) || pose.mode === 'voet' || pose.busy) return false;
  c.phase = 'signal';
  c.timer = STOP_TIME;
  c.wave = STOP_TIME;
  c.still = 0;
  return true;
}

// Un paso del control con la pose del jugador. Devuelve los eventos de este paso:
// signal (pasa sin casco), talk (se detuvo), escape (no se detuvo o se fue), greet (saludo), end.
export function step(c, pose, helmet, cp, dt) {
  const events = [];
  c.cooldown = Math.max(0, c.cooldown - dt);
  if (c.wave > 0) c.wave = Math.max(0, c.wave - dt);
  const speed = Math.abs(pose.speed),
    d = Math.hypot(pose.x - cp.x, pose.z - cp.z),
    bike = BIKES.test(pose.vehicle) && pose.mode !== 'voet' && !pose.busy,
    gone = d > RADIUS * 2,
    finish = (event) => (settle(c), events.push(event));
  if (c.phase === 'signal') {
    if (speed < .5) {
      c.phase = 'talk';
      c.timer = 0;
      c.wave = 0;
      events.push('talk');
    } else if ((c.timer -= dt) <= 0) finish('escape');
  } else if (c.phase === 'talk' || c.phase === 'result') {
    // Con el panel abierto solo se va quien arranca de verdad; rodar por la pendiente no cuenta.
    if (speed > 4) finish(c.phase === 'talk' ? 'escape' : 'end');
    else if (gone) finish('end');
  } else if (bike && d < RADIUS && c.cooldown <= 0) {
    if (!helmet && speed > 2) {
      signal(c, pose);
      events.push('signal');
    } else if (helmet && d < NEAR && speed < 1) {
      if ((c.still += dt) >= STILL_TIME) {
        c.phase = 'result';
        c.wave = 2;
        c.still = 0;
        events.push('greet');
      }
    } else c.still = 0;
  } else c.still = 0;
  return events;
}
