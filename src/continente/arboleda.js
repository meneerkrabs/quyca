import { inside } from '../world.js';
import { distancia as distanciaAlBorde } from './parque.js';
import * as T from 'three';

const ruido = `
      float semilla(vec2 p){return fract(sin(dot(p,vec2(41.23,23.57)))*43758.5453);}
      float ruido(vec2 p){vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
        return mix(mix(semilla(i),semilla(i+vec2(1,0)),f.x),mix(semilla(i+vec2(0,1)),semilla(i+1.),f.x),f.y);}
`;

// El origen visual cambia de 512 en 512 m. Repetir el ruido, no desplazarlo
// con la cámara. Reducir el grano a distancia para evitar el centelleo.
export function firme(material) {
  material.defaultAttributeValues = { borde: [0] };
  material.onBeforeCompile = s => {
    const datos = 'varying vec2 campo; varying float orilla;\n';
    s.vertexShader = datos + 'attribute float borde;\n' + s.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
        campo = position.xz + modelMatrix[3].xz;
        orilla = abs(borde) < .5 ? 0. : borde;`);
    s.fragmentShader = datos + ruido + s.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
        vec2 p = mod(campo,512.);
        float cerca = 1.-smoothstep(.045,.22,length(fwidth(campo)));
        float grano = (ruido(p*16.)-.5)*cerca;
        float mancha = ruido(p*.18)-.5;
        float pasto = smoothstep(.025,.12,vColor.g-vColor.r);
        diffuseColor.rgb *= 1.+(.22+.29*pasto)*mancha+(.24+.39*pasto)*grano;
        float polvo = smoothstep(.81,.998,abs(orilla)+grano*.08);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.25,.18,.104),polvo*.39);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.28,.205,.084),pasto*.42*smoothstep(.08,.45,mancha+grano*.32));`);
  };
}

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
      ${ruido}
      ` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float hierba=.5*ruido(campo*.065)+.26*ruido(campo*.32)+.12*ruido(campo*2.)+.12*ruido(campo*26.);
        float calva=smoothstep(.54,.79,ruido(campo*.19)*.55+ruido(campo*.72)*.32+ruido(campo*16.)*.13);
        diffuseColor.rgb*=.29+hierba*1.14;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.17,.095),calva*.7);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.30,.14),smoothstep(.59,.94,hierba)*.72);`,
      );
  };
}

// Una copa por árbol, con tres planos en estrella y ramas de sección decreciente.
// El atlas y el color son comunes a todas las distancias, solo cambia el detalle de la madera.
export function arboleda(a, grupo, tiempo) {
  const n = a.d.arbol.length,
    matriz = new T.Object3D(),
    color = new T.Color();
  const mapa =
    typeof document === 'undefined'
      ? new T.Texture()
      : new T.TextureLoader().load('./data/parques/copas.webp');
  mapa.colorSpace = T.SRGBColorSpace;
  const hojas = new T.MeshBasicMaterial({ map: mapa, alphaTest: 0.31, side: T.DoubleSide });
  hojas.addEventListener('dispose', () => mapa.dispose());
  hojas.onBeforeCompile = (s) => {
    s.uniforms.segundos = tiempo;
    s.vertexShader =
      'uniform float segundos; attribute vec2 sector;\n' +
      s.vertexShader
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
    vMapUv=(uv*.992+.004+sector)/vec2(3.,2.);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
    transformed.x+=.011*sin(segundos*1.25+instanceMatrix[3].x*.75+position.y*3.)*uv.y;`,
        );
  };
  const corteza = new T.MeshLambertMaterial();
  corteza.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 madera;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      madera=position;`,
      );
    s.fragmentShader =
      'varying vec3 madera;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p=vec2((madera.x+madera.z)*23.,madera.y*95.);
      float costra=fract(sin(dot(floor(p),vec2(12.37,56.74)))*25191.);
      float a=atan(madera.z,madera.x)*11.+sin(madera.y*33.)+2.*sin(madera.y*11.+madera.x*6.)+costra;
      diffuseColor.rgb*=.82+.31*costra;
      diffuseColor.rgb*=.85+.12*sin(a)+.13*cos(2.7*a+madera.y*27.)+.11*sin(a*5.+sin(madera.y*47.));`,
      );
  };
  const sombra = new T.MeshBasicMaterial({ transparent: true, opacity: 0.56, depthWrite: false });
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
      float moteado=sin(solar.x*31.)*cos(solar.y*18.)+sin(dot(solar,vec2(47.,53.)));
      diffuseColor.a*=(.85+.12*moteado)*(1.-smoothstep(.29,1.,length(solar)+.05*moteado));`,
      );
  };
  function lote(nombre, g, m, max) {
    const l = new T.InstancedMesh(g, m, max);
    l.name = nombre;
    l.count = 0;
    grupo.add(l);
    return l;
  }

  const fuste = new T.CylinderGeometry(0.24, 0.92, 1, 8, 4, true);
  const pos = fuste.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) + 0.5,
      x = pos.getX(i),
      z = pos.getZ(i);
    const radio = 1 + 0.38 * Math.exp(-h * 12) + 0.082 * Math.sin(Math.atan2(z, x) * 5 + h * 3);
    pos.setXYZ(i, x * radio + 0.49 * Math.sin(h * 6.28), h - 0.5, z * radio + 0.24 * Math.sin(h * 9.42));
  }
  fuste.computeVertexNormals();
  const lejanos = lote('Troncos lejanos', new T.CylinderGeometry(0.27, 0.94, 1, 5, 1, true), corteza, n);
  const troncos = lote('Troncos', fuste, corteza, n);
  const ramas = lote('Ramas', new T.CylinderGeometry(0.26, 1, 1, 5, 1, true), corteza, 6000);
  const g = new T.BufferGeometry(),
    puntos = [],
    uv = [],
    indices = [];
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI) / 3,
      u = Math.cos(ang) * 0.5,
      v = Math.sin(ang) * 0.5,
      k = i * 4;
    puntos.push(-u, 0, -v, u, 0, v, u * 0.94, 0.99, v * 0.94, -u * 1.02, 1, -v * 1.02);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(puntos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  const sector = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2);
  g.setAttribute('sector', sector);
  const bosque = lote('Bosque', g, hojas, n);
  const sombras = lote('Sombras', new T.CircleGeometry(1, 9).rotateX(-Math.PI / 2), sombra, n);
  function poner(l, x, y, z, u, v, w, tinte, angulo, inclina = 0) {
    matriz.position.set(x, a.suelo + y, z);
    matriz.scale.set(u, v, w);
    matriz.rotation.set(0, angulo, inclina, 'YXZ');
    matriz.updateMatrix();
    l.setMatrixAt(l.count, matriz.matrix);
    l.setColorAt(l.count++, color.setHex(tinte));
  }
  const individuos = [];
  const eje = new T.Vector3(0, 1, 0),
    direccion = new T.Vector3();
  function rama(x, y, z, u, h, v, radio, tinte) {
    if (ramas.count >= ramas.instanceMatrix.count) return;
    direccion.set(u - x, h - y, v - z);
    matriz.position.set((x + u) / 2, a.suelo + (h + y) / 2, (z + v) / 2);
    matriz.scale.set(radio, direccion.length(), radio);
    matriz.quaternion.setFromUnitVectors(eje, direccion.normalize());
    matriz.updateMatrix();
    ramas.setMatrixAt(ramas.count, matriz.matrix);
    ramas.setColorAt(ramas.count++, color.setHex(tinte));
  }
  for (const [id, [[x, z]]] of a.d.arbol) {
    const k = Math.abs((id * 16807) % 2147483647),
      f = Math.abs(Math.sin(k));
    const tipo = k % 2 && distanciaAlBorde(x, z, a.d.agua[0][1]) < 14 ? 3 : k % 3,
      h = 7 + f * 12 + (tipo === 1 ? 4 : 0),
      r = h * [0.38, 0.21, 0.43, 0.46][tipo];
    const ancho = 0.13 + 0.12 * f,
      angulo = (k % 628) / 100,
      inclinacion = 0.085 * Math.sin(k * 0.7);
    const madera = [0x725a48, 0x4e433a, 0x716859, 0x635549][k % 4];
    const ux = -Math.cos(angulo) * inclinacion * h,
      uz = Math.sin(angulo) * inclinacion * h;
    const variante = (tipo === 0 || tipo === 2) && Math.sin(k * 3.71) > 0 ? 4 + tipo / 2 : tipo;
    sector.setXY(bosque.count, variante % 3, 1 - Math.floor(variante / 3));
    poner(
      bosque,
      x + ux * 0.32,
      h * 0.19,
      z + uz * 0.32,
      r * (2.44 + 0.34 * Math.sin(k)),
      h * (0.86 + 0.07 * Math.cos(k)),
      r * (2.49 + 0.31 * Math.cos(k)),
      [0xd1d5d0, 0xfaf1d4, 0xffffff, 0xc2c7af][k % 4],
      angulo,
      inclinacion,
    );
    poner(sombras, x - h * 0.16, 0.047, z - h * 0.13, r * 1.7, 1, r * 1.35, 0x16291a, 0.7);
    individuos.push({ x, z, k, h, r, ux, uz, madera, tipo, ancho, angulo, inclinacion });
  }
  let px = Infinity,
    pz = Infinity;
  return (p) => {
    const x0 = p.x - a.d.origen[0],
      z0 = p.z - a.d.origen[1];
    if (Math.hypot(px - x0, pz - z0) < 5) return;
    px = x0;
    pz = z0;
    troncos.count = lejanos.count = ramas.count = 0;
    for (const { x, z, k, h, r, ux, uz, madera, tipo, ancho, angulo, inclinacion } of individuos) {
      const distancia = Math.hypot(px - x, pz - z);
      poner(
        distancia < 100 ? troncos : lejanos,
        x + ux * 0.31,
        h * 0.31,
        z + uz * 0.31,
        ancho,
        h * 0.62,
        ancho,
        madera,
        angulo,
        inclinacion,
      );
      if (distancia > 125) continue;
      const factor = Math.min(1, (125 - distancia) / 45);
      if (distancia < 35)
        for (let i = 0; i < 5; i++) {
          const ang = k + i * 1.25;
          rama(
            x,
            0.23,
            z,
            x + 0.55 * Math.sin(ang),
            -0.09,
            z + 0.55 * Math.cos(ang),
            0.17 * Math.min(1, (35 - distancia) / 12),
            madera,
          );
        }
      for (let i = 0; i < 7; i++) {
        const f = 0.22 + i * 0.047,
          ang = k + i * 2.4,
          u = Math.cos(ang) * r,
          v = Math.sin(ang) * r;
        const alto = h * (f + (tipo === 1 ? 0.05 : 0.15) + 0.035 * Math.sin(k + i)),
          b = x + ux * f,
          c = z + uz * f;
        rama(b, h * f, c, b + u * 0.47, alto, c + v * 0.47, 0.105 * factor, madera);
        if (distancia < 64)
          for (const lado of [-1, 1])
            rama(
              b + u * 0.42,
              alto - h * 0.014,
              c + v * 0.42,
              b + u * 0.73 + v * 0.18 * lado,
              alto + h * 0.11,
              c + v * 0.73 - u * 0.18 * lado,
              0.045 * Math.min(1, (64 - distancia) / 22),
              madera,
            );
      }
    }
    for (const lote of [troncos, lejanos]) {
      lote.instanceMatrix.needsUpdate = true;
      if (lote.instanceColor) lote.instanceColor.needsUpdate = true;
      lote.computeBoundingSphere();
    }
    ramas.instanceMatrix.needsUpdate = true;
    if (ramas.instanceColor) ramas.instanceColor.needsUpdate = true;
    ramas.computeBoundingSphere();
  };
}
// Placas en coordenadas estables: las hojas no siguen a la cámara al caminar.
export function sotobosque(a, grupo) {
  const geo = new T.BufferGeometry();
  const p = [];
  for (let j = 0; j < 5; j++) {
    const u = Math.sin(j * 2.4),
      v = Math.cos(j * 2.4);
    p.push(u * 0.05, 0, v * 0.05, u * 0.05 + 0.016, 0, v * 0.05 + 0.012, u * 0.11, 0.08 + 0.02 * j, v * 0.14);
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  const hierba = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }), 4608);
  hierba.name = 'Hierba';
  grupo.add(hierba);
  const o = new T.Object3D(),
    c = new T.Color();
  let px, pz;
  return (player) => {
    const x0 = Math.floor((player.x - a.d.origen[0]) / 4) * 4,
      z0 = Math.floor((player.z - a.d.origen[1]) / 4) * 4;
    if (px === x0 && pz === z0) return;
    px = x0;
    pz = z0;
    hierba.count = 0;
    const sendas = a.d.senda.filter(([, p]) => distanciaAlBorde(px, pz, p) < 32);
    const anillos = [...a.d.juego, ...a.d.plaza, ...a.d.agua, ...a.d.edificio].filter(
      ([, p]) => distanciaAlBorde(px, pz, p) < 35 || inside(px, pz, p),
    );
    for (let i = px - 18; i < px + 18; i++)
      for (let j = pz - 18; j < pz + 18; j++) {
        if (!inside(i, j, a.d.borde) || anillos.some(([, p]) => inside(i, j, p))) continue;
        let semilla = (Math.imul(i, 1773959) ^ Math.imul(j, 2579611)) >>> 0;
        const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
        const borde = sendas.reduce(
          (d, [, p, w]) => Math.min(d, distanciaAlBorde(i + 0.5, j + 0.5, p) - w * 0.5),
          Infinity,
        );
        for (let k = 0; k < 3; k++) {
          const x = i + azar(),
            z = j + azar(),
            hoja = k === 0 || borde < 0.5;
          const f = Math.min(1, (18 - Math.hypot(px - x, pz - z)) / 5);
          if (f <= 0 || (borde < -1 && azar() > 0.07)) continue;
          o.position.set(x, a.suelo + (hoja && borde < 0.5 ? 0.074 : 0.028), z);
          o.scale.set(hoja ? 0.53 : 1, hoja ? 0.04 : f * (0.26 + 0.72 * azar()), hoja ? 0.47 : 1);
          o.rotation.y = azar() * 6.28;
          o.updateMatrix();
          hierba.setMatrixAt(hierba.count, o.matrix);
          hierba.setColorAt(
            hierba.count++,
            c.setHex(hoja ? 0x856130 : 0x728641).multiplyScalar(0.5 + azar() * 0.74),
          );
        }
      }
    hierba.instanceMatrix.needsUpdate = true;
    if (hierba.instanceColor) hierba.instanceColor.needsUpdate = true;
    hierba.computeBoundingSphere();
  };
}
