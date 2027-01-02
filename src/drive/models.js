import { oscuridad } from '../noche.js';
import * as T from 'three';
import { people, PLAYER } from '../models/people.js';
import { vehicles } from '../models/vehicles.js';
import { clamp } from './physics.js';
import { shirtColor } from '../interiors/plaza.js';

// Hoogte van de heup boven de oorsprong van een zittend mens.
const HIP = { ride: .53, drive: .47 };
const nose = { scooter: .7, motor: .75, golfkar: 1.3, auto: 2.05, taxi: 2.05, suv: 2, pickup: 2, 'golfkar-lang': 1.85 };

export function models(ctx) {
  const { scene, player: p, clock } = ctx;
  const origen = ctx.origen ?? { x: 0, z: 0 };
  const fleet = vehicles(ctx, 1), root = new T.Group();
  scene.add(root);
  // Quien se cae queda tumbado boca arriba junto a la moto, fuera de ella.
  const body = new T.Object3D(), back = new T.Quaternion(), side = new T.Vector3(1, 0, 0);
  let items, shirt;
  let avatar, lean = 0, fase = 0;
  // En el continente el avatar ya llega en coordenadas del origen visual.
  // No compararlo con una cámara en metros nacionales: quedaría siempre fuera.
  people(ctx.origen ? {scene, quality:ctx.quality, gfx:ctx.gfx} : ctx, 2).then(value => { avatar = value; });
  const beam = new T.SpotLight(0xffecc3, 0, 66, .43, .84, .87);
  root.add(beam, beam.target);
  function align({ x, y, z, yaw }) {
    const u = Math.sin(yaw), v = Math.cos(yaw);
    root.position.set(x - origen.x, y, z - origen.z);
    const slope = (a, b) => Math.atan((ctx.drive.space.ground(x + a, z + b) - ctx.drive.space.ground(x - a, z - b)) / 2);
    root.rotation.set(-slope(u, v), yaw, slope(v, -u), 'YXZ');
  }
  const draw = (dt, parked, first, jugador = p, interior = false) => {
    const p = jugador;
    const walk = p.mode === 'voet', car = walk ? parked : p;
    if (walk && !first) {
      const speed = Math.abs(p.speed);
      if (items!==ctx.inventory?.items) {
        items=ctx.inventory?.items;
        shirt=shirtColor(items??[]);
      }
      if (p.bici) fase += dt * speed * 1.4;
      avatar?.add({ x: p.x - origen.x, y: p.y + (p.bici ? .34 : 0), z: p.z - origen.z, yaw: p.yaw + Math.PI, speed: p.speed, look: PLAYER, shirt,
        pedal: p.bici ? fase : undefined, clip: p.fall > 0 ? 'fall' : ctx.input.horn && !p.bici && !p.sentado ? 'wave' : p.sentado ? 'sit' : p.bici ? 'ride' : speed > 2.6 ? 'run' : speed > .03 ? 'walk' : 'idle' });
    }
    beam.intensity = 0;
    root.visible = !!car;
    if (car) {
      const kind = car.vehicle, seat = fleet.seats(kind)[0], bike = seat.clip === 'ride';
      const dark = walk ? 0 : oscuridad(clock.hours);
      // Na een val kantelt de fiets langzaam en ligt de berijder op de grond.
      const falling = !walk && p.fall > 0;
      lean += ((falling ? 1 : 0) - lean) * Math.min(1, dt * 6);
      align(car);
      if (bike) root.rotation.z -= clamp(car.speed ** 2 * Math.tan(car.steer) / 16, -.54, .54);
      if (falling) {
        body.position.set(.35, .14 * lean, 0).applyQuaternion(root.quaternion).add(root.position);
        body.quaternion.copy(root.quaternion).multiply(back.setFromAxisAngle(side, Math.PI / 2 * lean));
        root.translateX(-.6 * lean);
        root.position.y += .22 * lean;
      }
      root.rotation.z += 1.38 * lean;
      if (p.passenger && !interior) {
        const guest = fleet.seats(kind)[1];
        avatar?.add({ x:-seat.x, y:seat.y-HIP[seat.clip]-(kind === 'taxi' ? .07 : 0), z:-seat.z, yaw:Math.PI, look:28, clip:seat.clip, parent:root });
        if (!first) avatar?.add({ x:-guest.x, y:guest.y-(bike?HIP.ride:.49), z:-guest.z, yaw:Math.PI, look:PLAYER, clip:guest.clip, parent:root });
      } else if (!walk && !first) {
        const helmet = bike && !!ctx.helmet;
        avatar?.add(falling
          ? { x: 0, y: 0, z: 0, yaw: Math.PI, look: PLAYER, helmet, clip: 'idle', lying: true, parent: body }
          : { x: -seat.x, y: seat.y - HIP[seat.clip], z: -seat.z, yaw: Math.PI, look: PLAYER, helmet,
            clip: seat.clip, parent: root });
      }
      if (!interior) fleet.add({ kind, player: true, x: root.position.x, y: root.position.y, z: root.position.z, yaw: car.yaw + Math.PI,
        pitch: -root.rotation.x, roll: -root.rotation.z, speed: car.speed, steer: car.steer,
        brake: !walk && ctx.input?.brake > 0, night: dark });
      beam.position.set(0, .78, -nose[kind] - .12);
      beam.target.position.set(0, 0, -12);
      beam.intensity = 405 * dark;
      beam.visible = true;
    }
    avatar?.flush(dt);
    fleet.flush(dt);
  };
  draw.clear = () => avatar?.flush(0);
  return draw;
}
