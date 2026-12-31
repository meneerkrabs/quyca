import { step, DT, profiles } from './physics.js';
import { makeSpace } from './space.js';

export function controller({ world, dynamic, trunks, player: p, bus, input, weather, t }) {
  const space = makeSpace(world, dynamic, trunks);
  let parked, elapsed = 0, cooldown = 0, rebound = 0, suspended = false, stuck = 0;
  const height = (x, z) => world.height(x, z) + (space.at(x, z) ? .13 : .015);
  function place(pos) {
    if (!pos || p.busy) return;
    Object.assign(p, pos, { speed: 0, steer: 0 });
    p.y = height(p.x, p.z);
    rebound = 0;
  }
  const reset = () => { if (!p.busy) place(space.nearest(p)); };
  place(space.nearest(p, true));
  function exit() {
    for (const side of [-1, 1, 0]) {
      const d = side * (profiles[p.vehicle].radius + .78);
      const x = p.x + Math.cos(p.yaw) * d, z = p.z - Math.sin(p.yaw) * d;
      const pos = { x, z, yaw: p.yaw, vehicle: 'voet', mode: 'voet' };
      if (!space.free(pos)) continue;
      parked = { ...p, speed: 0, steer: 0 };
      place(pos);
      bus.emit('exit', { vehicle: parked.vehicle });
      return;
    }
  }
  function toggle() {
    if (p.busy) return;
    if (p.mode !== 'voet') return exit();
    if (!parked || Math.hypot(parked.x - p.x, parked.z - p.z) > 4) {
      bus.emit('notify', { kind: 'info', text: t('Loop naar je voertuig', 'Acércate a tu vehículo') });
      return;
    }
    if (!space.free(parked)) return;
    const { x, z, yaw, vehicle } = parked;
    parked = null;
    place({ x, z, yaw, vehicle, mode: 'voertuig' });
    bus.emit('enter', { vehicle });
  }
  bus.on('vehicle', ({ vehicle }) => {
    if (p.busy || !Object.hasOwn(profiles, vehicle)) return;
    if (vehicle === 'voet') {
      if (p.mode !== 'voet') exit();
      return;
    }
    parked = null;
    place({ vehicle, mode: 'voertuig' });
    if (!space.free(p)) reset();
  });
  bus.on('teleport', ({ x, z, yaw = p.yaw }) => {
    if (p.busy || ![x, z, yaw].every(Number.isFinite)) return;
    if (p.mode === 'voet') p.vehicle = 'voet';
    const dest = { x, z, yaw, vehicle: p.vehicle };
    place(space.free(dest) ? dest : space.nearest(dest));
  });
  function tick() {
    cooldown -= DT;
    const { x, z, yaw } = p;
    const u = Math.sin(yaw), v = Math.cos(yaw);
    const grade = (world.height(x - u, z - v) - world.height(x + u, z + v)) / 2;
    const surface = space.surface(x, z);
    const { dx, dz } = step(p, rebound > 0 ? {} : input, { grade, surface, wet: weather.wet });
    rebound -= DT;
    if (p.yaw !== yaw && !space.free(p)) p.yaw = yaw;
    const hit = space.move(p, dx, dz);
    if (hit?.kind === 'sea') {
      if (p.mode === 'voet') {
        bus.emit('water:enter', { x: x + dx, z: z + dz });
        if (p.busy) return;
      }
      p.speed = -Math.sign(p.speed) * (p.mode === 'voet' ? 1.4 : 2.1);
      rebound = .48;
    } else if (hit) {
      const speed = Math.abs(p.speed);
      if (Math.hypot(p.x - x, p.z - z) < speed * DT * .15) p.speed = 0;
      else if (speed > 2) p.speed *= .985;
      if (cooldown <= 0 && speed > .01) {
        cooldown = .45;
        bus.emit('hit', { kind: hit.kind, id: hit.id, speed });
      }
    }
    if (!p.busy) p.y = height(p.x, p.z);
  }
  function update(dt) {
    if (p.busy) { suspended = true; return; }
    if (suspended) {
      if (p.mode === 'voet') p.vehicle = 'voet';
      suspended = false;
      rebound = 0;
    }
    if (input.enter) toggle();
    if (input.reset) reset();
    elapsed += dt;
    const { x, z } = p;
    while (elapsed + 1e-10 >= DT && !p.busy) {
      elapsed -= DT;
      tick();
    }
    if (p.busy) { suspended = true; elapsed = 0; }
    // Wie gas geeft maar niet van zijn plek komt, krijgt eenmaal per keer een tip.
    if (Math.max(input.throttle, input.brake) < .3 || Math.hypot(p.x - x, p.z - z) > dt * .3) stuck = 0;
    else if ((stuck += dt) >= 3 && stuck - dt < 3) {
      const touch = globalThis.matchMedia?.('(pointer: coarse)').matches;
      bus.emit('notify', { kind: 'info', text: touch ? t('Zit je vast? Tik op Weg', '¿Atascado? Toca Vía') : t('Zit je vast? Druk op R', '¿Atascado? Pulsa R') });
    }
  }
  return { update, toggle, space, get parked() { return parked; } };
}