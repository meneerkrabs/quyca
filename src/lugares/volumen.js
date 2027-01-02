import { comercios, muestra } from './comercio.js';
import { materiales } from './materiales.js';
import * as T from 'three';
import { inside } from '../world.js';
export function semilla(id = '') {
  let n = 5381;
  for (const c of id) n = (Math.imul(n, 33) ^ c.charCodeAt(0)) >>> 0;
  return n;
}
export function detalles(l, w) {
  const f = l.formato,
    n = semilla(l.id),
    piezas = [];
  const base = ['#a34d33', '#31536b', '#17675b', '#6b4364', '#9d5b26', '#376c78'][n % 6],
    claro = '#fff2d3',
    oscuro = '#132e3c',
    vidrio = '#558f9d',
    sol = '#ffba42';
  const caja = (x, y, z, a, b, c, color) => piezas.push([x, y, z, a, b, c, color]);
  const local = ['tienda', 'farmacia', 'panadería', 'corrientazo', 'cadena', 'café'].includes(f);
  const mercado = ['supermercado', 'hipermercado', 'descuento', 'centro comercial'].includes(f);
  const patio = ['escuela', 'colegio', 'universidad', 'jardín'].includes(f);
  const hotel = ['hotel', 'hostal'].includes(f);
  const templo = f === 'templo',
    bomba = f === 'gasolinera';
  const puerta = Math.min(w * 0.64, mercado ? w * 0.59 : templo ? 2.25 : 1.35 + (n % 4) * 0.12);
  const alto = templo ? 3.7 : 2.42;
  caja(0, alto / 2, 0.05, w, alto + 0.22, 0.1, templo ? '#f1d5a6' : base);
  caja(0, alto / 2, 0.115, puerta, alto, 0.04, templo ? '#764225' : oscuro);
  for (const s of [-1, 1]) {
    caja(s * puerta * 0.47, alto / 2, 0.16, 0.07, alto, 0.06, claro);
    if (!templo && !patio)
      caja(s * puerta * 0.228, alto * 0.55, 0.15, puerta * 0.41, alto * 0.76, 0.03, vidrio);
    caja(s * 0.095, 1.16, 0.2, 0.04, 0.54, 0.04, sol);
    const ancho = (w - puerta) / 2 - 0.16;
    if (ancho > 0.15) {
      const x = (s * (w + puerta)) / 4;
      caja(x, 1.32, 0.14, ancho, mercado ? 2.19 : 1.54, 0.05, local ? oscuro : vidrio);
      caja(x, 1.98, 0.19, ancho, 0.08, 0.03, claro);
      if (comercios.includes(f)) {
        const poner = (a, b, z, x, y, d, c) => caja(a, b, z, x, y, Math.min(0.14, d), c);
        muestra(f, poner, poner, x, 0.66, 0.29, Math.min(ancho, 1.23), sol, n);
      } else if (['café', 'panadería', 'corrientazo', 'cadena'].includes(f)) {
        caja(x, 1.05, 0.22, ancho, 0.065, 0.12, '#ac6743');
        caja(x, 0.74, 0.21, 0.08, 0.63, 0.09, claro);
        caja(x, 1.85, 0.23, 0.035, 0.43, 0.045, oscuro);
        caja(x, 1.66, 0.25, ancho * 0.37, 0.16, 0.13, sol);
        if (f === 'panadería')
          for (let j = -2; j <= 2; j++) caja(x + j * ancho * 0.18, 1.21, 0.26, ancho * 0.15, 0.19, 0.12, sol);
        else if (s > 0) {
          caja(x, 1.33, 0.26, ancho * 0.55, 0.44, 0.09, oscuro);
          for (let j = 0; j < 3; j++) caja(x, 1.2 + j * 0.11, 0.32, ancho * 0.4, 0.025, 0.01, claro);
        } else for (const lado of [-1, 1]) caja(x + lado * ancho * 0.35, 0.88, 0.22, 0.12, 0.68, 0.12, base);
      } else if (local)
        for (let i = 0; i < 3; i++) {
          caja(x, 0.6 + i * 0.43, 0.18, ancho, 0.045, 0.04, claro);
          for (let j = 0; j < 6; j++)
            caja(
              x + (ancho * (j - 2.5)) / 6,
              0.77 + i * 0.43,
              0.19,
              ancho * 0.12,
              0.22,
              0.06,
              [sol, base, '#eb734a', '#7db376'][(j + i + n) % 4],
            );
        }
      if (f === 'tienda' || patio)
        for (let i = -3; i <= 3; i++) caja(x + (ancho * i) / 7, 1.3, 0.24, 0.025, 1.73, 0.025, claro);
      if (f === 'tienda' || (mercado && s === 1))
        for (let i = 0; i < 3; i++)
          caja(x, 0.15 + i * 0.27, 0.22, ancho * 0.77, 0.235, 0.16, i % 2 ? sol : base);
    }
  }
  if (templo) {
    const t = Math.min(w * 0.31, 2.1),
      x = w * 0.5 - t * 0.54;
    caja(x, 4.5, -t * 0.5, t, 9, t, claro);
    caja(x, 7.48, 0.08, t * 0.52, 1.42, 0.16, oscuro);
    for (let i = 0; i < 4; i++)
      caja(x, 9 + i * 0.38, -t * 0.5, t * (1 - i * 0.21), 0.39, t * (1 - i * 0.21), base);
    if (l.cristiano) {
      caja(x, 11, -t * 0.5, 0.13, 1.5, 0.14, claro);
      caja(x, 11.24, -t * 0.5, 0.86, 0.13, 0.14, claro);
    }
    for (let i = 0; i < 8; i++)
      caja(0, 3.72 + i * 0.1, 0.13, puerta * Math.sqrt(1 - (i * i) / 64), 0.105, 0.08, '#764225');
  }
  if (bomba) {
    const profundidad = l.isla ? 3.3 : 0.56;
    const ancho = l.isla ? Math.min(w, 5.2) : w;
    const y = l.isla ? 3.87 : 2.33;
    caja(0, y, l.isla ? 2.26 : 0.28, ancho, 0.31, l.isla ? 2.08 : profundidad, base);
    caja(0, y - 0.12, profundidad, ancho, 0.075, 0.09, sol);
    if (!l.surtidorExterior) for (const lado of [-1, 1]) {
      const x = ancho * 0.32 * lado,
        z = l.isla ? 2.48 : 0.31;
      if (l.isla) {
        caja(x, 0.1, z, 0.94, 0.2, 1.64, claro);
        caja(x, 3.63, z, 1.16, 0.09, 0.45, claro);
        caja(x - 0.34, 0.98, z, 0.06, 1.29, 0.18, oscuro);
        caja(x, 1.09, z + 0.19, 0.34, 0.05, 0.04, sol);
      }
      caja(x, y / 2, z - 0.11, 0.22, y, 0.22, claro);
      caja(x, 0.8, z, 0.64, 1.58, 0.33, base);
      caja(x, 1.24, z + 0.17, 0.52, 0.34, 0.03, claro);
      caja(x, 0.57, z + 0.17, 0.31, 0.58, 0.03, oscuro);
    }
  }
  if (local || hotel || mercado || f === 'hospital') {
    const rayas = f === 'panadería' || f === 'café' || f === 'corrientazo';
    const num = rayas ? 14 : 1;
    for (let i = 0; i < num; i++)
      caja(w * ((i + 0.5) / num - 0.5), 2.56, 0.22, w / num, 0.23, 0.42, i % 2 ? claro : base);
    if (rayas && w > 3)
      for (const s of [-1, 1]) {
        caja(s * w * 0.35, 0.49, 0.26, 0.08, 0.97, 0.14, oscuro);
        caja(s * w * 0.35, 0.99, 0.25, 0.8, 0.09, 0.23, claro);
        caja(s * w * 0.35, 1.15, 0.29, 0.19, 0.26, 0.12, sol);
      }
  }
  if (hotel) for (let i = 0; i < 3; i++) caja(0, 3.7 + i * 0.14, 0.12, w, 0.075, 0.23, i === 1 ? base : sol);
  if (patio) {
    caja(0, 1.14, 0.17, puerta, 2.28, 0.08, oscuro);
    for (const s of [-1, 1]) {
      caja(s * w * 0.36, 0.68, 0.18, w * 0.275, 1.36, 0.31, claro);
      caja(s * w * 0.36, 1.37, 0.2, w * 0.28, 0.12, 0.34, base);
    }
    for (let i = 0; i < 11; i++) caja(((i - 5) * puerta) / 11, 1.16, 0.23, 0.04, 2.32, 0.05, claro);
    for (const s of [-1, 1]) caja(s * w * 0.41, 1.57, 0.15, w * 0.14, 3.14, 0.26, sol);
  }
  if (f === 'hospital' || f === 'farmacia') {
    const x = -w * 0.38;
    caja(x, 1.72, 0.27, 0.21, 0.91, 0.09, claro);
    caja(x, 1.72, 0.27, 0.9, 0.21, 0.09, claro);
  }
  if (f === 'teatro' || f === 'cine')
    for (let i = 0; i < 14; i++) caja(((i - 6.5) * w) / 14, 2.58, 0.21, 0.14, 0.14, 0.17, sol);
  if (f === 'estadio') {
    for (let i = 0; i < 8; i++) caja(0, 3.9 + i * 0.4, -0.26 - i * 0.48, w, 0.44, 0.46, i % 2 ? claro : base);
    for (const s of [-1, 1]) {
      caja(s * w * 0.4, 6, -0.2, 0.18, 12, 0.18, oscuro);
      caja(s * w * 0.4, 12, -0.2, 1.58, 1, 0.18, claro);
      for (let i = -1; i <= 1; i++) caja(s * w * 0.4 + i * 0.47, 12, -0.06, 0.3, 0.65, 0.08, sol);
    }
  }
  if (['museo', 'teatro', 'biblioteca', 'centro cultural'].includes(f)) {
    for (const s of [-1, 1])
      for (const a of [0.29, 0.43]) {
        caja(s * w * a, 2, 0.17, 0.26, 4, 0.26, claro);
        caja(s * w * a, 3.95, 0.17, 0.44, 0.19, 0.28, sol);
      }
    for (let i = 0; i < 4; i++) caja(0, 4.19 + i * 0.22, 0.13, w * (1 - i * 0.18), 0.22, 0.18, claro);
  }
  return piezas;
}
// Los volúmenes altos se recortan contra el perímetro; el relieve de fachada no es un edificio aparte.
export function volumen(lista, origen, muebles) {
  const matrices = [],
    colores = [];
  for (const { l, h } of lista) {
    const { x, z, yaw, ancho } = l.frente,
      u = Math.cos(yaw),
      v = Math.sin(yaw);
    for (const [a, b, c, w, y, d, color] of detalles(l, ancho)) {
      const X = x + u * a + v * (c - 1.2),
        Z = z - v * a + u * (c - 1.2);
      if (
        c < 0 &&
        [-1, 1].some((s) =>
          [-1, 1].some(
            (t) =>
              !inside(
                X + s * u * w * 0.49 + t * v * d * 0.49,
                Z - s * v * w * 0.49 + t * u * d * 0.49,
                l.ring,
              ),
          ),
        )
      )
        continue;
      // Solo la hoja y el panel central se pueden atravesar al entrar.
      const acceso = Math.abs(a) < 0.4 && c < 0.25;
      muebles?.agregar(l.formato, X, Z, yaw, w, d, b - y / 2, acceso ? l.id : null);
      matrices.push(
        new T.Matrix4()
          .makeRotationY(yaw)
          .scale(new T.Vector3(w, y, d))
          .setPosition(X - origen.x, h + b, Z - origen.z),
      );
      colores.push(new T.Color(color));
    }
  }
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), materiales.frente(), matrices.length);
  matrices.forEach((m, i) => {
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, colores[i]);
  });
  return mesh;
}
