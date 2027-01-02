import * as T from 'three';

export const oscuridad = hora => T.MathUtils.smoothstep(Math.abs(hora - 12), 5.4, 6.7);
export function horaPedida(q, normal) {
  const h = Number(q.get('hora'));
  return q.get('hora') && h >= 0 && h < 24 ? h : normal;
}

// Compartir los haces con ambos pavimentos sin guardar referencias a los actores.
const campos = new WeakMap();
export function campo(clock) {
  if (!campos.has(clock)) campos.set(clock, {
    haces: { value: Array.from({ length: 4 }, () => new T.Vector4(0, -1e5, 0, 0)) },
    nocheVia: { value: 0 },
  });
  return campos.get(clock);
}
export function trafico(ctx, autos) {
  const { haces, nocheVia } = campo(ctx.clock);
  nocheVia.value = oscuridad(ctx.clock.hours);
  if (!nocheVia.value) return;
  const x = ctx.player.x, z = ctx.player.z, origen = ctx.origen;
  const cerca = autos.filter(a => a.modelo !== 'bici' && (a.x-x)**2+(a.z-z)**2 < 65**2);
  const d = a => (a.x-x)**2+(a.z-z)**2;
  cerca.sort((a,b) => d(a)-d(b));
  haces.value.forEach((v,i) => {
    const a = cerca[i];
    if (!a) return v.set(0,-1e5,0,0);
    v.set(a.x-(origen?.x ?? 0), a.y ?? ctx.world.height(a.x,a.z), a.z-(origen?.z ?? 0), Math.atan2(a.dx,a.dz));
  });
}

export function iluminar(mat, clock) {
  const previo = mat.onBeforeCompile, clave = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => clave + ':haces';
  mat.onBeforeCompile = (s, gl) => {
    previo.call(mat,s,gl);
    Object.assign(s.uniforms,campo(clock));
    s.vertexShader = 'varying vec3 calle;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n calle=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 calle; uniform vec4 haces[4]; uniform float nocheVia;\n' +
      s.fragmentShader.replace('#include <opaque_fragment>', `
      if(nocheVia>0. && length(vViewPosition)<105.) {
        for(int i=0;i<4;i++) {
          vec3 delta=calle-haces[i].xyz;
          vec2 eje=vec2(sin(haces[i].w),cos(haces[i].w));
          float f=dot(delta.xz,eje), lado=dot(delta.xz,vec2(eje.y,-eje.x));
          float haz=smoothstep(1.,3.,f)*(1.-smoothstep(5.,24.,f));
          haz*=1.-smoothstep(.15,1.,abs(lado)/max(1.,1.+.29*f));
          outgoingLight+=nocheVia*haz*(1.-smoothstep(1.,4.,abs(delta.y)))*diffuseColor.rgb*vec3(1.6,1.42,1.1);
        }
      }
      #include <opaque_fragment>`);
  };
}
