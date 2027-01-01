import { clamp } from './physics.js';

// Hoeveel de camera moet stijgen om over dit voertuig heen te kijken; over mensen en tweewielers kijkt hij al heen.
const rise = { bus: .42, golfkar: .16, auto: .1, taxi: .1 };

export function follow({ THREE, camera, gfx, player: p, input, dynamic }, space) {
  const desired = new THREE.Vector3(), anchor = new THREE.Vector3();
  let first = false, orbit = 0, pitch = 0, hold = 0, distance = 0, lift = 0, goal = 0, zoom = 0;
  let shorten = 0;
  // Proyectar la carrocería completa, incluso cuando cruza en diagonal.
  function blocked(x, z, u, v, reach) {
    let most = 0, cut = 0;
    for (const o of dynamic?.values() ?? []) {
      if (!rise[o.kind]) continue;
      const a = (o.x - x) * u + (o.z - z) * v, b = (o.x - x) * v - (o.z - z) * u;
      const along = Math.abs((o.dx ?? u)*u + (o.dz ?? v)*v);
      const front = a - o.r - (o.end || 0)*along;
      const side = Math.abs(b) - o.r - (o.end || 0)*Math.sqrt(Math.max(0,1-along**2));
      if (a <= 1 || front > reach || side >= 1.4) continue;
      const weight = clamp(1.4-side,0,1)*clamp((reach-front)/1.6,0,1);
      const bus = o.kind === 'bus';
      most = Math.max(most, weight*(o.end ? (bus ? .73 : .24) : rise[o.kind]));
      if (o.end) cut = Math.max(cut, weight*(reach-Math.max(bus ? 5 : 4.75,front-.3)));
    }
    return {most,cut};
  }
  return (dt, jugador = p) => {
    const p = jugador;
    if (input.zoom) {
      // Uitzoomen vanuit de cabine brengt je weer naar buiten.
      if (first && input.zoom > 0) { first = false; goal = zoom = 0; }
      else if (!first) goal = clamp(goal + input.zoom, -.5, 3.4);
    }
    zoom += (goal - zoom) * (1 - Math.exp(-dt * 9));
    if (input.camera) { first = !first; orbit = pitch = distance = 0; }
    const normal = gfx?.depth === 'gewoon';
    const near = normal && !first ? .4 : .08, far = normal ? 16000 : 30000;
    if (camera.near !== near || camera.far !== far) {
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    if (input.lookX || input.lookY) {
      orbit -= input.lookX;
      pitch = clamp(pitch + input.lookY, -.39, .88);
      hold = 1.4;
    } else if ((hold -= dt) < 0 && !p.passenger && Math.abs(p.speed) > .5) {
      orbit *= Math.exp(-dt * 3);
      pitch *= Math.exp(-dt * 3);
    }
    const { x, y, z, yaw, vehicle } = p;
    const theta = yaw + orbit, walk = vehicle === 'voet';
    const u = Math.sin(theta), v = Math.cos(theta);
    if (first) {
      const eye = { voet: 1.62, golfkar: 1.36, scooter: 1.51, motor: 1.51, auto: 1.26, taxi: 1.26, suv: 1.36, pickup: 1.36, 'golfkar-lang': 1.36 }[vehicle];
      const seat = p.passenger && ['scooter','motor'].includes(vehicle) ? 0 : p.passenger ? .39 : vehicle.startsWith('golfkar') ? -.31 : ['auto', 'taxi', 'pickup', 'suv'].includes(vehicle) ? -.39 : 0;
      camera.position.set(x + seat * Math.cos(yaw), y + eye, z - seat * Math.sin(yaw));
      const grade = space.ground(x - u, z - v) - space.ground(x, z);
      camera.lookAt(camera.position.x - u, y + eye + grade - Math.tan(.13 + pitch), camera.position.z - v);
      distance = 0;
      return first;
    }
    const narrow = camera.aspect < .8;
    const reach = (walk ? 4.2 : ['motor', 'scooter'].includes(vehicle) ? 5.8 : 7.1) * (narrow ? 1.2 : 1) * Math.exp(zoom);
    // Ver weg kijkt de camera over de daken heen, dus dan tellen muren niet mee.
    const high = clamp((zoom - .35) / 1.1, 0, 1);
    const {most,cut} = blocked(x,z,u,v,reach);
    const blend = distance ? 1-Math.exp(-dt*(most<lift ? 3 : 5)) : 1;
    lift += (most*(1-high)-lift)*blend;
    shorten += (Math.max(0,cut)*(1-high)-shorten)*blend;
    const angle = Math.min(1.3, .285 + pitch + lift + .62 * high);
    anchor.set(x, y + (walk ? 1.24 : 1), z);
    desired.set(u * Math.cos(angle), Math.sin(angle), v * Math.cos(angle)).multiplyScalar(Math.max(1,reach-shorten)).add(anchor);
    if (distance && camera.position.distanceToSquared(desired) < Math.max(225, reach * reach)) {
      desired.lerp(camera.position, Math.exp(-dt * 10));
    }
    desired.sub(anchor);
    const length = desired.length();
    desired.normalize();
    // Controleer ook ná demping, anders snijdt de camera bij bochten door een hoek.
    distance = length;
    const stride = high ? .5 : .14;
    for (let s = .14; s <= length + .14; s += stride) {
      const a = x + desired.x * s, b = z + desired.z * s;
      if (anchor.y + desired.y * s < space.ground(a, b) + .35 || (!high && space.wall(a, b, .24))) {
        distance = Math.max(.04, s - .15);
        break;
      }
    }
    camera.position.copy(anchor).addScaledVector(desired, distance);
    anchor.y += (narrow ? (p.passenger ? .035 : .078) : .12) * distance;
    camera.lookAt(anchor);
    return first;
  };
}