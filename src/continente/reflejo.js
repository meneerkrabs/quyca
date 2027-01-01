import * as T from 'three';

// Dos metros por texel. R: altura de copa, G: proximidad a la orilla, B: verdor.
// Consultar este mapa evita otra cámara con una segunda pasada de toda Bogotá.
export function espejo(d) {
  const n = 512,
    datos = new Uint8Array(n * n * 4);
  function mancha(x, z, r, c, v) {
    const u = (x + 512) / 2,
      vv = (z + 400) / 2;
    for (let i = Math.max(0, Math.floor(u - r)); i < Math.min(n, u + r); i++)
      for (let j = Math.max(0, Math.floor(vv - r)); j < Math.min(n, vv + r); j++) {
        const f = 1 - ((i + 0.5 - u) ** 2 + (j + 0.5 - vv) ** 2) / (r * r),
          k = 4 * (j * n + i) + c;
        if (f > 0) datos[k] = Math.max(datos[k], Math.round(v * (c === 1 ? f * f : Math.sqrt(f))));
      }
  }
  for (const [id, [[x, z]]] of d.arbol) {
    const k = Math.abs((id * 16807) % 2147483647),
      h = 7 + 12 * Math.abs(Math.sin(k)) + (k % 3 === 1 ? 4 : 0);
    mancha(x, z, h * 0.22, 0, h * 10);
    mancha(x, z, h * 0.24, 2, 90 + (k % 155));
  }
  for (const [, p] of [...d.agua, ...d.isla])
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        u = p[i][0] - x,
        v = p[i][1] - z,
        l = Math.hypot(u, v);
      for (let j = 0; j < l; j++) mancha(x + (j * u) / l, z + (j * v) / l, 2.6, 1, 255);
    }
  const mapa = new T.DataTexture(datos, n, n);
  mapa.minFilter = mapa.magFilter = T.LinearFilter;
  mapa.needsUpdate = true;
  return mapa;
}
export function reflejo(agua, d, tiempo) {
  const mapa = espejo(d);
  agua.addEventListener('dispose', () => mapa.dispose());
  agua.onBeforeCompile = (s) => {
    s.uniforms.segundos = tiempo;
    s.uniforms.dosel = { value: mapa };
    s.vertexShader =
      'varying vec2 sitio; varying vec3 rayo;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
   sitio=position.xz; rayo=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;`,
      );
    s.fragmentShader =
      `uniform float segundos;uniform sampler2D dosel; varying vec2 sitio; varying vec3 rayo;
    float azar(vec2 p){return fract(sin(dot(p,vec2(77.2,21.1)))*31751.);}
    float oleaje(vec2 p){vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
     return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+1.),f.x),f.y);}
    ` +
      s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
    vec2 m=(sitio+vec2(512.,400.))/1024.;
    float playa=texture2D(dosel,m).g;
    vec2 onda=vec2(oleaje(sitio*vec2(2.7,8.)+segundos*.67),oleaje(sitio*vec2(5.,1.7)-segundos*.42))-.5;
    onda+=.39*(oleaje(sitio*vec2(.36,1.4)+segundos*.34)-.5);
    vec3 v=normalize(rayo);float ang=abs(v.y+onda.x*.074);
    vec2 dir=normalize(v.xz+onda*.038);
    float copa=0.,tono=0.;
    for(int i=0;i<18;i++){
      float paso=float(i)*1.32+1.;paso*=paso;
      if(paso*ang>24.)break;
      vec3 dato=texture2D(dosel,m+paso*dir/1024.).rgb;
      float sombra=smoothstep(.0,5.,dato.r*25.5-paso*ang);
      if(sombra>copa){copa=sombra;tono=dato.b;}
    }
    vec3 cielo=mix(vec3(.51,.63,.67),vec3(.19,.38,.58),ang);
    cielo+=.12*oleaje(dir*7.+vec2(ang*13.,0.));
    vec3 imagen=mix(cielo,vec3(.042,.067,.039)+tono*vec3(.069,.115,.046),copa);
    vec3 fondo=mix(vec3(.048,.111,.092),vec3(.24,.208,.127),playa);
    diffuseColor.rgb=mix(fondo,imagen,.17+.49*pow(1.-min(1.,ang),3.))*(.94+.17*onda.y);
    normal=normalize(normal+vec3(.095*onda.x,.089*onda.y,0.));`,
      );
  };
}
