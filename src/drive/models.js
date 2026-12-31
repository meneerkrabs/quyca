import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, profiles } from './physics.js';

const rubber = 0x14202c, seat = 0x253846, cream = 0xffefd2, metal = 0x9baab2;
const skin = 0x955533, shirt = 0x11afa3, glass = 0x316478;

// Eén gekleurde geometrie per bewegend deel, lokale voorkant op -Z.
function parts(parent, material) {
  const list = [];
  function add(g, color, x, y, z, tilt) {
    const rgb = new T.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    list.push(g.rotateX(tilt).translate(x, y, z));
  }
  return {
    box: (c, x, y, z, w, h, d, a = 0) => add(new T.BoxGeometry(w, h, d), c, x, y, z, a),
    disc: (c, x, r, w) => add(new T.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2), c, x, 0, 0, 0),
    finish(x = 0, y = 0, z = 0) {
      const mesh = new T.Mesh(mergeGeometries(list), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    },
  };
}
function person(parent, material, walk, bike) {
  const group = new T.Group();
  parent.add(group);
  const body = parts(group, material), box = body.box;
  box(shirt, 0, .28, 0, .43, .53, .26);
  box(skin, 0, .71, -.02, .26, .31, .26);
  box(bike ? cream : rubber, 0, .85, 0, .31, .17, .31);
  box(bike ? glass : rubber, 0, .75, -.156, .29, .075, .03);
  const legs = [];
  for (const s of [-1, 1]) {
    box(skin, s * .24, walk ? .18 : .38, walk ? 0 : -.23, .1, .52, .12, walk ? 0 : 1.34);
    box(shirt, s * .24, .43, -.04, .14, .19, .19);
    const leg = parts(group, material);
    if (walk) {
      leg.box(seat, 0, -.37, 0, .17, .77, .19);
      leg.box(cream, 0, -.79, -.05, .18, .12, .28);
    } else {
      leg.box(seat, 0, .02, -.18, .16, .17, .46);
      leg.box(seat, 0, -.16, -.35, .15, .4, .16);
      leg.box(rubber, 0, -.38, -.39, .16, .1, .26);
    }
    legs.push(leg.finish(s * (bike ? .21 : .11)));
  }
  body.finish();
  return { group, legs };
}

function vehicle(type, material, luminous) {
  const root = new T.Group(), body = parts(root, material), box = body.box;
  const bike = type === 'motor' || type === 'scooter', cart = type === 'golfkar';
  const paint = { golfkar: 0xe95727, taxi: 0xffbf18, auto: 0x2084ad, motor: 0xd53926, scooter: 0x4ccfb7 }[type];
  const base = profiles[type].wheelbase, wheels = [];
  const radius = cart ? .29 : type === 'scooter' ? .23 : .32;
  const width = cart ? 1.37 : bike ? .43 : 1.81;
  const nose = cart ? 1.29 : bike ? base / 2 : 2.02;
  for (const side of bike ? [0] : [-1, 1]) {
    for (const end of [-1, 1]) {
      const axle = new T.Group(), tyre = parts(axle, material);
      axle.position.set(side * (width / 2 - .015), radius, end * base / 2);
      root.add(axle);
      tyre.disc(rubber, 0, radius, .19);
      tyre.disc(metal, 0, radius * .64, .2);
      tyre.disc(seat, 0, radius * .48, .21);
      for (let i = 0; i < 3; i++) tyre.box(cream, 0, 0, 0, .22, radius, .033, i * Math.PI / 3);
      wheels.push({ axle, wheel: tyre.finish(), front: end === -1 });
    }
  }
  const driver = person(root, material, false, bike);
  driver.group.position.set(cart ? -.31 : bike ? 0 : -.39, cart ? .69 : bike ? .79 : .56, bike ? .08 : .13);
  const handle = parts(root, material);
  let steering;
  if (bike) {
    handle.box(rubber, 0, 0, 0, .79, .06, .08);
    handle.box(metal, 0, .035, 0, .22, .04, .09);
    steering = handle.finish(0, 1.15, -.39);
    box(seat, 0, .43, 0, .31, .19, 1.02);
    box(paint, 0, .59, .28, .4, .22, .89, -.16);
    box(rubber, 0, .74, .24, .39, .11, .74, -.08);
    box(paint, 0, .84, -.45, .38, .61, .24, .26);
    box(metal, 0, .66, -.56, .11, .75, .1, .35);
    box(metal, .24, .37, .5, .12, .14, .64, -.18);
    box(0xff3322, 0, .67, .74, .26, .1, .05);
    if (type === 'motor') box(paint, 0, .81, -.23, .41, .28, .48, .24);
  } else {
    box(rubber, 0, .32, 0, width - .18, .18, 2 * nose);
    box(paint, 0, .6, .84 * nose, width, .48, .32 * nose);
    box(paint, 0, .58, -.79 * nose, width, .46, .42 * nose);
    box(cream, 0, .55, nose + .016, .42, .15, .04);
    box(seat, 0, .41, nose, width, .105, .14);
    box(metal, 0, .42, nose + .073, width * .54, .04, .015);
    for (const s of [-1, 1]) box(rubber, s * .127, .56, nose + .039, .025, .076, .012);
    box(seat, 0, .36, -nose, width, .12, .14);
    box(rubber, 0, .71, -.6, width - .12, .21, .25);
    handle.box(seat, 0, 0, 0, .39, .045, .045);
    handle.box(metal, 0, -.08, 0, .045, .18, .035);
    for (const s of [-1, 1]) {
      handle.box(rubber, s * .18, 0, 0, .05, .29, .05);
      handle.box(rubber, 0, s * .15, 0, .36, .05, .05);
    }
    steering = handle.finish(driver.group.position.x, driver.group.position.y + .34, -.37);
    steering.rotation.x = -.46;
    for (const s of [-1, 1]) {
      box(0xd32625, s * width * .37, .65, nose, .25, .16, .06);
      box(0xffb737, s * width * .37, .76, nose, .25, .05, .06);
      box(seat, s * width * .52, 1.04, -.61, .2, .13, .1);
      if (cart) {
        for (const end of [-1, 1]) box(seat, s * .61, 1.25, end * .74, .05, 1.18, .055, -end * .15);
        box(cream, s * .31, .62, .15, .59, .14, .52);
        box(cream, s * .31, .88, .41, .57, .46, .12, .12);
        box(paint, s * .64, .42, 0, .09, .1, 1.32);
      } else {
        box(paint, s * .83, .63, 0, .15, .58, 2.6);
        box(glass, s * .775, 1.16, .12, .055, .53, 1.84);
        box(paint, s * .78, 1.18, 0, .08, .56, .09);
        box(paint, s * .76, 1.18, -.86, .1, .77, .11, .71);
      }
    }
    if (cart) {
      box(cream, 0, 1.83, .01, 1.54, .085, 2.02);
      box(0xfab735, 0, 1.78, .01, 1.52, .045, 2);
      box(seat, 0, .83, 1.04, 1.18, .08, .38);
      box(seat, 0, .92, .81, 1.21, .12, .08);
    } else {
      box(paint, 0, 1.48, .1, 1.64, .12, 1.76);
      box(glass, 0, 1.15, 1.13, 1.55, .7, .08, -.61);
      box(paint, 0, .85, -1.52, 1.79, .1, .97, -.06);
      box(paint, 0, .84, 1.65, 1.79, .1, .73);
      if (type === 'taxi') {
        box(cream, 0, 1.64, 0, .66, .21, .22);
        for (let i = -2; i <= 2; i++) box(rubber, i * .12, 1.64, .115, .065, .07, .01);
      }
    }
  }
  const lamps = parts(root, luminous);
  for (const s of bike ? [0] : [-1, 1]) lamps.box(cream, s * width * .35, bike ? .98 : .66, -nose, .24, .14, .08);
  lamps.finish(); body.finish();
  const shadow = new T.Mesh(new T.CircleGeometry(1, 18), new T.MeshBasicMaterial({
    color: 0x091b26, transparent: true, opacity: .32, depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(width * .63, nose * 1.14, 1);
  shadow.position.y = .032;
  root.add(shadow);
  return { root, driver, wheels, radius, bike, nose, steering };
}

export function models({ scene, player: p, clock, world }) {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  const luminous = new T.MeshLambertMaterial({ vertexColors: true });
  const fleet = new Map();
  const walker = person(scene, material, true, false);
  walker.group.visible = false;
  const beam = new T.SpotLight(0xffecc3, 120, 31, .53, .6, 1.3);
  let current, stride = 0;
  function align(obj, pos) {
    const { x, y, z, yaw } = pos, u = Math.sin(yaw), v = Math.cos(yaw);
    obj.position.set(x, y, z);
    const slope = (a, b) => Math.atan((world.height(x + a, z + b) - world.height(x - a, z - b)) / 2);
    obj.rotation.set(-slope(u, v), yaw, slope(v, -u), 'YXZ');
  }
  return (dt, parked, first) => {
    const walk = p.mode === 'voet', car = walk ? parked : p;
    walker.group.visible = walk && !first;
    if (walk) {
      walker.group.position.set(p.x, p.y + .85, p.z);
      walker.group.rotation.y = p.yaw;
      stride += dt * p.speed * 4;
      walker.legs[0].rotation.x = Math.sin(stride) * Math.min(.7, Math.abs(p.speed) * .24);
      walker.legs[1].rotation.x = -walker.legs[0].rotation.x;
    }
    if (current) current.root.visible = false;
    if (!car) return;
    const type = car.vehicle;
    if (!fleet.has(type)) {
      const model = vehicle(type, material, luminous);
      fleet.set(type, model);
      scene.add(model.root);
    }
    current = fleet.get(type);
    const { root, driver, wheels, radius, bike, nose, steering } = current;
    if (bike) steering.rotation.y = -car.steer;
    else steering.rotation.z = -car.steer * 3;
    root.visible = true;
    driver.group.visible = !first && !walk;
    align(root, car);
    if (bike) root.rotation.z -= clamp(car.speed ** 2 * Math.tan(car.steer) / 16, -.54, .54);
    for (const { axle, wheel, front } of wheels) {
      if (front) axle.rotation.y = -car.steer;
      wheel.rotation.x -= dt * car.speed / radius;
    }
    const dark = !walk && (clock.hours >= 18 || clock.hours < 6);
    luminous.emissive.setHex(dark ? 0xffedc0 : 0);
    if (beam.parent !== root) {
      root.add(beam, beam.target);
      beam.position.set(0, .78, -nose - .12);
      beam.target.position.set(0, 0, -12);
    }
    beam.visible = dark;
  };
}
