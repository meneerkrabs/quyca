import * as T from 'three';

// EXT_clip_control cambia la proyección, no convierte el búfer de 24 bits del
// canvas en flotante. D32F exige otro pase y tráfico de memoria en GPU de teselas.
export function renderer(ctx, requested) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: ctx.gfx.antialias, alpha: true });
  const reverse = requested === 'omgekeerd' && !!context?.getExtension('EXT_clip_control');
  const log = !reverse && requested !== 'gewoon';
  const gl = new T.WebGLRenderer({ canvas, context, antialias: ctx.gfx.antialias,
    logarithmicDepthBuffer: log, reversedDepthBuffer: reverse });
  ctx.gfx.depth = reverse ? 'omgekeerd' : log ? 'log' : 'gewoon';
  ctx.renderer = gl;
  ctx.draw = () => gl.render(ctx.scene, ctx.camera);
  if (!reverse) return gl;

  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.FloatType), colorSpace: T.SRGBColorSpace,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
    map: target.texture, depthTest: false, depthWrite: false,
  }));
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  camera.position.z = 1;
  gl.info.autoReset = false;
  ctx.draw = () => {
    gl.info.reset();
    target.setSize(canvas.width, canvas.height);
    gl.setRenderTarget(target);
    gl.render(ctx.scene, ctx.camera);
    gl.setRenderTarget(null);
    gl.render(quad, camera);
  };
  return gl;
}
