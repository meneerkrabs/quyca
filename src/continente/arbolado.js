import * as T from 'three';
import { region } from './region.js';

// En el trabajador: no desplazar ni modificar los obstáculos del mapa.
export function plantar(t, g, x, z, visibles) {
  const puntos = [];
  for (const [i, a] of g.trees.entries()) {
    const via = t.plataforma?.via(a.x, a.z);
    if (via?.width >= 3 && !via.bridge && !via.tunnel) continue;
    if (!t.plataforma && g.tramos.some(([r, [u,v], [b,c]]) => {
      if (r.width < 3 || r.bridge || r.tunnel) return false;
      const dx = b-u, dz = c-v, X = a.x-u, Z = a.z-v;
      const f = Math.max(0, Math.min(1, (X*dx+Z*dz)/(dx*dx+dz*dz || 1)));
      return Math.hypot(X-dx*f, Z-dz*f) < r.width/2+a.r;
    })) continue;
    visibles?.push(i);
    puntos.push(a.x-x, t.height(a.x, a.z), a.z-z);
  }
  return new Float32Array(puntos);
}

// Altura, diámetro relativo, sector del atlas y tinte. Especies estimadas,
// no un inventario botánico. La elección no depende del nivel de detalle.
const tipos = [
  [10, .83, 0, 0xf1ffd5], // urapán
  [15, .44, 4, 0xc5e6db], // eucalipto
  [8, 1.08, 2, 0xfff2bf], // acacia
  [6, .77, 5, 0xe3fbbc], // saúco
  [12, .91, 4, 0xcbdab7], // nogal
  [15, 1.12, 5, 0xeaf8d2], // ceiba
  [9, .94, 0, 0xcde0aa], // mango
  [11, .76, 2, 0xc9ffe8], // yarumo
  [13, .39, 3, 0xe9ffac], // guadua
];

function modelo() {
  const puntos = [], uv = [], indices = [];
  function anillo(x, y, z, r, n, unir) {
    const inicio = puntos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n;
      puntos.push(x + r*Math.cos(a), y, z + r*Math.sin(a));
      uv.push(-1, .68 + .28*Math.cos(a));
      if (unir) {
        const j = inicio+i, k = inicio+(i+1)%n;
        indices.push(j-n, j, k, j-n, k, k-n);
      }
    }
  }
  anillo(0, -.06, 0, .026, 5, false);
  anillo(.018, .29, -.009, .015, 5, true);
  anillo(-.014, .73, .018, .004, 5, true);
  // Gajos curvos, a distinta profundidad, sin una intersección central común.
  function hojas(a, radio, base, alto, fondo) {
    const u = Math.cos(a), v = Math.sin(a);
    for (let i = 0; i <= 2; i++) {
      const k = puntos.length/3, x = (i-1)*radio, z = fondo + (i===1 ? .12 : -.045);
      puntos.push(x*u-z*v, base, x*v+z*u, x*u*.92-z*v, base+alto, x*v*.92+z*u);
      uv.push(i/2, 0, i/2, 1);
      if (i) indices.push(k-2,k,k+1,k-2,k+1,k-1);
    }
  }
  for (let i=0; i<3; i++) hojas(i*2.094, .49, .24+i*.03, .74-i*.04, .024);
  const lejos = indices.length, detalle = puntos.length / 3;
  for (let i=0; i<3; i++) {
    const a = i*2.094+.4;
    anillo(.008, .29+i*.051, 0, .012, 3, false);
    anillo(.29*Math.cos(a), .65+i*.04, .29*Math.sin(a), .003, 3, true);
  }
  const basico = indices.length;
  for (let i=0; i<4; i++) hojas(i*1.57+.48, .29, .33+i*.045, .46, .205);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(puntos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('detalle', new T.Uint8BufferAttribute(new Uint8Array(puntos.length/3).fill(1, detalle), 1));
  g.setIndex(indices);
  g.userData = { lejos, basico };
  return g;
}

export function arbolado(noche = { value: 0 }) {
  const mapa = typeof document === 'undefined' ? new T.Texture() : new T.TextureLoader().load('./data/parques/copas.webp');
  mapa.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({ map: mapa, side: T.DoubleSide, alphaTest: .31 });
  const tiempo = { value: 0 };
  material.onBeforeCompile = s => {
    s.uniforms.segundos = tiempo;
    s.uniforms.noche = noche;
    s.vertexShader = `uniform float segundos; attribute vec2 especie; attribute float detalle; varying vec2 corteza;
` + s.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        corteza = uv;
        vMapUv = (uv*.992+.004+vec2(mod(especie.y,3.),1.-floor(especie.y/3.)))/vec2(3.,2.);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (uv.x < 0. && detalle < .5) transformed.xz *= clamp(length(instanceMatrix[1].xyz)/length(instanceMatrix[0].xyz),.55,1.5);
        float d = length((modelViewMatrix*instanceMatrix[3]).xyz);

        if (uv.x >= 0.) {
          // Acacia aparasolada, eucalipto estrecho y alto, saúco de ramificación baja.
          float base = especie.x == 2. ? .55 : especie.x == 1. ? .42 : especie.x == 3. ? .12 : .32;
          transformed.y = base+(1.-base)*(transformed.y-.24)/.76;
        }
        if (detalle > .5) transformed = mix(transformed,vec3(0.,.57,0.),smoothstep(65.,145.,d));
        float fase = segundos*1.35+instanceMatrix[3].x*.75;
        transformed.x += .009*sin(fase+position.y*3.)*max(position.y,0.)*uv.y;`);
    s.fragmentShader = 'uniform float noche; varying vec2 corteza;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      if (corteza.x < -.5) diffuseColor.rgb *= vec3(.235,.115,.064)*corteza.y;
      else {
        vec4 hoja = texture2D(map,vMapUv);
        // El atlas del parque incluye ramitas hasta el pie de cada copa.
        // Aquí las reemplaza la horquilla tridimensional del tronco.
        vec2 borde = min(corteza,1.-corteza);
        if (hoja.r > hoja.g*.96 || min(borde.x,borde.y)<.027 || fwidth(corteza.x)>.24) discard;
        hoja.a *= smoothstep(.027,.08,min(borde.x,borde.y));
        diffuseColor *= hoja;
        diffuseColor.rgb *= .56+.75*corteza.y;
      }
      diffuseColor.rgb *= mix(vec3(1.),vec3(.085,.075,.13),noche);`);
  };
  function bloque(puntos, x, z) {
    const n = puntos.length/3, g = modelo();
    const m = new T.InstancedMesh(g, material, n), o = new T.Object3D(), color = new T.Color();
    const especie = new T.InstancedBufferAttribute(new Float32Array(2*n), 2);
    g.setAttribute('especie', especie);
    for (let i=0; i<n; i++) {
      const u = puntos[i*3], h = puntos[i*3+1], v = puntos[i*3+2];
      const zona = region(x+u,z+v,h);
      const k = (Math.imul(Math.round((x+u)*10), 1597334677) ^ Math.imul(Math.round((z+v)*10), 3812015801)) >>> 0;
      const tipo = h>2100 ? k%5 : /selva|cafe|valle/.test(zona) ? 5+k%4 : 5+k%2;
      const [alto, ancho, sector, tinte] = tipos[tipo];
      const y = alto*(.68 + .45*(k%997)/997), r = y*ancho;
      o.position.set(u,h,v);
      o.scale.set(r,y,r*(.83+.31*(k%53)/53));
      o.rotation.set(.042*Math.sin(k), k%628/100, .054*Math.cos(k));
      o.updateMatrix();
      m.setMatrixAt(i,o.matrix);
      m.setColorAt(i,color.setHex(tinte).multiplyScalar(.8+.37*(k%41)/41));
      especie.setXY(i,tipo,sector);
    }
    m.computeBoundingSphere();
    return m;
  }
  function detalle(m, distancia, basico) {
    const g = m.geometry;
    g.setDrawRange(0, distancia > 155 ? g.userData.lejos : basico ? g.userData.basico : g.index.count);
  }
  return { bloque, tiempo, detalle,
    quitar(m) { m.dispose(); m.geometry.dispose(); },
    dispose() { material.dispose(); mapa.dispose(); },
  };
}
