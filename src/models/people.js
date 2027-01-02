import * as T from 'three';

export const PLAYER = 3,
  LINA = 9;
// Los ocho primeros vienen de las animaciones de Quaternius; los bailes son ciclos propios
// horneados en scripts/data/mensen.mjs. Un baile dura dos tiempos: `tempo` es ciclos por segundo.
export const dances = ['cumbia', 'salsa', 'champeta', 'reggae', 'vallenato'];
const clips = ['idle', 'walk', 'run', 'sit', 'drive', 'ride', 'wave', 'fall', ...dances];
const skin = [0x904c30, 0x69371f, 0xc37e54, 0x78402b, 0x512c24, 0xdb9767, 0xf1bf91, 0x9d583b];
const tops = [0x149e9a, 0xffb12c, 0xf55949, 0x3179cb, 0x89c753, 0xfff1d9, 0xbf4772, 0x7858b8];
const bottoms = [0x293659, 0x296781, 0xe9b779, 0x384740];
const rgb = new T.Color();
let loading;
async function load() {
  const response = await fetch('data/modellen/mensen.bin');
  if (!response.ok) throw Error(response.status);
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const length = new DataView(bytes).getUint32(0, true);
  const { frames, models, count } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)));
  const poses = new Float32Array(new Int16Array(bytes, 4 + length + (length % 2), count));
  for (let i = 0; i < count; i++) poses[i] /= 4096;
  let offset = 4 + length + (length % 2) + count * 2;
  for (const model of models)
    model.levels = model.levels.map(([v, i]) => {
      const g = shape([new Int16Array(bytes, offset, v), new Uint16Array(bytes, offset + v * 2, i)]);
      offset += (v + i) * 2;
      return g;
    });
  const height = frames * clips.length * models.length;
  const texture = new T.DataTexture(poses, poses.length / height / 4, height);
  texture.type = T.FloatType;
  texture.needsUpdate = true;
  return { frames, models, texture };
}

// Eén rij per pose, drie RGBA-texels per bot. Interpoleer zowel de twee
// zwaarste botten als de twee naburige tijdstippen op de GPU.
function material(texture) {
  const mat = new T.MeshLambertMaterial({ flatShading: true, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.poses = { value: texture };
    const varying = `varying vec4 rest;
      flat varying vec3 skinTone;
      flat varying vec3 trim;
      flat varying vec3 style;
    `;
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float h=rest.y, part=rest.w;
      if(style.x<-.5 && part==0. && h<3.37 && h>2.13) {
        // Manga larga en clima frío. Mantener visibles las manos.
        diffuseColor.rgb=trim;
      } else if(style.x>0.5) {
        // Strand: badpak of zwembroek, met bijpassende slippers.
        if(h<.22 && part>3.5) {
          float strap=abs(rest.z-.24+.64*abs(abs(rest.x)-.45));
          diffuseColor.rgb=h<.05?vec3(.035):strap<.048?trim:skinTone;
        } else if(part==1.) {
          if(style.y<.5 || (h>3.42 && abs(rest.x)<.16)) diffuseColor.rgb=skinTone;
          else if(h>2.57 && h<2.7) diffuseColor.rgb=vec3(.95,.79,.39);
        } else if(part==2.) {
          diffuseColor.rgb=style.y>.5 && h<2.13?skinTone:trim;
          if(style.y<.5 && h<1.76) diffuseColor.rgb=vec3(.94,.83,.62);
        }
      } else if(part==1. && style.z>.5 && h>2.68 && h<3.35 && fract(h*5.)<.22) {
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),.65);
      }
    `,
      );
    shader.vertexShader =
      varying +
      `
      uniform highp sampler2D poses;
      attribute vec4 joint;
      attribute vec3 fashion, anchor, framePair, complexion, topColor, shortsColor, hairColor;
      vec3 bone(float i, float row) {
        ivec2 p = ivec2(i*3.,row);
        vec3 local=position;
        if(joint.w==7. && fashion.z<0.) {
          local.xz*=.48;
          local.z+=.305;
        }
        vec4 v = vec4(local+(anchor.z < -99.?vec3(0.):anchor),1.);
        return vec3(dot(texelFetch(poses,p,0),v),dot(texelFetch(poses,p+ivec2(1,0),0),v),dot(texelFetch(poses,p+ivec2(2,0),0),v));
      }
      vec3 pose(float row) {
        vec3 a = bone(joint.x,row);
        if(joint.z>0.) a=mix(a,bone(joint.y,row),joint.z);
        return a;
      }
    ` +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `
      vec3 transformed=mix(pose(framePair.x),pose(framePair.y),framePair.z);
      // Fase opcional en los dos canales libres del ancla corporal (no la de la cabeza).
      if(anchor.z < -99.){
        float peso=sign(position.x)*(1.-smoothstep(.26,2.16,position.y));
        transformed.yz+=peso*anchor.xy;
      }
    `,
        )
        .replace(
          '#include <color_vertex>',
          `
      rest=vec4(position,joint.w); skinTone=complexion; trim=topColor; style=fashion;
      // Pantalón largo con el mismo tono que la prenda original.
      bool pantalon=fashion.x<-.5 && position.y<1.9;
      vColor = vec4(joint.w==0.?(pantalon?shortsColor:complexion):(joint.w==1. || (joint.w==7. && fashion.z<0.))?topColor:joint.w==2.?shortsColor:
        joint.w==3.?hairColor:joint.w==4.?vec3(.008,.006,.009):joint.w==6.?complexion*vec3(.55,.24,.32):color,1.);
    `,
        );
  };
  return mat;
}
function shape([vertices, indices]) {
  const n = vertices.length / 7;
  const pos = new Float32Array(3 * n),
    joint = new Float32Array(4 * n),
    colors = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) pos[i * 3 + j] = vertices[i * 7 + j] / 1000;
    for (let j = 0; j < 4; j++) joint[i * 4 + j] = vertices[i * 7 + j + 3];
    joint[i * 4 + 2] /= 255;
    colors[i * 3] = 0.92;
    colors[i * 3 + 1] = 0.83;
    colors[i * 3 + 2] = 0.68;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('joint', new T.BufferAttribute(joint, 4));
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  g.setIndex(Array.isArray(indices) ? indices : new T.BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return g;
}

// Eigen accessoires in de coördinaten van het hoofdbot.
function headwear(type) {
  const vertices = [],
    indices = [];
  function part(g, kind) {
    const start = vertices.length / 7,
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      vertices.push(p.getX(i) * 1000, p.getY(i) * 1000, p.getZ(i) * 1000, 7, 0, 0, kind);
    for (const i of g.index.array) indices.push(start + i);
  }
  if (type === 4) {
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4,
        r = 0.28 * Math.sqrt(i / 14);
      part(
        new T.SphereGeometry(0.145, 5, 3).translate(Math.sin(a) * r, 0.59 - 2.4 * r * r, 0.04 + Math.cos(a) * r),
        3,
      );
    }
    return shape([vertices, indices]);
  }
  const helmet = type === 1;
  part(
    new T.SphereGeometry(helmet ? 0.41 : 0.35, 10, 5, 0, Math.PI * 2, 0, helmet ? 2.23 : 1.72)
      .scale(1, 1, 1.16)
      .translate(0, helmet ? 0.31 : 0.4, 0.035),
    helmet ? 5 : 1,
  );
  if (helmet)
    part(new T.SphereGeometry(0.43, 10, 2, 0.35, 2.44, 1.32, 0.57).scale(1, 1, 1.17).translate(0, 0.34, 0.035), 4);
  else part(new T.CylinderGeometry(0.63, 0.66, 0.035, 12).scale(1, 1, 1.08).translate(0, 0.37, 0.035), 7);
  return shape([vertices, indices]);
}

export async function people(ctx, max) {
  const { scene, camera, quality } = ctx;
  const data =
    typeof window !== 'undefined' && typeof fetch === 'function'
      ? await (loading ??= load()).catch((e) => console.warn('mensen.bin', e))
      : null;
  const mat = data ? material(data.texture) : new T.MeshLambertMaterial();
  // El pase de profundidad interpola las mismas filas de la textura de poses.
  const depth = new T.MeshDepthMaterial();
  depth.onBeforeCompile = mat.onBeforeCompile;
  const batches = [],
    queue = [],
    state = new Map(),
    root = new T.Object3D();
  function batch(g, m = mat) {
    const mesh = new T.InstancedMesh(g, m, max);
    mesh.visible = false;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.name = 'people';
    if (m === mat) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = depth;
    }
    if (data && m === mat)
      for (const key of ['fashion', 'anchor', 'framePair', 'complexion', 'topColor', 'shortsColor', 'hairColor'])
        g.setAttribute(
          key,
          new T.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(T.DynamicDrawUsage),
        );
    batches.push(mesh);
    scene.add(mesh);
    return mesh;
  }
  const shadow = batch(
    new T.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x1c1721, transparent: true, opacity: 0.29, depthWrite: false }),
  );
  // MeshBasicMaterial no cambia de programa al variar la luz. Consultar la
  // escena de este pase también permite conservar el contacto en interiores.
  shadow.onBeforeRender = (renderer, scene) => {
    const sun = renderer.shadowMap.enabled && scene.children.some(m => m.isDirectionalLight && m.visible && m.castShadow);
    shadow.geometry.setDrawRange(0, sun ? 0 : Infinity);
  };
  const bodies = data
    ? data.models.map((m) => m.levels.map((g) => batch(g.clone())))
    : [
        [
          batch(new T.CapsuleGeometry(0.21, 1.22).translate(0, 0.82, 0)),
          batch(new T.IcosahedronGeometry(0.5).scale(0.5, 1.6, 0.5).translate(0, 0.8, 0)),
        ],
      ];
  const hats = data ? [null, batch(headwear(1)), batch(headwear(2)), batch(headwear(4))] : [];
  let tick = 0;
  function draw(p, dt, far) {
    const { x, y, z, yaw = 0, clip = 'idle', phase = 0 } = p;
    const look = (p.look ?? 0) >>> 0,
      model = look % bodies.length;
    const seed = Math.imul(look + 1, 2654435761) >>> 0;
    const child =
      look > 10 && seed % 17 === 0 && !p.helmet && clip !== 'drive' && clip !== 'ride' && clip !== 'sit';
    const scale = (model === 1 || model === 2 ? 0.36 : 0.37) * (child ? 0.81 : 1) * (p.talla ?? 1);
    const index = Math.max(0, clips.indexOf(clip)),
      seated = index >= 3 && index <= 5;
    // Een optioneel id houdt de pas vast bij wisselende snelheid of sorteervolgorde.
    const key = p.id ?? `${look}:${phase}:${index}`;
    let s = state.get(key);
    if (!s || s.index !== index) state.set(key, (s = { index, t: index === 7 ? 0 : phase / (2 * Math.PI) }));
    const advance = s.tick !== tick;
    s.tick = tick;
    // Contactfase: 4,7 respectievelijk 9,6 modeleenheden per cyclus.
    if (advance)
      s.t +=
        dt *
        (index === 1 || index === 2
          ? (p.speed ?? 1.5) / ((index === 1 ? 4.7 : 9.6) * scale)
          : index === 7
            ? 0.85
            : index >= 8
              ? p.tempo ?? 1
              : 0.24);
    const n = data?.frames ?? 1,
      row = (model * clips.length + index) * n;
    const f = index === 7 ? Math.min(n - 1, s.t * n) : (((s.t % 1) + 1) % 1) * n,
      i = Math.floor(f);
    function put(mesh, head, cap = false) {
      const j = mesh.count++,
        attrs = mesh.geometry.attributes;
      mesh.setMatrixAt(j, root.matrix);
      if (!data) return;
      attrs.fashion.setXYZ(j, !head && p.beach ? 1 : !head && p.abrigo ? -1 : 0, model === 1 ? 1 : 0, cap ? -1 : seed % 4 === 1 ? 1 : 0);
      if (head) attrs.anchor.setXYZ(j, ...head);
      else if(Number.isFinite(p.pedal)) attrs.anchor.setXYZ(j,.34*Math.cos(p.pedal),.29*Math.sin(p.pedal),-100);
      else attrs.anchor.setXYZ(j,0,0,0);
      attrs.framePair.setXYZ(j, row + i, row + ((i + 1) % n), f - i);
      rgb.setHex(skin[(seed >>> 11) % 8]).toArray(attrs.complexion.array, j * 3);
      rgb.set(p.shirt ?? tops[(seed >>> 16) % 8]).toArray(attrs.topColor.array, j * 3);
      rgb.setHex(bottoms[(seed >>> 20) % 4]).toArray(attrs.shortsColor.array, j * 3);
      rgb.setHex(look > 10 && seed % 9 === 0 ? 0xb3aca4 : 0x271b1c).toArray(attrs.hairColor.array, j * 3);
    }
    root.position.set(x, y, z);
    root.rotation.set(0, yaw, 0);
    root.scale.setScalar(data ? scale : 1);
    if (data && p.complexion) root.scale.x *= p.complexion;
    root.updateMatrix();
    if (p.parent) {
      p.parent.updateMatrix();
      root.matrix.premultiply(p.parent.matrix);
    }
    put(bodies[model][+far]);
    const hat = p.helmet
      ? 1
      : look > 10 && seed % 6 === 0
        ? 2
        : look > 10 && seed % 7 === 0
          ? 3
          : look > 10 && seed % 5 === 0
            ? 4
            : 0;
    if (data && hat && (!far || p.helmet)) {
      // Het accessoire deelt de pose, maar heeft zijn eigen lokale oorsprong.
      put(hats[hat === 3 ? 2 : hat === 4 ? 3 : hat], data.models[model].head, hat === 2);
    }
    if ((!seated || index === 3) && !p.lying) {
      // Las personas de tráfico usan la cota del terreno, inferior al asfalto.
      root.position.y += 0.018;
      if (!far && ctx.drive?.space.at(x, z))
        root.position.y = Math.max(root.position.y, ctx.world.height(x, z) + .12);
      root.scale.set(0.31, 0.1, 0.22);
      root.updateMatrix();
      shadow.setMatrixAt(shadow.count++, root.matrix);
    }
  }
  return {
    add(p) {
      const c = !p.parent && camera?.position,
        d = c ? (p.x - c.x) ** 2 + (p.z - c.z) ** 2 : 0;
      // La cámara puede alejarse más de 220 m. La zona protegida sigue al jugador.
      const near = ctx.player && (p.x-ctx.player.x)**2 + (p.z-ctx.player.z)**2 <= 65**2;
      // Quien queda dentro de la cámara (cámaras de escena, por ejemplo) no se dibuja.
      if (c && d < 0.9 ** 2) return;
      const reach = 220 * (ctx.gfx?.crowd ?? 1);
      if (!near && d >= reach ** 2) return;
      if (queue.length < max) queue.push({ p, d, near });
      else if (near) {
        const i = queue.findIndex(item => !item.near);
        if (i >= 0) queue[i] = { p, d, near };
      }
    },
    flush(dt) {
      tick++;
      for (const m of batches) {
        m.visible = false;
        m.count = 0;
      }
      if (quality === 'laag') queue.sort((a, b) => a.d - b.d);
      // Reserveer alle verre silhouetten en helmen voordat de dichtstbijzijnde
      // mensen hun volle detail krijgen. Laat ruimte voor de lokale speler.
      let budget = 87500 - queue.length * 330;
      for (const { p } of queue) if (p.helmet) budget -= 140;
      for (const { p, d } of queue) {
        const far = d > 625 || (quality === 'laag' && budget < 2400);
        draw(p, dt, far);
        budget -= far ? 0 : 2050;
      }
      for (const m of batches)
        if (m.count) {
          m.visible = true;
          m.instanceMatrix.needsUpdate = true;
          for (const a of Object.values(m.geometry.attributes))
            if (a.isInstancedBufferAttribute) a.needsUpdate = true;
        }
      for (const [key, s] of state) if (s.tick !== tick) state.delete(key);
      queue.length = 0;
    },
  };
}
