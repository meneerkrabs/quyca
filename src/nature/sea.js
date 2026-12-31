import * as T from 'three';

const tau = 2 * Math.PI;

// Los dos trenes completan 31 y 44 ciclos en 40π segundos. Reducir la fase
// en doble precisión en el centro evita senos de coordenadas enormes en GLSL.
export function waves(ctx) {
  const half = ctx.quality === 'hoog' ? 72 : 44, n = 2 * half + 1;
  const g = new T.PlaneGeometry(1, 1, n - 1, n - 1), pos = g.attributes.position;
  const offsets = Float32Array.from({length: n}, (_, i) => {
    const t = (i - half) / half;
    // Retícula de un metro fija en el mundo alrededor de la cámara en ambos perfiles.
    const local = i - half;
    const far = t * 65 + t ** 5 * 310 + t ** 17 * 24000;
    return T.MathUtils.lerp(local, far, T.MathUtils.smoothstep(Math.abs(local), 14, 26));
  });
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++)
    pos.setXYZ(j * n + i, offsets[i], 0, offsets[j]);

  const center = new T.Vector2(), phase = new T.Vector2();
  const strength = {value: 0}, drift = {value: 0}, foamPhase = {value: 0};
  let time = 0;
  function focus(x, z) {
    center.set(Math.round(x), Math.round(z));
    phase.set((center.x * .38 + center.y * .13 + time * 1.55) % tau,
      (center.y * .62 - center.x * .24 - time * 2.2) % tau);
  }
  function update(dt) {
    if (ctx.paused && !ctx.peers.size && ctx.player.busy === 'water') return;
    const {x, z} = ctx.camera.position;
    strength.value = Math.min(.32, .055 + ctx.weather.wind * .015);
    time = (time + dt) % (20 * tau);
    focus(x, z);
    foamPhase.value = (time * 2.8) % tau;
    // En 12800 s cada desplazamiento recorre un número entero de texturas.
    drift.value = (drift.value + dt) % 12800;
  }
  function corner(x, z) {
    const fade = 1 - T.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(z)), 55, 240);
    return strength.value * fade * (Math.sin(x * .38 + z * .13 + phase.x) +
      .42 * Math.cos(z * .62 - x * .24 + phase.y));
  }
  // La GPU lee el array local inmutable. Las consultas de vértices en CPU
  // (p. ej. getVertexPosition) siguen viendo el triángulo desplazado.
  pos.getX = k => center.x + offsets[k % n];
  pos.getZ = k => center.y + offsets[Math.floor(k / n)];
  pos.getY = k => corner(offsets[k % n], offsets[Math.floor(k / n)]);
  function at(v) {
    let i = 0, j = n - 1;
    while (j - i > 1) {
      const mid = (i + j) >> 1;
      if (offsets[mid] <= v) i = mid; else j = mid;
    }
    return i;
  }
  function height(x, z) {
    x -= center.x;
    z -= center.y;
    const i = at(x), j = at(z);
    const x0 = offsets[i], x1 = offsets[i + 1], z0 = offsets[j], z1 = offsets[j + 1];
    const a = (x - x0) / (x1 - x0), b = (z - z0) / (z1 - z0);
    return a + b < 1
      ? corner(x0,z0) * (1-a-b) + corner(x1,z0) * a + corner(x0,z1) * b
      : corner(x1,z1) * (a+b-1) + corner(x1,z0) * (1-b) + corner(x0,z1) * (1-a);
  }
  return {g, update, focus, height, uniforms: {centerXZ: {value: center}, phase: {value: phase}, strength, drift, foamPhase}};
}

// Ruido periódico de valores, con interpolación y reducción de detalle por hardware.
function noiseMap() {
  let seed = 7331;
  const bytes = Uint8Array.from({length: 128 * 128}, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const tex = new T.DataTexture(bytes, 128, 128, T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = tex.needsUpdate = true;
  return tex;
}

export function waterMaterial(ctx, wave, reef, shore) {
  const sunlight = {value:new T.Vector3()}, shine = {value:1}, noise = {value:noiseMap()};
  const mat = new T.MeshLambertMaterial({transparent:true,side:T.DoubleSide,depthWrite:false});
  mat.forceSinglePass = true;
  function quality() {
    if (mat.defines.WATER === ctx.gfx.water) return;
    mat.defines.WATER = ctx.gfx.water;
    mat.needsUpdate = true;
  }
  mat.defines = {};
  quality();
  ctx.bus.on('gfx', quality);
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, wave.uniforms, {reef:{value:reef},shore:{value:shore},noiseMap:noise,sunlight,shine});
    shader.vertexShader = `uniform vec2 centerXZ, phase; uniform float strength;
      varying vec3 place;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      vec2 local = position.xz;
      float amp = strength*(1.-smoothstep(55.,240.,max(abs(local.x),abs(local.y))));
      vec3 transformed = vec3(local.x+centerXZ.x, 0., local.y+centerXZ.y);
      transformed.y = amp*(sin(dot(local,vec2(.38,.13))+phase.x)+.42*cos(dot(local,vec2(-.24,.62))+phase.y));
      place=transformed;`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      objectNormal=vec3(0.,1.,0.);`);
    shader.fragmentShader = `uniform sampler2D reef,shore,noiseMap; uniform float drift,foamPhase,shine;
      uniform vec3 sunlight; varying vec3 place;
      float grain(vec2 p) { return texture2D(noiseMap,p/128.).r; }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=place.xz;
      vec3 eye=normalize(cameraPosition-place);
      float tile=grain(.048*p);
      float swell=grain(p*.65+drift*vec2(.32,.07));
      #if WATER == 2
        tile+=.45*grain(.21*p);
        vec2 warp=vec2(tile,grain(p*.09));
      #else
        vec2 warp=vec2(tile,1.-tile);
        tile*=1.45;
      #endif
      #if WATER > 0
        float detail=grain(p*2.4-drift*.27);
        swell+=.45*detail;
      #else
        swell*=1.45;
      #endif
      vec4 bed=texture2D(reef,(p+warp*11.-5.)/24000.+.5,1.2);
      float d=max(0.,256.-510.*texture2D(shore,p/vec2(6144,14336)+.5).a);
      float deep=smoothstep(0.,220.,d);
      vec3 seaColor=mix(vec3(.09,.75,.64),bed.rgb,smoothstep(0.,48.,d)*(.65+.35*bed.a));
      seaColor=mix(seaColor,bed.rgb,deep);
      float wave=sin(d*1.19+foamPhase+tile*3.);
      float foam=(1.-smoothstep(4.,22.,d))*smoothstep(1.45,2.,wave+swell);
      float edge=1.-smoothstep(6.,13.,d+2.*wave+tile);
      float grazing=pow(1.-abs(eye.y),4.);
      diffuseColor.rgb=mix(seaColor*(.78+tile*.2+swell*.13),vec3(.38,.69,.86),grazing*.72);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95),max(foam,edge*.63));
      diffuseColor.a=min(1.,mix(.47,.99,smoothstep(4.,48.,d))+.4*foam+.38*grazing);
      if(!gl_FrontFacing) diffuseColor.a=.48;
    `).replace('#include <opaque_fragment>',`
      #if WATER > 0
        #if WATER == 2
          float ripple=grain(p*.93+drift*.42)-.5;
        #else
          float ripple=detail-.5;
        #endif
        vec3 N=normalize(vec3((swell-.72)*.36,1.,ripple*.32));
        float spec=pow(max(0.,dot(reflect(-sunlight,N),vec3(eye.x,abs(eye.y),eye.z))),140.);
        float glint=shine*(1.-smoothstep(250.,1000.,length(cameraPosition-place)));
        outgoingLight+=vec3(1.,.92,.74)*glint*(spec*2.+.36*smoothstep(1.27,1.43,swell));
      #endif
      #include <opaque_fragment>`);
  };
  return {mat,sunlight,shine};
}
