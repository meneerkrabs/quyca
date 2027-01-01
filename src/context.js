import * as THREE from 'three';
import { makeGfx } from './gfx.js';

function makeBus() {
  const m = new Map();
  return {
    on(t, f) { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(f); return () => m.get(t).delete(f); },
    emit(t, d) { for (const f of m.get(t) ?? []) f(d); },
  };
}

// De gedeelde toestand. docs/ARQUITECTURA.md zegt wie welk deel mag schrijven.
export function makeContext(world, { quality = 'hoog', level, lang = 'nl', test = false } = {}) {
  const spot = world.roads.find((r) => r.kind === 'trunk' && r.line.length > 3).line;
  return {
    THREE, world, quality, test, bus: makeBus(),
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(60, 1, 0.3, 30000),
    gfx: makeGfx(level ?? (quality === 'laag' ? 'medio' : 'escritorio')), // alleen uiterlijk, zie src/gfx.js
    renderer: null,
    hud: typeof document === 'undefined' ? null : document.querySelector('#hud'),
    lang, t: (nl, es) => (ctxLang.value === 'es' ? es : nl), setLang(v) { ctxLang.value = this.lang = v; this.bus.emit('lang', v); },
    player: { x: spot[1][0], y: world.height(...spot[1]), z: spot[1][1], yaw: 0, speed: 0, mode: 'voertuig', vehicle: 'golfkar', busy: false },
    input: { throttle: 0, brake: 0, steer: 0, lookX: 0, lookY: 0, action: false, enter: false, horn: false },
    clock: { hours: 9, day: 1, rate: 24 }, // rate: spelseconden per echte seconde
    weather: { rain: 0, cloud: 0.3, wind: 5, windDir: 70, wet: 0, live: false },
    dynamic: new Map(), // id -> { x, z, r, vx, vz, kind }
    visitantes: new Map(), // Solo representación, nunca física ni mensajes de juego.
    peers: new Map(), // id -> { x, y, z, yaw, speed, mode, vehicle, name }
    net: { host: true, id: 'ik', send() {} },
  };
}
const ctxLang = { value: 'nl' };
