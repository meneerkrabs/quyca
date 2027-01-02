import { automatic } from './automatic.js';
import { step, DT, clamp, profiles } from './physics.js';
import { makeSpace } from './space.js';

// Dieper dan dit loopt er water in de motor.
const stall = { golfkar: .42, scooter: .42, motor: .48, auto: .55, taxi: .55, suv: .65, pickup: .62, 'golfkar-lang': .42 };
// Valpartij op een tweewieler: boven deze snelheid (m/s) tegen iets aan.
const CRASH = 7, CLINIC = 45000;

export function controller(ctx) {
  const { world, dynamic, trunks, player: p, bus, input, weather, t, sea } = ctx;
  const space = world.space ?? makeSpace(world, dynamic, trunks, sea?.bed);
  let parked, elapsed = 0, cooldown = 0, rebound = 0, suspended = false, stuck = 0, soaked = 0;
  let fallCost = false, serial = 0;
  const session = ctx.test ? 'test' : (globalThis.crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
  const height = (x, z) => space.ground(x, z) + (space.at(x, z) ? .13 : .015);
  // Solo el dibujo va un paso detrás. Nunca escribir la pose visual en el jugador.
  const anterior = {}, dibujo = {};
  let continuo = false, desnivel = 0, previo = 0;
  function pose() {
    if (!continuo || Math.abs(p.x-anterior.x) > 1 || Math.abs(p.z-anterior.z) > 1 || p.fall || p.busy || p.sentado || source === 'guest' || route ||
        p.mode !== anterior.mode || p.vehicle !== anterior.vehicle) return p;
    const f = clamp(elapsed / DT, 0, 1);
    // Copiar la pose completa para no compartir un estado de juego mutable.
    Object.assign(dibujo, p);
    for (const k of ['x', 'y', 'z', 'yaw', 'steer']) dibujo[k] = anterior[k] + (p[k] - anterior[k]) * f;
    dibujo.y += previo + (desnivel - previo) * f;
    return dibujo;
  }
  function place(pos) {
    if (!pos || p.busy) return;
    continuo = false;
    previo = desnivel = 0;
    Object.assign(p, pos, { speed: 0, steer: 0, fall: 0 });
    p.y = height(p.x, p.z);
    rebound = 0;
  }
  bus.on('traffic:fall',()=>{
    if(p.mode==='voet' && !p.busy && !p.fall) { fallCost=false; p.fall=.75; p.speed=0; }
  });
  const reset = () => { if (!p.busy && p.fall <= 0) place(space.nearest(p)); };
  place(world.spawn ?? space.nearest(p, true));
  // El vehículo propio sigue estacionado mientras se usa uno temporal.
  let source = null, route;
  const auto=automatic(ctx,()=>source);
  for(const event of ['exit','teleport','vehicle']) bus.on(event,()=>auto.stop());
  function start(kind, {x,z,yaw,vehicle}, pay) {
    if (source || p.busy || p.mode !== 'voet' || !Object.hasOwn(profiles,vehicle) || vehicle === 'voet') return false;
    // Última condición síncrona: no hay operaciones que puedan rechazar el viaje después del cobro.
    if (pay && !pay()) return false;
    source = kind;
    place({x,z,yaw,vehicle,mode:'voertuig'});
    bus.emit('enter', {vehicle});
    return true;
  }
  function leave(pos) {
    const vehicle = p.vehicle, previous = source;
    if (!source) parked = { ...p, speed:0, steer:0 };
    source = route = null;
    p.passenger = false;
    place(pos);
    bus.emit('exit', {vehicle, source:previous});
  }
  function exit() {
    for (const side of [-1, 1, 0]) {
      const d = side * (profiles[p.vehicle].radius + .78);
      const x = p.x + Math.cos(p.yaw) * d, z = p.z - Math.sin(p.yaw) * d;
      const pos = { x, z, yaw: p.yaw, vehicle: 'voet', mode: 'voet' };
      if (!(source ? space.dry(pos) : space.free(pos))) continue;
      leave(pos);
      return;
    }
    if (!source) return;
    const foot = {yaw:p.yaw,vehicle:'voet',mode:'voet'};
    for (let r=2; r<=16; r+=2) for (let i=0; i<12; i++) {
      const pos = {...foot,x:p.x+r*Math.cos(i*Math.PI/6),z:p.z+r*Math.sin(i*Math.PI/6)};
      if (space.dry(pos)) return leave(pos);
    }
    const safe = space.nearest({...p,vehicle:'voet'});
    if (safe) leave({...foot,...safe});
  }
  function taxi(path, car, pay) {
    if (path.length < 2) return false;
    const pos = {...path[0],yaw:Math.atan2(path[0].x-path[1].x,path[0].z-path[1].z),vehicle:'taxi'};
    if (!space.dry(pos,car) || !start('taxi',pos,pay)) return false;
    route = path.slice().reverse();
    p.passenger = true;
    return true;
  }
  function travel(dt) {
    p.speed = Math.min(11,p.speed+3*dt);
    let remaining = dt*p.speed;
    while (route.length) {
      const {x,z} = route.at(-1), dx = x-p.x, dz = z-p.z, d = Math.hypot(dx,dz);
      if (d > .001) p.yaw = Math.atan2(-dx,-dz);
      if (d > remaining) {
        p.x += dx*remaining/d;
        p.z += dz*remaining/d;
        p.y = height(p.x,p.z);
        return;
      }
      p.x = x; p.z = z;
      remaining -= d;
      route.pop();
    }
    exit();
    bus.emit('notify',{text:'¡Llegamos! Gracias por viajar conmigo.'});
  }
  function drown() {
    if (source) return exit();
    const vehicle = p.vehicle;
    parked = { ...p, speed: 0, steer: 0, wet: true };
    const side = profiles[vehicle].radius + .78;
    const beside = [-side, side, 0].map(d => ({ x: p.x + Math.cos(p.yaw) * d, z: p.z - Math.sin(p.yaw) * d,
      yaw: p.yaw, vehicle: 'voet' })).find(space.free);
    Object.assign(p, beside, { vehicle: 'voet', mode: 'voet', speed: 0, steer: 0 });
    p.y = height(p.x, p.z);
    soaked = 8;
    bus.emit('exit', { vehicle });
    bus.emit('notify', { kind: 'info', text: t('De motor is verzopen. Je voertuig wordt naar de weg gesleept.',
      'El motor se ahogó. Remolcan tu vehículo hasta la vía.') });
  }
  function tow(dt) {
    if (!(soaked > 0) || (soaked -= dt) > 0 || !parked) return;
    const pos = space.nearest(parked);
    parked.wet = false;
    if (pos) Object.assign(parked, pos, { y: height(pos.x, pos.z) });
  }
  function toggle() {
    if (p.busy || p.fall > 0) return;
    if (p.mode !== 'voet') return exit();
    if (ctx.lent) return;
    if (!parked || Math.hypot(parked.x - p.x, parked.z - p.z) > 4) {
      bus.emit('notify', { kind: 'info', text: t('Loop naar je voertuig', 'Acércate a tu vehículo') });
      return;
    }
    if (parked.wet) {
      bus.emit('notify', { kind: 'info', text: t('De motor is nog nat', 'El motor sigue mojado') });
      return;
    }
    if (!space.free(parked)) return;
    const { x, z, yaw, vehicle } = parked;
    parked = null;
    place({ x, z, yaw, vehicle, mode: 'voertuig' });
    bus.emit('enter', { vehicle });
  }
  bus.on('vehicle', ({ vehicle }) => {
    if (ctx.lent || p.busy || !Object.hasOwn(profiles, vehicle)) return;
    if (vehicle === 'voet') {
      if (p.mode !== 'voet') exit();
      return;
    }
    if (source) exit();
    parked = null;
    place({ vehicle, mode: 'voertuig' });
    if (!space.dry(p)) reset();
  });
  bus.on('teleport', ({ x, z, yaw = p.yaw }) => {
    if (![x, z, yaw].every(Number.isFinite)) return;
    if (p.busy === 'baile') ctx.baile?.stop();
    if (p.busy) return;
    if (p.mode === 'voet') p.vehicle = 'voet';
    const dest = { x, z, yaw, vehicle: p.vehicle };
    place(space.dry(dest) ? dest : space.nearest(dest));
  });
  function tick() {
    cooldown -= DT;
    const { x, z, yaw } = p;
    const u = Math.sin(yaw), v = Math.cos(yaw);
    const grade = (height(x - u, z - v) - height(x + u, z + v)) / 2;
    const surface = space.surface(x, z);
    const golpe = rebound > 0 || p.fall > 0;
    if (world.blocks && auto.active && ctx.motor && !ctx.motor.puedeGuiar(source)) auto.park();
    const guia = world.blocks && !golpe ? auto.seguir() : null;
    const entrada = golpe || guia ? {} : auto.controls();
    const mando = guia ? entrada : ctx.motor?.mando(source,entrada) ?? entrada;
    const movimiento = guia ?? step(p, ctx.fatiga && p.mode==='voet' ? {...mando,run:false} : mando, { grade, surface, wet: weather.wet });
    if (p.fall > 0) p.speed = 0;
    rebound -= DT;
    const wet = Math.max(0, -space.ground(x, z));
    if (wet) p.speed *= Math.exp(-DT * wet * (p.mode === 'voet' ? .8 : 2.6));
    if (p.yaw !== yaw && !space.free(p)) p.yaw = yaw;
    world.limitar?.(p, movimiento);
    const { dx, dz } = movimiento;
    const hit = space.move(p, dx, dz);
    if (hit?.kind === 'sea') {
      if (p.mode === 'voet') {
        bus.emit('water:enter', { x: x + dx, z: z + dz });
        if (p.busy) return;
      }
      p.speed = -Math.sign(p.speed) * (p.mode === 'voet' ? 1.4 : 2.1);
      rebound = .48;
    } else if (hit) {
      // Lo que ya avanza en la misma dirección no es un muro: se queda detrás a su velocidad.
      const way = Math.sign(p.speed), flow = clamp(-way * ((hit.vx || 0) * u + (hit.vz || 0) * v), 0, Math.abs(p.speed));
      const speed = Math.abs(p.speed) - flow;
      if (Math.hypot(p.x - x, p.z - z) < Math.abs(p.speed) * DT * .15) p.speed = way * flow;
      else if (speed > 2) p.speed *= .985;
      if (cooldown <= 0 && speed > .01) {
        cooldown = .45;
        bus.emit('hit', { kind: hit.kind, id: hit.id, speed });
      }
      // Hard tegen iets aan op een tweewieler: met casco een struikeling, zonder een val.
      if (p.fall <= 0 && speed > CRASH && (p.vehicle === 'scooter' || p.vehicle === 'motor')) {
        fallCost = !ctx.helmet;
        p.fall = fallCost ? 2.5 : .8;
        p.speed = 0;
        p.steer = 0;
      }
    }
    if (p.busy) return;
    ctx.motor?.avanzar(source,x,z,grade,surface,DT);
    p.y = height(p.x, p.z);
    if (p.mode !== 'voet' && -space.ground(p.x, p.z) > stall[p.vehicle]) drown();
  }
  function update(dt) {
    auto.cancel();
    tow(dt);
    if (p.fall > 0 && (p.fall -= dt) <= 0) {
      p.fall = 0;
      // Zonder casco is de val duurder; de kliniek rekent alleen af als er geld is.
      if (fallCost)
        bus.emit('buy', {
          id: `clinic:${session}:${++serial}`,
          amount: CLINIC,
          reason: t('Kliniek na val zonder helm', 'Clínica por caída sin casco'),
          done: (ok) => {
            if (!ok)
              bus.emit('notify', {
                kind: 'info',
                text: t('Val zonder helm. De kliniek kon niets rekenen.', 'Caída sin casco. La clínica no pudo cobrar.'),
              });
          },
        });
      fallCost = false;
    }
    if (p.busy) {
      if (source) leave({});
      continuo = false;
      suspended = true;
      return;
    }
    if (suspended) {
      if (p.mode === 'voet') p.vehicle = 'voet';
      suspended = false;
      rebound = 0;
    }
    if (source === 'loan' && !ctx.loanValid?.()) {
      p.speed = p.steer = elapsed = rebound = 0;
      return;
    }
    if (input.enter) toggle();
    if (source === 'guest') {
      const other = ctx.peers.get(ctx.driver);
      if (other?.mode !== 'voertuig' || other.vehicle !== p.vehicle) return exit();
      const {x,y,z,yaw,speed} = other;
      Object.assign(p,{x,y,z,yaw,speed});
      return;
    }
    if (route) return travel(dt);
    if (input.reset) reset();
    elapsed += dt;
    const { x, z } = p;
    while (elapsed + 1e-10 >= DT && !p.busy) {
      elapsed -= DT;
      continuo = !p.fall;
      Object.assign(anterior, p);
      tick();
      // Amortiguar solo el último centímetro de un cambio de superficie.
      const cambio = anterior.y - p.y;
      previo = desnivel;
      desnivel = Math.abs(cambio) > .05 ? clamp(cambio, -.012, .012) : previo * .65;
    }
    if (p.busy) { suspended = true; elapsed = 0; }
    // Wie gas geeft maar niet van zijn plek komt, krijgt eenmaal per keer een tip.
    if (Math.max(input.throttle, input.brake) < .3 || Math.hypot(p.x - x, p.z - z) > dt * .3) stuck = 0;
    else if ((stuck += dt) >= 3 && stuck - dt < 3) {
      const touch = globalThis.matchMedia?.('(pointer: coarse)').matches;
      bus.emit('notify', { kind: 'info', text: touch ? t('Zit je vast? Tik op Weg', '¿Atascado? Toca Vía') : t('Zit je vast? Druk op R', '¿Atascado? Pulsa R') });
    }
  }
  return { get pose() { return pose(); }, auto, update, toggle, space, start, taxi, get source() { return source; }, get parked() { return parked; } };
}
