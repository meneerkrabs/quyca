import * as T from 'three';

// Una máscara de 96 m compartida por terreno y pavimento. La clave es el
// objeto estable de calidad, no el nivel que cambia durante la partida.
const masks = new WeakMap();
const span = 96, pixels = 384;
export function contact(gfx, create = true) {
  if (!gfx) return;
  if (create && !masks.has(gfx)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = pixels;
    const map = new T.CanvasTexture(canvas);
    map.flipY = map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    masks.set(gfx, { map, center: new T.Vector2(1e6, 1e6) });
  }
  return masks.get(gfx);
}

// El lote lejano conserva las fachadas con el retiro real de la vía.
// Guardar solo sus aristas inferiores antes de liberar la copia de CPU.
export function foundations({ attrs, index }) {
  const p = attrs.position.array, path = new Path2D();
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i+1] * 3, c = index[i+2] * 3;
    if (p[a+1] < p[b+1] && p[b+1] === p[c+1]) {
      path.moveTo(p[a], p[a+2]);
      path.lineTo(p[c], p[c+2]);
    }
  }
  return path;
}

export function paintContact({ map, center }, blocks, player) {
  if (Math.max(Math.abs(player.x-center.x), Math.abs(player.z-center.y)) < 16) return;
  center.set(Math.round(player.x), Math.round(player.z));
  const ctx = map.image.getContext('2d'), scale = pixels / span;
  ctx.resetTransform();
  ctx.clearRect(0, 0, pixels, pixels);
  ctx.setTransform(scale, 0, 0, scale, pixels/2-center.x*scale, pixels/2-center.y*scale);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.17)';
  for (const block of blocks.values()) {
    if (!block.near.visible) continue;
    for (const width of [2, 1.25, .65]) {
      ctx.lineWidth = width;
      ctx.stroke(block.path);
    }
  }
  map.needsUpdate = true;
}

export function groundShadows(material, mask) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + (mask ? ':contacto' : ':suelo');
  if (mask) material.userData.contact = mask.map;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    // El suelo no proyecta sombra. No necesita la separación de las caras
    // que se sombrean a sí mismas, sobre todo cuando el sol está bajo.
    shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>',
      T.ShaderChunk.shadowmap_vertex.replace('shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias', 'vec3(0.)'));
    if (!mask) return;
    shader.uniforms.contactMap = { value: mask.map };
    shader.uniforms.contactCenter = { value: mask.center };
    shader.vertexShader = 'varying vec2 suelo;\n' + shader.vertexShader.replace('#include <project_vertex>',
      `suelo = position.xz;
       #include <project_vertex>`);
    shader.fragmentShader = `varying vec2 suelo;
      uniform sampler2D contactMap;
      uniform vec2 contactCenter;
      ${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
        vec2 delta = (suelo-contactCenter)/${span}.;
        float fadeContact = 1.-smoothstep(.37,.49,max(abs(delta.x),abs(delta.y)));
        outgoingLight *= 1.-fadeContact*texture2D(contactMap,delta+.5).a;
        #include <opaque_fragment>`);
  };
}
