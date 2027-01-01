import * as T from 'three';

export function pradera(material) {
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 campo;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      campo=position.xz;`,
      );
    s.fragmentShader =
      `varying vec2 campo;
      float semilla(vec2 p){return fract(sin(dot(p,vec2(41.23,23.57)))*43758.5453);}
      float ruido(vec2 p){vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
        return mix(mix(semilla(i),semilla(i+vec2(1,0)),f.x),mix(semilla(i+vec2(0,1)),semilla(i+1.),f.x),f.y);}
      ` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float hierba=.5*ruido(campo*.065)+.26*ruido(campo*.32)+.12*ruido(campo*2.)+.12*ruido(campo*26.);
        diffuseColor.rgb*=.55+hierba*.78;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.30,.14),smoothstep(.59,.94,hierba)*.72);`,
      );
  };
}

// Siluetas aproximadas de nogal, pino romerón y yarumo. Las especies por individuo son estimadas.
export function arboleda(a, grupo, tiempo) {
  const n = a.d.arbol.length,
    matriz = new T.Object3D(),
    color = new T.Color();
  const hojas = new T.MeshLambertMaterial({ flatShading: true });
  hojas.onBeforeCompile = (s) => {
    s.uniforms.segundos = tiempo;
    s.vertexShader =
      'uniform float segundos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float brote=fract(sin(dot(position,vec3(36.4,21.6,76.3))+instanceMatrix[3].z)*1200.);
      transformed*=.85+.34*brote;
      transformed.x+=.022*sin(segundos*1.6+instanceMatrix[3].x*.4+position.y)*(.7+position.y);`,
      );
  };
  const sombra = new T.MeshBasicMaterial({ transparent: true, opacity: 0.39, depthWrite: false });
  sombra.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 solar;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      solar=position.xz;`,
      );
    s.fragmentShader =
      'varying vec2 solar;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      diffuseColor.a*=1.-smoothstep(.24,1.,length(solar));`,
      );
  };
  function lote(nombre, g, m, max) {
    const l = new T.InstancedMesh(g, m, max);
    l.name = nombre;
    l.count = 0;
    grupo.add(l);
    return l;
  }
  const troncos = lote('Troncos', new T.CylinderGeometry(0.15, 0.24, 1, 6), new T.MeshLambertMaterial(), n);
  const lejos = lote('Bosque', new T.IcosahedronGeometry(1), hojas, n);
  const cerca = lote('Copas', new T.IcosahedronGeometry(1, 1), hojas, 6 * n);
  const sombras = lote('Sombras', new T.CircleGeometry(1, 10).rotateX(-Math.PI / 2), sombra, n);
  function poner(l, x, y, z, u, v, w, tinte, angulo) {
    matriz.position.set(x, a.suelo + y, z);
    matriz.scale.set(u, v, w);
    matriz.rotation.y = angulo;
    matriz.updateMatrix();
    l.setMatrixAt(l.count, matriz.matrix);
    l.setColorAt(l.count++, color.setHex(tinte));
  }
  const individuos = a.d.arbol.map(([id, [[x, z]]]) => {
    const k = Math.abs((id * 16807) % 2147483647),
      f = Math.abs(Math.sin(k)),
      tipo = k % 3;
    const h = 7 + f * 12 + (tipo === 1 ? 4 : 0),
      r = h * [0.35, 0.2, 0.3][tipo];
    const tinte = [0x436438, 0x274b36, 0x56724a, 0x456133, 0x345432, 0x5b713e][k % 6];
    poner(troncos, x, h * 0.32, z, 1, h * 0.64, 1, 0x655343, k);
    poner(sombras, x - h * 0.2, 0.047, z - h * 0.16, r * 1.7, 1, r * 1.32, 0x16291a, 0.7);
    return { x, z, k, h, r, tinte, tipo };
  });
  let px = Infinity,
    pz = Infinity;
  return (p) => {
    const x0 = p.x - a.d.origen[0],
      z0 = p.z - a.d.origen[1];
    if (Math.hypot(px - x0, pz - z0) < 14) return;
    px = x0;
    pz = z0;
    cerca.count = lejos.count = 0;
    for (const { x, z, k, h, r, tinte, tipo } of individuos) {
      if ((px - x) ** 2 + (pz - z) ** 2 > 85 ** 2)
        poner(lejos, x, h * 0.74, z, r, h * 0.39, r * 0.92, tinte, k);
      else
        for (let i = 0; i < 6; i++) {
          const ang = k + i * 2.4,
            u = tipo === 1 ? 0.15 : 0.56,
            b = tipo === 1 ? 1 - i * 0.11 : 0.7;
          poner(
            cerca,
            x + Math.sin(ang) * r * u,
            h * (0.55 + i * 0.065),
            z + Math.cos(ang) * r * u,
            r * b,
            h * (tipo === 1 ? 0.18 : 0.155),
            r * b,
            tinte,
            ang,
          );
        }
    }
    for (const m of [cerca, lejos]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  };
}
