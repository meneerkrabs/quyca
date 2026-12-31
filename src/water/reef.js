import * as T from 'three';
import { mesh, sculpt, dispose } from './shapes.js';
import { clamp } from './model.js';
const { sin, cos } = Math;
function creature(kind) {
  const [body, fin, length, height, width] = {
    parrot: [0x12cbb7, 0xff6077, 0.43, 0.21, 0.12],
    angel: [0x15439b, 0xffcf29, 0.31, 0.29, 0.095],
    barracuda: [0xabdfef, 0x375c74, 0.76, 0.09, 0.1],
    ray: [0x5c7578, 0x789691, 0.53, 0.08, 0.83],
    turtle: [0x557633, 0x97a843, 0.53, 0.22, 0.4],
    shark: [0x867e73, 0x635e59, 1.23, 0.22, 0.27],
    eel: [0x70983d, 0xd6e772, 0.63, 0.12, 0.09],
    lion: [0xcc4022, 0xffc089, 0.27, 0.14, 0.12],
    school: [0xf7ca34, 0xff8928, 0.21, 0.095, 0.068],
  }[kind];
  return sculpt((add) => {
    add('r', body, 0, 0, 0, length, height, width);
    if (kind === 'turtle') {
      add('r', fin, 0.57, 0.01, 0, 0.17, 0.115, 0.115);
      for (let i = -1; i <= 1; i++) add('r', 0x958438, 0.23 * i, 0.18 - 0.04 * Math.abs(i), 0, 0.13, 0.045, 0.15);
    } else if (kind === 'ray' || kind === 'eel')
      add('s', body, -length * 1.55, 0, 0, 0.04, length * 1.6, 0.04, 1.57);
    else {
      add('o', fin, -length * 1.12, 0, 0, length * 0.32, height * 1.12, 0.037);
      add('s', fin, -0.05, height, 0, length * 0.23, height, 0.04, 0.42);
    }
    for (const side of [-1, 1]) {
      add(
        'o',
        fin,
        length * 0.16,
        0,
        width * side,
        length * 0.29,
        0.038,
        width * 0.88,
        0,
        side * 0.35,
        side * 0.5,
      );
      add(
        'o',
        0x07192c,
        length * (kind === 'turtle' ? 1.21 : 0.63),
        height * 0.19,
        width * side * (kind === 'turtle' ? 0.22 : 0.62),
        0.026,
        0.026,
        0.026,
      );
    }
    if (['angel', 'parrot', 'lion', 'barracuda'].includes(kind))
      for (let i = -2; i <= 2; i++) {
        add(
          'o',
          i % 2 ? fin : 0xfffbc7,
          i * length * 0.22,
          0,
          0,
          length * 0.063,
          height * (1 - Math.abs(i) * 0.08),
          width * 1.02,
          0.12,
        );
        if (kind === 'lion') add('s', fin, i * 0.07, 0.15, 0, 0.022, 0.35, 0.022, -i * 0.4);
      }
  });
}
function hulk() {
  return mesh((add) => {
    for (let i = 0; i < 15; i++) {
      const x = i - 7,
        w = 4 - 0.12 * Math.max(0, i - 9) ** 2;
      add('b', 0x394951, x, 0.45, 0, 0.99, 1.1, w);
      add('b', 0x9d5235, x, 1, 0, 0.96, 0.15, w);
      for (const s of [-1, 1]) {
        add('b', i % 3 ? 0x974937 : 0x704639, x, 1, (s * w) / 2, 0.93, 1.7, 0.12, 0, s * 0.15);
        add('t', 0x182f3b, x, 1.35, s * (w / 2 + 0.18), 0.2, 0.12, 0.2, 0, 1.57);
        add('b', 0x969467, x, 2, (s * w) / 2, 0.06, 1, 0.07);
      }
    }
    add('b', 0x877e5b, -2, 2, 0, 4, 2, 3);
    add('b', 0xb39768, -2, 3.8, 0, 3, 1.6, 2.8);
    for (let x = -3; x <= -1; x++) add('b', 0x152f35, x, 4, 1.43, 0.77, 0.64, 0.09);
    add('b', 0x553837, -2, 4.62, 0, 3.5, 0.18, 3.2);
    add('t', 0x783d29, -4, 3.8, 0, 0.52, 3, 0.52, 0.16);
    add('b', 0x814831, 2, 4, 0, 0.17, 7, 0.18, 0.13);
    add('b', 0x665845, 1.7, 6, 0, 3, 0.17, 0.18, 0.12);
  });
}
export function reef(ctx, site, sea, origin, night) {
  const { scene, camera } = ctx,
    root = new T.Group(),
    old = { bg: scene.background, fog: scene.fog, mask: camera.layers.mask };
  let seed = 172;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { type, bottom } = site,
    floor = (x, z) => -bottom(x + origin.x, z + origin.z);
  root.position.set(origin.x, 0, origin.z);
  scene.add(root);
  const blue = new T.Color(),
    fog = new T.FogExp2(blue, 0.052);
  scene.background = blue;
  scene.fog = fog;
  const sky = new T.HemisphereLight(0xe9ffff, 0x327987, 2),
    sun = new T.DirectionalLight(0xfff9c8, 2.3);
  sun.position.set(7, 12, 5);
  root.add(sky, sun);
  const lamp = new T.SpotLight(0xffedc2, 60, 28, 0.47, 0.65, 1.45);
  root.add(lamp, lamp.target);
  const ground = new T.PlaneGeometry(96, 96, 144, 144).rotateX(-Math.PI / 2),
    attr = ground.attributes.position,
    colors = new Float32Array(attr.count * 3);
  const wave = { value: 0 };
  const bed = new T.Mesh(ground, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  root.add(bed);
  // Kruisende golfpatronen projecteren bewegende lichtlijnen op de bodem.
  if (!night)
    bed.material.onBeforeCompile = (shader) => {
      shader.uniforms.tide = wave;
      shader.vertexShader =
        'varying vec2 seabed;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
 seabed=(modelMatrix*vec4(position,1.)).xz;`,
        );
      shader.fragmentShader =
        'varying vec2 seabed; uniform float tide;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
 vec2 q=seabed*3.; q+=1.35*sin(q.yx*.68+tide*.8)+.5*cos(q.yx*1.7-tide);
 float web=abs(sin(q.x+tide*.5)+cos(q.y-tide*.4));
 outgoingLight*=.92+.63*(1.-smoothstep(.0,.22,web));
 #include <opaque_fragment>`,
        );
    };

  const dummy = new T.Object3D(),
    groups = [];
  function batch(n, build) {
    const m = new T.InstancedMesh(sculpt(build), new T.MeshLambertMaterial({ vertexColors: true }), n);
    root.add(m);
    m.count = 0;
    m.frustumCulled = false;
    groups.push(m);
    return (x, y, z, size, yaw, color) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      m.setMatrixAt(m.count, dummy.matrix);
      m.setColorAt(m.count++, new T.Color(color));
    };
  }
  const stone = batch(450, (a) => a('r', 0xffffff, 0, 0, 0, 1, 0.65, 0.93));
  const fan = batch(130, (a) => {
    for (let i = -3; i <= 3; i++) {
      a('t', 0xffffff, i * 0.105, 0.36 - 0.016 * i * i, 0, 0.03, 0.72, 0.03, -i * 0.31);
      for (let j = 1; j <= 2; j++)
        a('o', 0xffc2cd, i * 0.14, 0.32 + j * 0.109, 0, 0.027, 0.24, 0.03, 0.48 - i * 0.16);
    }
  });
  const sponge = batch(140, (a) => {
    for (let i = 0; i < 3; i++) {
      const h = 0.36 + 0.17 * i;
      a('t', 0xffffff, i * 0.21, h / 2, 0, 0.13, h, 0.13);
      a('t', 0x402642, i * 0.21, h, 0, 0.08, 0.018, 0.08);
    }
  });
  const grass = batch(390, (a) => {
    for (let i = -2; i <= 2; i++) a('s', 0xffffff, i * 0.06, 0.17, 0, 0.04, 0.51, 0.02, i * 0.26, 0.2);
  });
  const coral = batch(150, (a) => {
    for (let i = -2; i <= 2; i++) {
      a('t', 0xffffff, i * 0.095, 0.2, 0, 0.045, 0.45, 0.04, -i * 0.42);
      a('t', 0xffeebe, i * 0.19, 0.45 - 0.04 * Math.abs(i), 0, 0.035, 0.3, 0.04);
      a('o', 0xfff7c1, i * 0.19, 0.61 - 0.04 * Math.abs(i), 0, 0.055, 0.068, 0.055);
    }
  });
  function populate(cx, cz) {
    bed.position.set(cx, 0, cz);
    seed = 172;
    for (let i = 0; i < attr.count; i++) {
      const x = cx + attr.getX(i),
        z = cz + attr.getZ(i),
        y = floor(x, z);
      attr.setY(i, y);
      const bank = Math.abs(y - floor(x + 0.45, z)) > 0.55;
      const light =
        0.77 +
        0.16 * sin(z * 2 + sin(x * 2)) +
        0.23 * rand() +
        0.22 * Math.pow(Math.abs(sin(3 * x + sin(4 * z))), 9);
      new T.Color(bank ? 0x336a71 : 0xe5d096).multiplyScalar(light).toArray(colors, 3 * i);
    }
    attr.needsUpdate = true;
    ground.setAttribute('color', new T.BufferAttribute(colors, 3));
    ground.computeVertexNormals();
    ground.computeBoundingSphere();
    for (const g of groups) g.count = 0;
    for (let i = 0; i < 380; i++) {
      const a = rand() * 6.28,
        r = 2 + rand() * 25,
        x = cx + r * cos(a),
        z = cz + r * sin(a),
        y = floor(x, z),
        s = 0.32 + rand() ** 2 * 1.18;
      if (type === 'wreck' && Math.abs(x) < 8 && Math.abs(z + 11) < 3) continue;
      const h = sea.habitat(origin.x + x, origin.z + z);
      if (i < 145 || h === 3) stone(x, y - 0.14, z, s, a, i % 3 ? 0x638d78 : 0x497477);
      if (i < 125) {
        const gen = type === 'sponge' || i % 4 === 0 ? sponge : i % 2 ? fan : coral;
        gen(
          x,
          y + s * 0.43,
          z,
          s + 0.3,
          a,
          gen === fan ? 0xf36992 : gen === coral ? 0xff9a37 : i % 3 ? 0xe75023 : 0xad69fc,
        );
      }
      if (type === 'grass' || i < 175 || h === 2) grass(x + 0.55, floor(x + 0.55, z), z, s, a, 0x76b94a);
    }
    for (const g of groups) {
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
    }
  }
  populate(0, 0);
  if (type === 'wall')
    root.add(
      mesh((a) => {
        for (let i = 0; i < 110; i++) {
          const z = rand() * 35 - 23,
            y = -9 - rand() * 23;
          const x = -4 - 0.8 * sin(z * 0.4) + 1.6 * Math.atanh((-y - 22) / 15);
          a('r', i % 3 ? 0x3f7379 : 0x236064, x, y, z, 0.65, 0.7 + rand(), 0.9);
          for (let j = 0; j < 4; j++)
            a('r', i % 2 ? 0xee6954 : 0x8d6acc, x + 0.5, y + 0.22 * j, z, 0.36 + j * 0.1, 0.09, 0.42, 0.12);
        }
      }),
    );
  if (type === 'wreck') {
    const ship = hulk();
    ship.position.set(0, floor(0, -11), -11);
    ship.rotation.set(0.05, -0.37, -0.09);
    root.add(ship);
  }
  if (type === 'arches' || type === 'pillars')
    root.add(
      mesh((a) => {
        for (let i = -2; i <= 2; i++) {
          const y = floor(3 * i, -10);
          a('t', 0x427676, 3 * i, y + 3, -10, 1.13, 7 + i * 0.6, 1.6, 0.075 * i);
          if (type === 'arches') a('r', 0x678877, 3 * i, y + 7, -10, 2.8, 1.4, 2.3);
        }
      }),
    );
  const trash = mesh((a) => {
    a('t', 0xff4139, 0, 0.24, 0, 0.15, 0.49, 0.15, 0.22);
    a('t', 0xffffff, -0.07, 0.47, 0, 0.14, 0.04, 0.14);
  });
  trash.position.set(1, floor(1, -4), -4);
  root.add(trash);
  const plant = mesh((a) => {
    for (let i = -2; i <= 2; i++) a('t', 0xffb53b, i * 0.11, 0.32, 0, 0.06, 0.69, 0.06, -i * 0.37);
  });
  plant.position.set(-1, floor(-1, -4), -4);
  plant.visible = false;
  root.add(plant);
  const fish = [];
  for (const [k, kind] of [
    'school',
    'parrot',
    'angel',
    'barracuda',
    'turtle',
    'shark',
    'eel',
    'lion',
    'ray',
  ].entries()) {
    const n = k === 0 ? 44 : k < 3 ? 4 : k === 4 && type === 'grass' ? 5 : 1;
    const m = new T.InstancedMesh(creature(kind), new T.MeshLambertMaterial({ vertexColors: true }), n);
    m.frustumCulled = false;
    root.add(m);
    for (let i = 0; i < n; i++)
      fish.push({
        m,
        i,
        k,
        kind,
        x: rand() * 7 - 3 - sin(ctx.player.yaw) * 5,
        z: rand() * 4 - 3 - cos(ctx.player.yaw) * 5,
        y: -2,
        dx: 0,
        dz: 0,
        phase: rand() * 6.28,
      });
  }
  const dots = new T.BufferGeometry(),
    xyz = new Float32Array(470 * 3);
  for (let i = 0; i < xyz.length; i++) xyz[i] = rand() * 24 - 12;
  dots.setAttribute('position', new T.BufferAttribute(xyz, 3));
  const particles = new T.Points(
    dots,
    new T.PointsMaterial({
      color: night ? 0x42ffed : 0xe5ffff,
      size: night ? 0.05 : 0.024,
      transparent: true,
      opacity: night ? 0.94 : 0.5,
      blending: T.AdditiveBlending,
    }),
  );
  root.add(particles);
  const bubbles = batch(20, (a) => a('r', 0xffffff, 0, 0, 0, 1, 1, 1));
  const foam = groups.pop();
  foam.material.transparent = true;
  foam.material.opacity = 0.46;
  const beams = mesh((a) => {
    for (let i = 0; i < 13; i++)
      a('t', 0x8fffff, rand() * 38 - 19, -15, rand() * 16 - 18, 0.4 + rand(), 44, 0.6, 0.32);
  });
  beams.material.dispose();
  beams.material = new T.MeshBasicMaterial({
    color: 0x80faff,
    transparent: true,
    opacity: 0.065,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  beams.visible = !night;
  root.add(beams);
  root.traverse((o) => o.layers.set(25));
  camera.layers.set(25);
  let time = 0,
    target = null;
  const v = new T.Vector3(),
    deep = new T.Color(0x03224c);
  function update(dt, p, torch) {
    time += dt;
    wave.value = time;
    const x = p.x - origin.x,
      z = p.z - origin.z,
      y = -p.underwater,
      d = clamp(-y / 32, 0, 1);
    if (Math.hypot(bed.position.x - x, bed.position.z - z) > 14) populate(Math.round(x), Math.round(z));
    blue.set(night ? 0x021029 : 0x159fb1).lerp(deep, night ? 0 : d);
    fog.color.copy(blue);
    fog.density = night ? 0.105 : 0.049 + d * 0.016;
    sky.intensity = night ? 0.21 : 2.45 - d;
    sun.intensity = night ? 0.05 : 2.4 - 1.6 * d;
    sun.color.setRGB(1 - d, 0.97 - d * 0.32, 1);
    lamp.visible = torch;
    lamp.position.set(x, y, z);
    camera.getWorldDirection(v);
    lamp.target.position.copy(lamp.position).add(v);
    beams.position.set(x + sin(time * 0.27), 0, z);
    particles.position.set(x, y + sin(time * 0.3), z);
    foam.count = 0;
    for (let i = 0; i < 20; i++) {
      const h = (i * 0.2 + time * 1.2) % 4;
      if (h < -y)
        bubbles(
          x + sin(i) * 0.12 + cos(p.yaw) * 0.45,
          y + h - 0.35,
          z - cos(p.yaw) * 0.8 - sin(p.yaw) * 0.45,
          0.014 + h * 0.009,
          0,
          0xddffff,
        );
    }
    foam.instanceMatrix.needsUpdate = true;
    if (foam.instanceColor) foam.instanceColor.needsUpdate = true;
    target = null;
    let best = 0.88;
    const centerX = x + sin(time * 0.52) * 3 - sin(p.yaw) * 5,
      centerZ = z - 1 + cos(time * 0.52) * 2 - cos(p.yaw) * 5;
    for (const f of fish) {
      const { k, i, phase, m } = f,
        t = time * (k === 6 ? 0.1 : 0.34) + phase;
      if (!k) {
        let ax = (centerX - f.x) * 0.46,
          az = (centerZ - f.z) * 0.46;
        for (let j = 0; j < 44; j += 2) {
          const b = fish[j],
            u = f.x - b.x,
            w = f.z - b.z,
            l = u * u + w * w;
          if (l < 1) {
            ax += u / (l + 0.05) + 0.08 * (b.dx - f.dx);
            az += w / (l + 0.05) + 0.08 * (b.dz - f.dz);
          }
        }
        f.dx += (ax - f.dx) * dt;
        f.dz += (az - f.dz) * dt;
        f.x += f.dx * dt;
        f.z += f.dz * dt;
      } else {
        f.homeX ??= x - sin(p.yaw) * 6;
        f.homeZ ??= z - cos(p.yaw) * 6;
        if (Math.hypot(f.homeX - x, f.homeZ - z) > 22) {
          f.homeX = x - sin(p.yaw) * 13;
          f.homeZ = z - cos(p.yaw) * 13;
        }
        f.x = f.homeX + sin(t) * (k === 7 ? 2 : 5) + 1;
        f.z = f.homeZ + 1 - k * 0.38 + cos(t) * 2;
        f.dx = cos(t);
        f.dz = -sin(t) * 0.4;
      }
      const bedY = floor(f.x, f.z),
        level =
          k === 8 || k === 6
            ? bedY + 0.25
            : Math.min(-0.42, Math.max(bedY + 0.58, y - 1.25 + sin(t + i) * 0.85 + (k === 0 ? -0.45 : 0)));
      f.y += (level - f.y) * Math.min(1, dt * 4);
      f.y = Math.max(f.y, bedY + 0.18);
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, -Math.atan2(f.dz, f.dx) + 0.12 * sin(time * 6 + phase), 0.09 * sin(t));
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.instanceMatrix.needsUpdate = true;
      if (k && f.y < 0) {
        v.set(f.x - x, f.y - y, f.z - z);
        const len = v.length();
        v.transformDirection(camera.matrixWorldInverse);
        const score = -v.z;
        if (
          score > best &&
          len < 13 &&
          Math.abs(v.x) < score * camera.aspect * 0.57 &&
          Math.abs(v.y) < score * 0.57
        ) {
          best = score;
          target = f.kind;
        }
      }
    }
    return target;
  }
  return {
    update,
    trash,
    plant,
    close() {
      camera.layers.mask = old.mask;
      scene.background = old.bg;
      scene.fog = old.fog;
      dispose(root);
    },
  };
}
