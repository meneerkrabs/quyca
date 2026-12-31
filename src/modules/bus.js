import * as T from 'three';
import {
  RECTS,
  DOOR,
  FLOOR,
  HIP,
  SIT_EYE,
  SEAT_LOOK,
  SEAT_LEAN,
  STAND_EYE,
  heading,
  nearestSeat,
  stopName,
  toWorld,
  walk,
} from '../bus/model.js';

const css = `
.bus-ride{position:absolute;top:calc(env(safe-area-inset-top) + 56px);left:50%;transform:translateX(-50%);display:none;align-items:center;gap:6px;background:#073442e6;color:#f5faf8;border:1px solid #ffffff30;border-radius:18px;padding:5px 6px 5px 14px;font:600 14px/1.3 system-ui;max-width:min(94vw,520px);pointer-events:auto;z-index:6}
.bus-ride.on{display:flex}
.bus-ride span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1 1 auto}
.bus-ride button{flex:none;cursor:pointer;color:#082e39;background:#ffce7a;border:1px solid #ffffff40;border-radius:14px;padding:7px 12px;min-height:38px;font:inherit;white-space:nowrap}
.bus-ride button[hidden]{display:none}
#hud:has(.bus-ride.on) .game-toast:not(:has(output:empty)){top:calc(env(safe-area-inset-top) + 118px)}
`;
// Une cajas de colores en una sola geometría (posiciones, normales y color por vértice).
function merged(boxes) {
  const pos = [],
    norm = [],
    col = [],
    c = new T.Color();
  for (const b of boxes) {
    const g = new T.BoxGeometry(b.w, b.h, b.d).translate(b.x, b.y, b.z).toNonIndexed(),
      a = g.attributes.position,
      n = g.attributes.normal;
    c.setHex(b.color);
    for (let i = 0; i < a.count; i++) {
      pos.push(a.getX(i), a.getY(i), a.getZ(i));
      norm.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}
export function create(ctx) {
  const { world, player: p, camera, bus, t, input } = ctx,
    touch = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const panel = document.createElement('div');
  panel.className = 'bus-ride';
  panel.setAttribute('role', 'status');
  const label = document.createElement('span');
  const sit = document.createElement('button');
  const leave = document.createElement('button');
  panel.append(label, sit, leave);
  ctx.hud.append(panel);
  const words = () => ({
    board: t('Instappen', 'Subir'),
    sit: t('Ga zitten', 'Sentarse'),
    stand: t('Opstaan', 'Pararse'),
    leave: t('Uitstappen', 'Bajar'),
    moving: t('De bus rijdt nog. Wacht tot de volgende halte.', 'El bus sigue en marcha. Espera la próxima parada.'),
    next: t('Volgende halte', 'Próxima parada'),
    doors: t('Deuren open', 'Puertas abiertas'),
    on: touch
      ? t('Je loopt in de bus van de ringweg. Tik op Ga zitten bij een zitplaats of op Uitstappen bij een halte.',
          'Estás en el bus de la vía circunvalar. Toca Sentarse junto a un asiento o Bajar en una parada.')
      : t('Je loopt in de bus van de ringweg. Loop door het gangpad, F om te gaan zitten, E om uit te stappen.',
          'Estás en el bus de la vía circunvalar. Camina por el pasillo, F para sentarte, E para bajar.'),
    seated: touch
      ? t('Je zit bij het raam. Tik op Opstaan of op Bajar bij een halte.', 'Estás sentado junto a la ventanilla. Toca Pararse o Bajar en una parada.')
      : t('Je zit bij het raam. F om op te staan, E om uit te stappen.', 'Estás sentado junto a la ventanilla. F para pararte, E para bajar.'),
    off: (name) => (name ? t(`Je stapt uit bij ${name}`, `Bajas en ${name}`) : t('Je stapt uit de bus', 'Bajas del bus')),
    lost: t('De bus is weg. Je staat weer op de weg.', 'El bus se fue. Estás de nuevo en la vía.'),
    estimated: t(' (geschat)', ' (estimada)'),
  });
  let ride = null,
    still = new Map(),
    lastPose = null;
  // Interior del bus: techo claro, paneles bajo las ventanas, suelo con pasillo, barandillas,
  // mamparo del conductor y la puerta abierta. Una sola malla de colores planos.
  const interior = new T.Mesh(
    merged([
      { x: 0, y: 2.6, z: -0.05, w: 1.9, h: 0.02, d: 6.5, color: 0xe6e0d4 },
      { x: -0.5, y: 2.585, z: -0.05, w: 0.16, h: 0.01, d: 5.6, color: 0xfff6d8 },
      { x: 0.5, y: 2.585, z: -0.05, w: 0.16, h: 0.01, d: 5.6, color: 0xfff6d8 },
      { x: 1.0, y: 0.93, z: -0.05, w: 0.03, h: 0.76, d: 6.5, color: 0xd8d1c2 },
      { x: -1.0, y: 0.93, z: -1.15, w: 0.03, h: 0.76, d: 4.3, color: 0xd8d1c2 },
      { x: -1.0, y: 0.93, z: 2.6, w: 0.03, h: 0.76, d: 1.2, color: 0xd8d1c2 },
      { x: 0, y: 0.56, z: 0, w: 1.98, h: 0.02, d: 6.6, color: 0x4b5057 },
      { x: 0, y: 0.575, z: -1.2, w: 0.66, h: 0.01, d: 4.4, color: 0x7b828a },
      { x: -0.33, y: 0.575, z: 1.5, w: 1.36, h: 0.01, d: 1.0, color: 0x7b828a },
      // Mamparo bajo junto al conductor, con pasamanos: no tapa la vista hacia el frente.
      { x: 0.36, y: 0.87, z: 2.0, w: 0.03, h: 0.6, d: 1.3, color: 0x246483 },
      { x: 0.36, y: 1.19, z: 2.0, w: 0.035, h: 0.035, d: 1.3, color: 0xc8ccd1 },
      { x: -0.44, y: 1.55, z: 1.05, w: 0.035, h: 2.0, d: 0.035, color: 0xc8ccd1 },
      { x: -0.44, y: 1.55, z: -1.6, w: 0.035, h: 2.0, d: 0.035, color: 0xc8ccd1 },
      { x: 0.44, y: 1.55, z: 0.95, w: 0.035, h: 2.0, d: 0.035, color: 0xc8ccd1 },
      { x: -1.045, y: 1.45, z: 1.5, w: 0.02, h: 1.8, d: 0.96, color: 0x1b2a30 },
      { x: -1.12, y: 0.42, z: 1.5, w: 0.16, h: 0.03, d: 0.96, color: 0x2b2f36 },
      { x: 0, y: 1.0, z: 3.38, w: 1.9, h: 0.9, d: 0.03, color: 0x246483 },
    ]),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  interior.visible = false;
  interior.name = 'bus:interior';
  ctx.scene.add(interior);
  const stop = (s) => (s.name || stopName(s, world.places) || 'Parada') + (s.estimated ? words().estimated : '');
  const actor = () => ride && ctx.dynamic.get(ride.id);
  const doors = (c) => (ctx.net.host ? c.dwell > 0 : (still.get(c.id) ?? 0) > 1);
  function countStill(dt) {
    const seen = new Set();
    for (const c of ctx.dynamic.values()) {
      if (c.kind !== 'bus') continue;
      seen.add(c.id);
      still.set(c.id, Math.hypot(c.vx ?? 0, c.vz ?? 0) < 0.3 ? (still.get(c.id) ?? 0) + dt : 0);
    }
    for (const id of still.keys()) if (!seen.has(id)) still.delete(id);
  }

  function atDoor() {
    if (ride || p.busy || p.mode !== 'voet') return null;
    for (const c of ctx.dynamic.values()) {
      if (c.kind !== 'bus' || !doors(c)) continue;
      const d = toWorld(c, DOOR);
      if (Math.hypot(d.x - p.x, d.z - p.z) < 3.6) return c;
    }
    return null;
  }
  function notify(text) {
    bus.emit('notify', { text });
  }
  function board() {
    const c = atDoor();
    if (!c) return false;
    ride = { id: 'life:v' + c.id, local: { x: DOOR.x + 0.55, z: DOOR.z }, seat: null, face: Math.PI / 2, orbit: 0, pitch: -0.06, speed: 0 };
    Object.assign(p, { busy: 'bus', mode: 'bus', vehicle: 'bus', speed: 0 });
    panel.classList.add('on');
    interior.visible = true;
    notify(words().on);
    return true;
  }
  function alight(force = false) {
    const c = actor();
    if (!force && c && !doors(c)) {
      notify(words().moving);
      return false;
    }
    const at = c ?? lastPose ?? p;
    const side = c ? toWorld(c, { x: DOOR.x - 1.1, z: DOOR.z }) : { x: at.x + 3, z: at.z, yaw: 0 };
    const space = ctx.drive.space;
    let pose = null;
    for (const [dx, dz] of [
      [0, 0],
      [0, 2],
      [0, -2],
      [2, 0],
      [-2, 0],
    ]) {
      const q = { x: side.x + dx, z: side.z + dz, yaw: side.yaw ?? 0, vehicle: 'voet' };
      if (space.free(q)) {
        pose = q;
        break;
      }
    }
    const name = c?.stop ? stop(c.stop) : '';
    ride = null;
    panel.classList.remove('on');
    interior.visible = false;
    Object.assign(p, { busy: false, mode: 'voet', vehicle: 'voet', speed: 0 });
    bus.emit('teleport', pose ?? space.nearest(p));
    notify(c ? words().off(name || (lastPose?.stop ? stop(lastPose.stop) : '')) : words().lost);
    return true;
  }
  function toggleSeat() {
    if (!ride) return;
    if (ride.seat) {
      ride.local = { x: Math.sign(ride.seat.x) * 0.2, z: ride.seat.z };
      ride.seat = null;
      ride.orbit = 0;
      return;
    }
    const s = nearestSeat(ride.local);
    if (!s) return;
    ride.seat = s;
    ride.local = { x: s.x, z: s.z };
    ride.face = 0;
    // La vista empieza hacia la ventanilla de su lado; se puede girar libremente.
    ride.orbit = Math.sign(s.x) * SEAT_LOOK;
    ride.pitch = -0.06;
    notify(words().seated);
  }
  // F (sentarse o pararse) y E (bajar) llegan por ctx.input: teclado, botones táctiles y mando.
  sit.onclick = toggleSeat;
  leave.onclick = () => alight();

  function update(dt) {
    countStill(dt);
    if (!ride) return;
    const c = actor();
    if (!c) return alight(true);
    lastPose = { x: c.x, z: c.z, stop: c.stop };
    if (input.action) toggleSeat();
    if (input.enter) alight();
    if (!ride) return;
    ride.orbit -= input.lookX;
    ride.pitch = Math.max(-0.9, Math.min(0.9, ride.pitch + input.lookY));
    const front = toWorld(c, { x: 0, z: 0 }).yaw;
    const yaw = front + ride.orbit;
    let moving = false;
    if (ride.seat) {
      if (Math.max(input.throttle, input.brake, Math.abs(input.steer)) > 0.5) toggleSeat();
    } else {
      const f = heading(yaw);
      const throttle = input.throttle - input.brake;
      const vx = f.x * throttle - f.z * input.steer;
      const vz = f.z * throttle + f.x * input.steer;
      const run = Math.hypot(vx, vz);
      if (run > 0.05) {
        const step = (1.3 * dt * Math.min(1, run)) / run;
        // En el marco del bus: z hacia el frente, x hacia la izquierda.
        const next = walk(ride.local, (vx * c.dz - vz * c.dx) * step, (vx * c.dx + vz * c.dz) * step);
        moving = Math.hypot(next.x - ride.local.x, next.z - ride.local.z) > 1e-4;
        ride.local = next;
        if (moving) ride.face = Math.atan2(vx * c.dz - vz * c.dx, vx * c.dx + vz * c.dz);
      }
    }
    ride.speed += ((moving ? 1.3 : 0) - ride.speed) * Math.min(1, dt * 10);
    const base = world.height(c.x, c.z) + 0.15;
    const pose = toWorld(c, ride.local, ride.face);
    Object.assign(p, pose, { y: base + (ride.seat ? ride.seat.y - HIP : FLOOR), speed: ride.speed });
    const eye = toWorld(c, ride.seat ? { x: ride.local.x + Math.sign(ride.seat.x) * SEAT_LEAN, z: ride.local.z } : ride.local);
    camera.position.set(eye.x, base + (ride.seat ? SIT_EYE : STAND_EYE), eye.z);
    const look = heading(yaw);
    camera.lookAt(
      camera.position.x + look.x * Math.cos(ride.pitch),
      camera.position.y + Math.sin(ride.pitch),
      camera.position.z + look.z * Math.cos(ride.pitch),
    );
    // En primera persona no se dibuja el propio cuerpo: la cámara está en la cabeza.
    interior.position.set(c.x, base, c.z);
    interior.rotation.set(0, Math.atan2(c.dx, c.dz), 0);
    const open = doors(c);
    const next = ctx.life?.next?.(c);
    const w = words();
    label.textContent = open ? w.doors : next ? `${w.next}: ${stop(next.stop)} · ${Math.round(next.d)} m` : '';
    sit.textContent = ride.seat ? w.stand : w.sit;
    sit.hidden = !ride.seat && !nearestSeat(ride.local);
    leave.textContent = w.leave;
    leave.hidden = !open;
    sit.title = 'F';
    leave.title = 'E';
  }
  update(0);
  return {
    update,
    canBoard: () => !!atDoor(),
    board,
    alight,
    get riding() {
      return !!ride;
    },
    ...(ctx.test ? { state: () => (ride && { ...ride, pose: lastPose }), door: (c) => toWorld(c, DOOR) } : {}),
  };
}
