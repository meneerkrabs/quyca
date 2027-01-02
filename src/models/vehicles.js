import * as T from 'three';
import { build, specs } from './vehicles/body.js';

// Joint xyz = local pivot, w = fixed, rear axle, front axle, bars or steering wheel.
// Keep the moving parts in the same draw as the body, including at mixed LODs.
const joints = `
 vec3 localPos=position-joint.xyz;
 if(joint.w==1. || joint.w==2.) {
 mat2 spin=turn(state.x); localPos.yz=spin*localPos.yz; objectNormal.yz=spin*objectNormal.yz;
 }
 if(joint.w==2. || joint.w==3.) {
 mat2 steer=turn(state.y); localPos.xz=steer*localPos.xz; objectNormal.xz=steer*objectNormal.xz;
 }
 if(joint.w==4.) {
 mat2 steer=turn(-3.*state.y); localPos.xy=steer*localPos.xy; objectNormal.xy=steer*objectNormal.xy;
 }
`;
const attributes = `attribute vec4 joint, state;
 attribute float surface;
 mat2 turn(float a){float c=cos(a),s=sin(a); return mat2(c,s,-s,c);}`;

function depthMaterial() {
  const depth = new T.MeshDepthMaterial();
  depth.onBeforeCompile = s => {
    s.vertexShader = attributes + '\n' + s.vertexShader.replace('#include <begin_vertex>', `
      vec3 objectNormal = normal;
      ${joints}
      vec3 transformed = surface >= 5. ? vec3(0.) : localPos + joint.xyz;`);
  };
  return depth;
}

function finish() {
  const mat = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 32,
    specular: 0x303537,
    transparent: true,
    side: T.DoubleSide,
  });
  mat.forceSinglePass = true;
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      `${attributes}
 varying vec3 glow;
 ` +
      s.vertexShader
        .replace(
          '#include <color_vertex>',
          `
 vColor = vec4(surface==1. ? instanceColor : color,1.);
 glow=vec3(0.);
 if(surface==2.) glow=color*state.z*4.;
 if(surface==3.) glow=color*(1.18*state.z+state.w);
 if(abs(surface)==4. && surface*state.y<-.28 && blink>.5) glow=color*3.;
 if(surface==5.) vColor.a=.28;
 if(surface==6.) vColor.a=.38;
 `,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `
 #include <beginnormal_vertex>
 ${joints}
 `,
        )
        .replace('#include <begin_vertex>', `vec3 transformed=localPos+joint.xyz;
          #ifdef USE_SHADOWMAP
            if(surface==6.) transformed=vec3(0.);
          #endif`);
    s.vertexShader = 'uniform float blink;\n' + s.vertexShader;
    s.uniforms.blink = mat.userData.blink;
    s.fragmentShader =
      'varying vec3 glow;\n' +
      s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glow;');
  };
  mat.userData.blink = { value: 0 };
  return mat;
}

export function vehicles(ctx, max) {
  // Un anfitrión puede enviar hasta 40 vehículos aunque el cliente genere solo 15.
  if (ctx.gfx && max === 15) max = 40;
  const batches = new Map(),
    material = finish(),
    depth = depthMaterial(),
    pose = new T.Object3D(),
    color = new T.Color();
  const history = new Map();
  let count = 0,
    time = 0,
    frame = 0;
  function batch(kind, lod) {
    const key = kind + lod;
    if (!batches.has(key)) {
      const g = build(kind, lod);
      g.setAttribute(
        'state',
        new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage),
      );
      const mesh = new T.InstancedMesh(g, material, max);
      mesh.name = 'vehicles:' + key;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = depth;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      ctx.scene.add(mesh);
      batches.set(key, mesh);
    }
    return batches.get(key);
  }
  function add(v) {
    if (count >= max) return;
    const { kind, x, y, z, yaw = 0, pitch = 0, roll = 0, speed = 0 } = v;
    const spec = specs[kind];
    if (!spec) return;
    pose.position.set(x, y, z);
    pose.rotation.set(pitch, yaw, roll, 'YXZ');
    pose.updateMatrix();
    const distance = v.player || !ctx.camera ? 0 : pose.position.distanceTo(ctx.camera.position);
    const crowd = ctx.gfx?.crowd ?? 1;
    const mesh = batch(kind, distance < 30 * crowd ? 0 : distance < 90 * crowd ? 1 : 2);
    const id = v.id ?? count,
      prev = history.get(id);
    const slot = mesh.userData.next ?? 0;
    mesh.setMatrixAt(slot, pose.matrix);
    mesh.setColorAt(slot, color.set(kind === 'taxi' ? spec.paint : (v.paint ?? spec.paint)));
    const state = mesh.geometry.attributes.state;
    const record = prev ?? { angle: 0, speed, yaw, steer: 0, stop: 0 };
    record.mesh = mesh;
    record.slot = slot;
    record.frame = frame;
    record.radius = spec.r;
    record.input = v.steer;
    record.heading = yaw;
    record.velocity = speed;
    history.set(id, record);
    state.setXYZW(slot, 0, 0, Number(v.night || 0), +!!v.brake * 3);
    mesh.userData.next = slot + 1;
    count++;
  }
  function flush(dt = 0) {
    time += dt;
    material.userData.blink.value = time % 0.8 < 0.4 ? 1 : 0;
    for (const [id, r] of history) {
      if (r.frame !== frame) {
        history.delete(id);
        continue;
      }
      r.angle = (r.angle + (dt * r.velocity) / r.radius) % (2 * Math.PI);
      if (Math.abs(r.speed) - Math.abs(r.velocity) > dt * 2) r.stop = 0.35;
      const delta = Math.sin(r.yaw - r.heading);
      r.steer =
        r.input ??
        T.MathUtils.damp(r.steer, T.MathUtils.clamp((delta / Math.max(dt, 0.01)) * 0.45, -0.52, 0.52), 10, dt);
      const a = r.mesh.geometry.attributes.state;
      a.setXY(r.slot, r.angle, r.steer);
      if (r.stop > 0) a.setW(r.slot, 3);
      r.stop -= dt;
      r.speed = r.velocity;
      r.yaw = r.heading;
    }
    for (const mesh of batches.values()) {
      mesh.count = mesh.userData.next ?? 0;
      mesh.visible = mesh.count > 0;
      mesh.userData.next = 0;
      if (mesh.visible)
        mesh.instanceMatrix.needsUpdate =
          mesh.instanceColor.needsUpdate =
          mesh.geometry.attributes.state.needsUpdate =
            true;
    }
    count = 0;
    frame++;
  }
  return { add, flush, seats: (kind) => specs[kind].seats };
}
