import * as T from 'three';
import { superficie, distancia } from './parque.js';

const medio = ([x, z], [u, v]) => [(x + u) / 2, (z + v) / 2];
const largo = ([x, z], [u, v]) => Math.hypot(x - u, z - v);
export function equipamiento(a, poner) {
  const { d, suelo } = a,
    vertices = [],
    colores = [],
    indices = [],
    color = new T.Color();
  const metal = 0x384b48,
    madera = 0x926344,
    blanco = 0xece6d9;
  function punto(x, y, z) {
    vertices.push(x, suelo + y, z);
    colores.push(color.r, color.g, color.b);
  }
  function piso(p, h, c) {
    const g = superficie(p, [], h),
      k = vertices.length / 3;
    color.setHex(c);
    for (const i of g.index.array) indices.push(k + i);
    const b = g.attributes.position;
    for (let i = 0; i < b.count; i++) punto(b.getX(i), h, b.getZ(i));
    g.dispose();
  }
  function cara(a, b, c, d) {
    const i = vertices.length / 3;
    for (const p of [a, b, c, d]) punto(...p);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function tramo([x, z], [u, v], ancho, h, c, alto = 0) {
    const l = Math.hypot(u - x, v - z);
    if (!l) return;
    const dx = ((v - z) * ancho) / (2 * l),
      dz = ((x - u) * ancho) / (2 * l);
    color.setHex(c);
    const p = [
      [x + dx, h, z + dz],
      [u + dx, h, v + dz],
      [u - dx, h, v - dz],
      [x - dx, h, z - dz],
    ];
    cara(...p);
    if (alto)
      for (let i = 0; i < 4; i++) {
        const [a, b, f] = p[i],
          [j, k, m] = p[(i + 1) % 4];
        cara(p[i], p[(i + 1) % 4], [j, k - alto, m], [a, b - alto, f]);
      }
  }
  function caja(x, z, w, l, h, alto, c) {
    tramo([x - w / 2, z], [x + w / 2, z], l, h, c, alto);
  }
  function baranda(a, b, h) {
    for (const y of [0.48, 0.98]) tramo(a, b, 0.065, h + y, metal, 0.065);
    const n = Math.ceil(largo(a, b) / 3);
    for (let i = 0; i < n; i++)
      caja(a[0] + (i * (b[0] - a[0])) / n, a[1] + (i * (b[1] - a[1])) / n, 0.075, 0.075, h + 1, 1, metal);
  }
  for (const [, p, w, material, , , tipo] of [...d.senda, ...d.puente]) {
    const puente = d.puente.some((e) => e[1] === p);
    const c = puente
      ? madera
      : tipo === 'cycleway'
        ? 0x99594a
        : /asphalt|paved|concrete/.test(material)
          ? 0x999894
          : 0x999690;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i],
        l = largo(a, b);
      if (!l) continue;
      if (i > 1 && largo(p[i - 2], a)) {
        const [x, z] = a,
          [u, v] = p[i - 2],
          anterior = largo(p[i - 2], a);
        // Cerrar el ángulo exterior sin prolongar la cinta más allá del ancho.
        function junta(ancho, h, tinte) {
          color.setHex(tinte);
          const k = vertices.length / 3;
          punto(x, h, z);
          for (const r of [-ancho / 2, ancho / 2]) {
            punto(x + (r * (z - v)) / anterior, h, z + (r * (u - x)) / anterior);
            punto(x + (r * (b[1] - z)) / l, h, z + (r * (x - b[0])) / l);
          }
          indices.push(k, k + 1, k + 2, k, k + 3, k + 4);
        }
        if (!puente) junta(w + 0.42, 0.052, 0x81745e);
        junta(w, puente ? 0.16 : 0.07, c);
      }
      if (!puente) tramo(a, b, w + 0.42, 0.052, 0x81745e);
      tramo(a, b, w, puente ? 0.16 : 0.07, c, puente ? 0.3 : 0);
      if (puente)
        for (const lado of [-1, 1]) {
          const mover = ([x, z]) => [
            x + (lado * (a[1] - b[1]) * w) / (2 * l),
            z + (lado * (b[0] - a[0]) * w) / (2 * l),
          ];
          baranda(mover(a), mover(b), 0.16);
        }
    }
  }
  // Grupos de juncos estimados, dejando libres la mayoría de las vistas del agua.
  for (const [, p] of [...d.agua, ...d.isla])
    for (let i = 1; i < p.length; i++) {
      if (Math.sin(i * 1.3) < 0.15) continue;
      const [x, z] = p[i - 1],
        [u, v] = p[i];
      const cantidad = Math.min(108, Math.ceil(Math.hypot(x - u, z - v) * 6));
      for (let j = 0; j < cantidad; j++) {
        const t = (j + 0.5) / cantidad,
          b = x + t * (u - x) + 0.21 * Math.cos(j * 5.2),
          f = z + t * (v - z) + 0.18 * Math.sin(j * 2.1),
          h = 0.18 + 0.34 * Math.sin(j * 7 + i) ** 2;
        color.setHex(j % 2 ? 0x768345 : 0x8d964d);
        cara([b - 0.06, -0.37, f], [b + 0.06, -0.37, f], [b + 0.1, h, f + 0.15], [b + 0.08, h, f + 0.15]);
      }
    }
  // Embarcadero estimado. Las tablas cruzan la orilla y los pilotes bajan al fondo.
  for (let i = 0; i <= 28; i++) {
    const x = 76 - i * 0.25,
      z = -19 - (i * 5) / 28;
    tramo([x - 0.61, z + 0.86], [x + 0.61, z - 0.86], 0.29, 0.075, i % 3 === 0 ? 0x896442 : 0xa47b55, 0.15);
    if (i % 7 === 0)
      for (const lado of [-1, 1]) caja(x + lado * 0.57, z - lado * 0.8, 0.14, 0.14, 0.42, 2.9, madera);
  }
  for (const [, p] of d.reja) for (let i = 1; i < p.length; i++) baranda(p[i - 1], p[i], 0);
  for (const [, p] of d.plaza) piso(p, 0.061, 0xaaa49d);
  for (const [, p, tipo] of d.cancha) {
    piso(p, 0.08, tipo === 'beachvolleyball' ? 0xd8bf91 : tipo === 'tennis' ? 0x8f5d43 : 0x588457);
    for (let i = 1; i < p.length; i++) tramo(p[i - 1], p[i], 0.13, 0.105, blanco);
    if (p.length !== 5) continue;
    const k = largo(p[0], p[1]) < largo(p[1], p[2]) ? 0 : 1;
    const [u, v, b, c] = Array.from({ length: 4 }, (_, i) => p[(i + k) % 4]);
    tramo(medio(u, c), medio(v, b), 0.13, 0.11, blanco);
    if (!/soccer|futsal/.test(tipo)) {
      tramo(medio(u, c), medio(v, b), 0.04, tipo === 'tennis' ? 1 : 2.3, metal, 0.7);
      continue;
    }
    for (const [x, z] of [medio(u, v), medio(b, c)]) {
      const poste = (f) => [x + ((v[0] - u[0]) * f) / largo(u, v), z + ((v[1] - u[1]) * f) / largo(u, v)];
      for (const f of [-1.5, 1.5]) caja(...poste(f), 0.12, 0.12, 2.2, 2.2, blanco);
      tramo(poste(-1.5), poste(1.5), 0.12, 2.2, blanco, 0.12);
    }
  }
  for (const [id, p] of d.edificio) {
    const templo = id === 24237094,
      concha = id === 886809285,
      h = templo ? 9 : concha ? 7 : 3.7;
    piso(p, h, templo ? 0xe1d8bb : 0x884e38);
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i];
      if (templo || concha) caja(x, z, 0.54, 0.54, h, h, blanco);
      else tramo(p[i - 1], p[i], 0.26, h, 0xc09875, h);
    }
    if (templo) {
      caja(68, -220, 0.48, 0.48, 23, 15, blanco);
      caja(68, -220, 7, 0.49, 20, 0.55, blanco);
    }
  }
  // Estructura desmontable estimada, sin marcas ni espectáculo permanente.
  caja(442, -221, 33, 16, 1.4, 1.4, metal);
  for (const x of [427, 457]) for (const z of [-228, -214]) caja(x, z, 0.54, 0.54, 13, 13, metal);
  for (const lado of [-1, 1])
    for (let i = 0; i < 14; i++)
      caja(442 + lado * (i + 0.5) * 1.17, -221, 1.18, 17, 15 - i * 0.14, 0.26, blanco);
  for (const x of [430, 454]) for (let i = 0; i < 5; i++) caja(x, -213, 1.6, 1, 11 - i * 0.88, 0.8, 0x252529);
  for (let i = 0; i < 9; i++) tramo([429 + i * 3, -213], [429 + i * 3, -229], 0.095, 12.85, metal, 0.18);
  // Fondo opaco, cerchas, escaleras laterales y juntas del piso de la plaza.
  caja(442, -228, 30, 0.28, 12.95, 11.6, 0x20252b);
  caja(442, -227.7, 18, 0.15, 10.8, 8, 0x343b40);
  for (const lado of [-1, 1]) {
    for (let i = 0; i < 7; i++)
      caja(442 + lado * 14, -213 + i * 0.34, 2.3, 0.36, 1.37 - i * 0.18, 0.22, 0x817d77);
    for (let i = 0; i < 10; i++) {
      const x = 442 + lado * 15,
        y = 1.4 + i * 1.12;
      color.setHex(0x9da3a6);
      for (const signo of [-1, 1])
        cara(
          [x - 0.63 * signo, y, -213.7],
          [x + 0.63 * signo, y + 1.12, -213.7],
          [x + 0.63 * signo, y + 1.25, -213.7],
          [x - 0.63 * signo, y + 0.13, -213.7],
        );
    }
    caja(442 + lado * 15, -213.7, 1.55, 0.33, 13.16, 0.33, metal);
    for (let i = 0; i < 15; i++) caja(442 + lado * 18, -191 + i * 11, 0.16, 0.16, 1.1, 1.08, 0x646361);
  }
  for (let i = 0; i < 50; i++) tramo([424, -209 + i * 4], [460, -209 + i * 4], 0.045, 0.076, 0x6d6863);
  for (let i = 0; i < 10; i++) tramo([424 + i * 4, -209], [424 + i * 4, -12], 0.045, 0.077, 0x807973);
  for (const [, [[x, z]]] of d.entrada) {
    for (const lado of [-1, 1]) caja(x + lado * 3, z, 0.38, 0.38, 3.4, 3.4, metal);
    caja(x, z, 6.6, 0.5, 3.65, 0.5, 0x37654d);
  }
  for (const [id, p] of d.juego) {
    if (p.length < 3) continue;
    piso(p, 0.08, [0xc5986c, 0x588d9c, 0x846c62][id % 3]);
    const [x, z] = medio(p[0], p[Math.floor(p.length / 2)]);
    const radio = Math.min(12, distancia(x, z, p) * 0.93);
    const aro = (r, h, c) =>
      piso(
        Array.from({ length: 36 }, (_, j) => [
          x + r * Math.cos((j * Math.PI) / 18),
          z + r * Math.sin((j * Math.PI) / 18),
        ]),
        h,
        c,
      );
    if (id === 713413460 || id === 431476679) {
      aro(radio, 0.091, 0xbda789);
      for (let j = 0; j < 6; j++) {
        const ang = (j * Math.PI) / 3,
          u = x + Math.cos(ang) * radio * 0.69,
          v = z + Math.sin(ang) * radio * 0.68;
        const verde = j % 2 === 1;
        const puntoIsla = (k, r, h) => [
          u + r * Math.cos((k * Math.PI) / 12) * 3.1,
          h,
          v + r * Math.sin((k * Math.PI) / 12) * 2.05,
        ];
        for (let k = 0; k < 24; k++) {
          color.setHex(verde ? 0x849844 : 0x418f94);
          cara(
            puntoIsla(k, 1, 0.108),
            puntoIsla(k + 1, 1, 0.108),
            puntoIsla(k + 1, 0.55, verde ? 0.37 : 0.116),
            puntoIsla(k, 0.55, verde ? 0.37 : 0.116),
          );
          cara(
            puntoIsla(k, 0.55, verde ? 0.37 : 0.116),
            puntoIsla(k + 1, 0.55, verde ? 0.37 : 0.116),
            [u, verde ? 0.49 : 0.118, v],
            [u, verde ? 0.49 : 0.118, v],
          );
        }
        if (!verde && j === 2)
          for (let l = 0; l < 5; l++) {
            const alto = 1.05 + 0.19 * l;
            for (const lado of [-1, 1])
              caja(u - 1.6 + l * 0.8, v + lado * 0.48, 0.09, 0.09, alto, alto, 0x247a90);
            caja(u - 1.6 + l * 0.8, v, 0.11, 1.05, alto, 0.09, 0xf5b343);
          }
      }
      aro(radio * 0.35, 0.105, 0xbe5844);
    } else {
      aro(radio, 0.091, 0xe4ba63);
      aro(radio * 0.91, 0.097, id % 2 ? 0x4a9a93 : 0xb45740);
      aro(radio * 0.57, 0.102, 0x578aab);
    }
    if (radio > 6) {
      for (const lado of [-1, 1]) {
        const u = x + lado * radio * 0.66;
        caja(u, z, 0.15, 4.4, 2.55, 0.14, 0x2a7181);
        for (const f of [-1, 1]) {
          caja(u, z + 2 * f, 0.14, 0.14, 2.55, 2.55, 0xedad31);
          caja(u, z + 0.92 * f, 0.5, 0.72, 0.54, 0.1, 0xd4542a);
          for (const k of [-1, 1]) caja(u, z + 0.92 * f + 0.31 * k, 0.034, 0.034, 2.5, 2, metal);
        }
      }
    }
    if (id % 3 === 1) {
      // Red de trepa de planta circular.
      for (let j = 0; j < 16; j++) {
        const ang = (j * Math.PI) / 8,
          u = Math.cos(ang),
          v = Math.sin(ang);
        color.setHex(0xc64928);
        cara(
          [x + 0.08, 3.25, z],
          [x - 0.08, 3.25, z],
          [x + u * radio * 0.65 - 0.04, 0.12, z + v * radio * 0.65],
          [x + u * radio * 0.65 + 0.04, 0.12, z + v * radio * 0.65],
        );
        for (let k = 1; k <= 5; k++) {
          const r = (radio * 0.65 * k) / 6;
          tramo(
            [x + u * r, z + v * r],
            [x + r * Math.cos(ang + Math.PI / 8), z + r * Math.sin(ang + Math.PI / 8)],
            0.045,
            3.25 - k * 0.52,
            0xe6ad41,
            0.045,
          );
        }
      }
      caja(x, z, 0.22, 0.22, 3.42, 3.42, 0x337581);
      continue;
    }
    color.setHex(0xf4b240);
    cara(
      [x - 0.51, 1.25, z - 1],
      [x + 0.51, 1.25, z - 1],
      [x + 0.51, 0.15, z - 3.3],
      [x - 0.51, 0.15, z - 3.3],
    );
    for (const lado of [-1, 1])
      for (let j = 0; j < 9; j++) caja(x + lado, z - 1 + j * 0.25, 0.055, 0.055, 2.07, 0.85, 0xeda737);
    for (const i of [-1, 1]) for (const j of [-1, 1]) caja(x + i, z + j, 0.13, 0.13, 2.8, 2.8, 0x288aaa);
    caja(x, z, 2.4, 2.4, 2.9, 0.22, 0xe6a735);
    caja(x, z, 2.2, 2.2, 1.25, 0.21, 0xd35635);
    for (let i = 0; i < 7; i++) caja(x + 1 + i * 0.3, z, 0.35, 0.85, 1.25 - i * 0.17, 0.16, 0xe6a735);
  }
  for (const [x, z] of a.bancas) {
    for (const u of [-0.68, 0.68]) {
      caja(x + u, z, 0.11, 0.48, 0.45, 0.45, metal);
      caja(x + u, z + 0.29, 0.07, 0.07, 0.95, 0.62, metal);
    }
    for (let i = 0; i < 4; i++) caja(x, z - 0.21 + i * 0.14, 1.86, 0.123, 0.49, 0.07, madera);
    for (const h of [0.71, 0.91]) caja(x, z + 0.25, 1.86, 0.08, h, 0.16, madera);
  }
  for (const [, [[x, z]]] of d.basura) caja(x, z, 0.52, 0.52, 0.93, 0.93, metal);
  for (const [, [[x, z]]] of d.luz) {
    caja(x, z, 0.11, 0.11, 5, 5, metal);
    caja(x, z, 0.78, 0.42, 5.1, 0.2, blanco);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colores, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 lugar;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
     lugar=position;`,
      );
    s.fragmentShader =
      `varying vec3 lugar;
     float grano(vec2 p){return fract(sin(dot(floor(p),vec2(12.1,77.3)))*19127.);}
     ` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
     float arena=grano(lugar.xz*42.);
     if(abs(lugar.y-${suelo + 0.052})<.001 && grano(lugar.xz*13.)<.41)discard;
     float nube=sin(lugar.x*.73+sin(lugar.z*2.1))*cos(lugar.z*.6);
     diffuseColor.rgb*=.82+.30*arena+.09*nube;
     if(abs(lugar.y-${suelo + 0.07})<.001 && min(fract(lugar.x*.4),fract(lugar.z*.4))<.006)diffuseColor.rgb*=.73;`,
      );
  };
  poner('Equipamiento', g, material);
}
