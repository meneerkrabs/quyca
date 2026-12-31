import * as T from 'three';
import { suelo } from './animals/habitat.js';
import { lagartija } from './animals/lagartijas.js';
import { model } from './animals/land.js';
import { marine } from './animals/sea.js';

// One shader for all species. Gait integrates distance, not elapsed time.
const motion = `
#include <begin_vertex>
float stepWave=sin(motion.x), amount=motion.y, clock=motion.z, variant=motion.w<0.?-motion.w-1.:motion.w;
float foot=part==1. || part==9.?1.:-1.;
if(part==1. || part==2.){
 float reach=max(0.,1.-position.y/max(.01,pose.x))*amount;
 transformed.z+=foot*stepWave*reach*pose.x*.48;
 transformed.y+=max(0.,foot*cos(motion.x))*reach*pose.x*.27;
}
if(part==9. || part==10.){
 if(pose.x==0.) transformed.x+=.065*sin(clock*5.+position.z*6.)*max(0.,-position.z);
 else {
 float reach=amount*max(0.,1.-position.y/.14);
 transformed.x+=foot*stepWave*.05*reach;
 transformed.y+=.04*max(0.,foot*cos(motion.x))*reach;
 }
}
// Negative appearance code hides the contact shadow during a jump.
#if defined(USE_SHADOWMAP) || defined(PROFUNDIDAD)
if(part==13.) transformed=vec3(0.);
#else
if(part==13. && motion.w<0.) transformed=vec3(0.);
#endif
if(part==14. && pose.x==0.) transformed=vec3(0.);
if(part==15. && (pose.x!=0. || variant>1.)) transformed=vec3(0.);
if(part==16. && pose.x==0.){
 if(variant<=1.) transformed=vec3(0.);
 else {transformed.y*=.22;vColor.rgb=vec3(.075,.12,.14);}
}
if(part==17.) transformed.x+=.013*amount*sin(motion.x+position.z*35.)*smoothstep(.04,.18,-position.z);
if(part==18.) transformed.y=mix(position.y,max(position.y,.031),.86*smoothstep(.2,.95,sin(clock*2.)));
if(part==3.) transformed.x+=sin(clock*4.)*max(0.,-position.z-.28)*.48;
if(part==6.){
 float flap=pose.w*sin(clock*6.-abs(position.x)*.9);
 transformed.y+=abs(position.x)*flap*.6;
 transformed.x*=1.-flap*flap*.18;
}
if(part==7. && variant<.5) vColor.rgb=vec3(.8,.77,.68);
if(part==8. && variant<.5) transformed.yz=vec2(.29,-.11)+(position.yz-vec2(.29,-.11))*.48;
if(part==5. && variant<.5){
 float bend=max(0.,position.y-.74);
 transformed.y-=bend*1.7; transformed.x+=sign(position.x)*bend*.45;transformed.z+=bend*.5;
}
if(part==12. && variant>.5){transformed.y+=max(0.,position.y-.48)*1.5;transformed.x*=1.6;}
if(part==4. || part==5. || part==11. || part==12.){
 float a=pose.y*(part==11.?smoothstep(.4,.59,position.y):1.);
 vec2 pivot=pose.x>.3?vec2(.41,.19):vec2(.205,.045);
 transformed.yz=pivot+mat2(cos(a),sin(a),-sin(a),cos(a))*(transformed.yz-pivot);
}
if(part!=13.) transformed.y-=pose.z*smoothstep(-.17,.28,-position.z)*min(.33,position.y*.78);
`;
const reptiles = { lobito: 0x206697, anolis: 0x976039, iguanaNegra: 0x38363c, leguaan: 0x749348 };
const scales = { iguanaNegra: .89, lobito: 1, anolis: .73, kat: 0.52, hond: 1, kip: 1, leguaan: 1, krab: 1, pelikaan: 1, fregatvogel: 1, rog: 1, rifvis: 1 };
const coats = [0xffffff, 0x76676b, 0xffe3cf, 0xa98467];
// add accepts the wildlife actor itself (stable identity preserves stride), plus
// optional ground height. Explicit y/yaw/speed/clip also work without wildlife.
export function animals(ctx, max = 256) {
  const { scene, camera, player } = ctx,
    batches = new Map(),
    matrix = new T.Matrix4(),
    color = new T.Color(),
    steps = new WeakMap();
  const material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute float part; attribute vec4 motion, pose;\n' +
      s.vertexShader.replace('#include <begin_vertex>', motion);
  };
  const depth = new T.MeshDepthMaterial();
  depth.onBeforeCompile = s => {
    material.onBeforeCompile(s);
    s.vertexShader = '#define PROFUNDIDAD\nvec4 vColor;\n' + s.vertexShader;
  };
  function batch(k) {
    const g = ['lobito','anolis','lagartija'].includes(k) ? lagartija(k) : k === 'rog' ? marine('ray') : k === 'rifvis' ? marine('parrot') : model(k);
    for (const name of ['motion', 'pose'])
      g.setAttribute(
        name,
        new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage),
      );
    const m = new T.InstancedMesh(g, material, max);
    m.name = 'animals:' + k;
    m.castShadow = m.receiveShadow = k !== 'rog' && k !== 'rifvis';
    m.customDepthMaterial = depth;
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.setColorAt(0, color);
    m.instanceColor.setUsage(T.DynamicDrawUsage);
    batches.set(k, m);
    scene.add(m);
    return m;
  }
  for (const kind of [...Object.keys(scales), 'sky', 'shell', 'land', 'lagartija']) batch(kind);
  const maxSimple = Math.max(
    ...['sky', 'land', 'shell', 'lagartija'].map((k) => batches.get(k).geometry.attributes.position.count / 3),
  );
  let time = 0,
    count = 0;
  const queue = [],
    heights = [],
    list = [];
  function add(a, y = a.y ?? 0) {
    if (count < max) {
      heights[count] = y;
      queue[count++] = a;
    }
  }
  function flush(dt) {
    time += dt;
    for (const m of batches.values()) m.count = 0;
    // Life can repopulate immediately on teleport, before camera follow runs.
    const view = camera?.position;
    const eye =
      player && (!view || (view.x - player.x) ** 2 + (view.z - player.z) ** 2 > 150 ** 2)
        ? player
        : (view ?? { x: 0, z: 0 });
    let n = 0;
    for (let i = 0; i < count; i++) {
      const a = queue[i],
        k = a.kind === 'haan' ? 'kip' : a.kind;
      if (!Object.hasOwn(scales, k)) continue;
      const air = k === 'pelikaan' || k === 'fregatvogel',
        water = k === 'rog' || k === 'rifvis',
        crab = k === 'krab';
      const d = (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 + (heights[i] - (eye.y ?? 0)) ** 2;
      if (d > (air ? 350 : 150) ** 2) continue;
      const item = (list[n] ??= {});
      n++;
      item.a = a;
      item.y = k === 'lobito' && ctx.drive?.space ? suelo(ctx.drive.space,a) :
        a.perch ? ctx.world.height(a.x,a.z)+a.perch : heights[i];
      item.k = k;
      item.d = d;
      item.far = k === 'lobito' || k === 'anolis' ? 'lagartija' : air ? 'sky' : water || crab ? 'shell' : 'land';
    }
    list.length = n;
    list.sort((a, b) => a.d - b.d);
    let left = ctx.quality === 'laag' ? 50000 : 200000;
    // Reserve a silhouette for every remaining animal, then spend nearest first.
    for (const { a, k, d, far, y } of list) {
      let m = batches.get(k);
      n--;
      if (d > 400 || m.geometry.attributes.position.count / 3 + maxSimple * n > left) m = batches.get(far);

      const cost = m.geometry.attributes.position.count / 3;
      if (cost > left) continue;
      left -= cost;
      const i = m.count++,
        v = (a.look ?? a.variant ?? 0) & 3,
        phase = a.phase ?? 0,
        t = time + phase;
      const crab = k === 'krab',
        hen = k === 'kip',
        cat = k === 'kat',
        pet = cat || k === 'hond',
        water = k === 'rog' || k === 'rifvis';
      const rooster = a.kind === 'haan' || (hen && v === 3);
      const speed = Math.abs(
        a.speed ?? (a.clip === 'run' ? 3 : a.clip === 'walk' ? 0.55 : Math.hypot(a.vx ?? 0, a.vz ?? 0)),
      );
      const iguana = k === 'leguaan' || k === 'iguanaNegra';
      const hip = water ? 0 : hen ? .21 : crab || iguana ? .13 : reptiles[k] ? .015 : .43;
      const scale = scales[k] * (0.95 + 0.025 * v) * (hen && !rooster ? 0.84 : 1);
      const stride = scale * (crab ? 0.05 : hip * 0.48);
      const gait = (steps.get(a) ?? phase) + dt * Math.min(32, (speed * Math.PI) / (2 * (stride || 1)));
      steps.set(a, gait);
      const sniff = a.clip === 'sniff' || a.clip === 'peck' ? 1 : Math.max(0, Math.sin(t * (hen ? 4 : 0.9))) ** 6;
      const head =
        a.clip === 'idle' || a.clip === 'sit'
          ? 0
          : hen
            ? sniff * 1.51
            : pet && speed < 1
              ? sniff * (cat ? 1.78 : 1.57)
              : 0;
      const sit = pet && (a.sit || a.clip === 'sit' || (!a.clip && speed < 0.01 && Math.sin(t * 0.6) > 0.65));
      const flap =
        a.clip === 'glide'
          ? 0
          : a.clip === 'flap'
            ? 1
            : water
              ? 0.24
              : Math.min(1, Math.max(0, Math.sin(t * 0.75) * 3));
      const variant = k === 'rog' ? 2 : hen ? +rooster : cat ? 1 : v / 3;
      m.geometry.attributes.motion.setXYZW(i, gait, Math.min(1, speed * 4), t, a.jump ? -1 - variant : variant);
      m.geometry.attributes.pose.setXYZW(i, hip, head, +sit, flap);
      matrix.makeRotationY((a.yaw ?? Math.atan2(a.dx ?? 0, a.dz ?? 1)) + (crab ? Math.PI / 2 : 0));
      if (a.perch) matrix.multiply(vertical);
      const simple = m === batches.get(far),
        size = scale * (simple && hen ? 0.61 : simple && k === 'rog' ? 2 : 1);
      matrix.scale(stretch.set(size, simple && iguana ? size * .28 : size, size));
      matrix.setPosition(a.x, y, a.z);
      m.setMatrixAt(i, matrix);
      color
        .setHex(simple && reptiles[k] ? reptiles[k] : pet ? coats[v] : hen && !rooster ? 0xffdda3 : 0xffffff)
        .multiplyScalar(0.88 + 0.04 * v + 0.06 * Math.sin(phase));
      m.setColorAt(i, color);
    }
    count = 0;
    for (const m of batches.values())
      if ((m.visible = m.count > 0)) {
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor.needsUpdate = true;
        m.geometry.attributes.motion.needsUpdate = true;
        m.geometry.attributes.pose.needsUpdate = true;
      }
  }
  const vertical = new T.Matrix4().makeRotationX(-Math.PI/2);
  const stretch = new T.Vector3();
  return { add, flush };
}
