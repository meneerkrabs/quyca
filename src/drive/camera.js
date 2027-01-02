import { clamp } from './physics.js';

// Hoeveel de camera moet stijgen om over dit voertuig heen te kijken; over mensen en tweewielers kijkt hij al heen.
const rise = { bus: .42, golfkar: .16, auto: .1, taxi: .1 };

export function preferencia(almacen, clave) {
  try { return almacen.getItem(clave) === 'cabina'; } catch { return false; }
}

export function follow({ THREE, camera, gfx, player: p, input, dynamic, test }, space) {
  const clave = test ? 'quyca.test.vista' : 'quyca.vista';
  let almacen;
  try { almacen = globalThis.localStorage; } catch {}
  const desired = new THREE.Vector3(), anchor = new THREE.Vector3();
  let first = preferencia(almacen, clave), orbit = 0, pitch = 0, hold = 0, distance = 0, lift = 0, goal = 0, zoom = 0;
  let shorten = 0, ultimoAngulo, ultimoX, ultimoZ;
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
    // Un salto de lugar empieza de nuevo; no debe recuperar poco a poco el brazo anterior.
    if (Math.hypot(p.x - ultimoX, p.z - ultimoZ) > 2 + 2 * Math.abs(p.speed) * dt) {
      distance = 0;
      ultimoAngulo = undefined;
    }
    ultimoX = p.x;
    ultimoZ = p.z;
    const anterior = first;
    if (input.zoom) {
      // Uitzoomen vanuit de cabine brengt je weer naar buiten.
      if (first && input.zoom > 0) { first = false; goal = zoom = 0; }
      else if (!first) goal = clamp(goal + input.zoom, -.5, 3.4);
    }
    zoom += (goal - zoom) * (1 - Math.exp(-dt * 9));
    if (input.camera) { first = !first; orbit = pitch = distance = 0; }
    if (first !== anterior) {
      try { almacen.setItem(clave,first ? 'cabina' : 'exterior'); } catch {}
    }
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
    // Mantener el brazo horizontal: una rasante alta no es una pared.
    const largo = Math.max(.001, Math.hypot(desired.x, desired.z));
    const ux = desired.x / largo, uz = desired.z / largo;
    const paso = high ? .5 : .12;
    // Proyectar el giro, no engordar todas las paredes de una calle estrecha.
    const cambio = theta - (ultimoAngulo ?? theta);
    ultimoAngulo = theta;
    const giro = clamp(Math.atan2(Math.sin(cambio), Math.cos(cambio)) * .16 / Math.max(.001, dt), -.55, .55);
    const anticipar = !high && Math.abs(giro) > .002;
    const futuroX = Math.sin(theta + giro), futuroZ = Math.cos(theta + giro);
    let limite = largo, aviso = largo, pendiente = desired.y / largo;
    for (let s = paso; s < largo + paso; s += paso) {
      const d = Math.min(s, largo), a = x + ux * d, b = z + uz * d;
      if (!high && space.wall(a, b, .24)) {
        limite = Math.max(.04, d - paso);
        break;
      }
      if (anticipar && aviso === largo && space.wall(x + futuroX*d, z + futuroZ*d, .24))
        aviso = Math.max(.25, d - paso);
      // Junto al eje puede cambiar la vía elegida. No extrapolar un bordillo
      // de pocos centímetros a toda la longitud del brazo.
      const suelo = space.ground(a, b);
      if (!high && suelo > anchor.y + 3 && suelo > anchor.y + pendiente * d) {
        limite = Math.max(.04, d - paso);
        break;
      }
      if (Number.isFinite(suelo)) pendiente = Math.max(pendiente, (suelo + .35 - anchor.y) / Math.max(1.6, d));
    }
    const margen = Math.min(.24, 14 * dt);
    distance = distance && !high ? Math.min(limite, Math.max(distance - margen, Math.min(aviso, distance + margen))) : limite;
    // El brazo amortiguado puede no coincidir con el rumbo solicitado. Mantener
    // la lente fuera de la caja aun en el primer cuadro y en una subida.
    let altura = anchor.y + distance * pendiente;
    for (const o of dynamic?.values() ?? []) {
      if (!o.modelo || !Number.isFinite(o.y) || Math.abs(o.y-y)>5) continue;
      const largo = o.end + o.r, ancho = o.r;
      const a = (o.x-x)*ux+(o.z-z)*uz, b = (o.x-x)*uz-(o.z-z)*ux;
      const cos = Math.abs(o.dx*ux+o.dz*uz), sin = Math.abs(o.dx*uz-o.dz*ux);
      const frente = a-largo*cos-ancho*sin, lado = Math.abs(b)-ancho*cos-largo*sin;
      if (a<=0 || frente>distance+1 || lado>1) continue;
      const techo = o.y + (o.kind==='bus'?4.1:2.65);
      altura = Math.max(altura, altura + (techo-altura)*clamp(2-2*lado,0,1)*clamp(2+2*(distance-frente),0,1));
    }
    // Con el brazo recogido, la pendiente limitada no basta para salvar un talud cercano.
    if (!high && distance < 1.6) for (let s = paso; s < distance + paso; s += paso) {
      const d = Math.min(s, distance), suelo = space.ground(x + ux * d, z + uz * d);
      if (Number.isFinite(suelo)) altura = Math.max(altura, suelo + .35);
    }
    camera.position.set(x + ux * distance, altura, z + uz * distance);
    anchor.y += (narrow ? (p.passenger ? .035 : .078) : .12) * distance;
    camera.lookAt(anchor);
    return first;
  };
}
