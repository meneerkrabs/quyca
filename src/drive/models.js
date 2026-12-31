import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vehicles } from '../models/vehicles.js';
import { clamp } from './physics.js';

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

function vehicle(type, material, fleet) {
  const root = new T.Group(), seat = fleet.seats(type)[0];
  const bike = seat.clip === 'ride', driver = person(root, material, false, bike);
  driver.group.position.set(-seat.x, seat.y, -seat.z);
  if (!bike && type !== 'golfkar') driver.group.scale.y = .92;
  return { root, driver, bike };
}

export function models(ctx) {
  const { scene, player: p, clock, world } = ctx;
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  const vehiclesView = vehicles(ctx, 1);
  const fleet = new Map();
  const walker = person(scene, material, true, false);
  walker.group.visible = false;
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
    if (!car) return vehiclesView.flush(dt);
    const type = car.vehicle;
    if (!fleet.has(type)) {
      const model = vehicle(type, material, vehiclesView);
      fleet.set(type, model);
      scene.add(model.root);
    }
    current = fleet.get(type);
    const { root, driver, bike } = current;
    root.visible = true;
    driver.group.visible = !first && !walk;
    align(root, car);
    if (bike) root.rotation.z -= clamp(car.speed ** 2 * Math.tan(car.steer) / 16, -.54, .54);
    vehiclesView.add({ kind: type, player: true, x: car.x, y: car.y, z: car.z,
      yaw: car.yaw + Math.PI, pitch: -root.rotation.x, roll: -root.rotation.z,
      speed: car.speed, steer: car.steer, brake: !walk && ctx.input?.brake > 0,
      night: !walk && (clock.hours >= 18 || clock.hours < 6) });
    vehiclesView.flush(dt);
  };
}
