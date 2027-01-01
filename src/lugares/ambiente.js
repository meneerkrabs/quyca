import { comercios } from './comercio.js';
import { materiales } from './materiales.js';
import * as T from 'three';
import { workshop } from '../interiors/scene.js';
import { people } from '../models/people.js';
import { semilla } from './volumen.js';

export function personal(ctx) {
  const grupo = new T.Group();
  grupo.position.y = 6400;
  ctx.scene.add(grupo);
  let activo, modelos;
  people({ scene: grupo, quality: ctx.quality, gfx: ctx.gfx }, 3).then((m) => {
    modelos = m;
    dibujar();
  });
  function dibujar() {
    if (!modelos || !activo) return;
    const { puestos, id } = activo;
    for (const [i, [x, z, yaw = 0]] of puestos.entries())
      modelos.add({ x, y: 0, z, yaw, look: (semilla(id) + i) % 10, clip: 'idle' });
    modelos.flush(0.016);
  }
  return (datos) => {
    activo = datos;
    grupo.visible = !!datos;
    dibujar();
  };
}

export function ambiente(datos, f) {
  const { ancho: w, fondo: d, color, lema } = datos;
  const raiz = new T.Group(),
    { box, round, sign, finish } = workshop(raiz);
  const templo = f === 'templo',
    farmacia = f === 'farmacia',
    hospital = f === 'hospital',
    hotel = ['hotel', 'hostal'].includes(f),
    tienda = f === 'tienda',
    gas = f === 'gasolinera';
  const { altura, acabado: a } = datos;
  const pared = a
    ? materiales.paredes[a]
    : hospital
      ? '#d0ece9'
      : farmacia
        ? '#f1fbff'
        : hotel
          ? '#e3bc8e'
          : templo
            ? '#fbe8cc'
            : gas
              ? '#bdcace'
              : '#efd8a0';
  const madera = '#874431',
    oscuro = '#153847',
    blanco = '#fff8e5',
    oro = '#ffc455',
    verde = '#338376';
  box(0, -0.08, -d / 2, w, 0.15, d, oscuro);
  const local = comercios.includes(f) || ['museo', 'cadena'].includes(f);
  if (local) {
    const piso =
      f === 'museo'
        ? '#ad805a'
        : f === 'cadena'
          ? '#c6b898'
          : ['ropa', 'muebles', 'peluquería'].includes(f)
            ? '#c89165'
            : ['fruver', 'carnicería'].includes(f)
              ? '#d3dbcb'
              : '#8d9392';
    box(0, 0, -d / 2, w, 0.028, d, piso);
    if (f === 'cadena')
      for (let lado of [-1, 1]) box(lado * w * 0.37, 0.016, -d / 2, 0.09, 0.005, d, '#986c54');
    else for (let i = 1; i < 14; i++) box((i / 14 - 0.5) * w, 0.015, -d / 2, 0.012, 0.004, d, '#776a58');
  }
  const baldosa = [0.46, 0.87, 1.24][a];
  for (let x = 0; !local && x < w; x += baldosa)
    for (let z = 0; z < d; z += hotel ? 2 : baldosa) {
      const dx = Math.min(w - x, baldosa),
        dz = Math.min(d - z, hotel ? 2 : baldosa);
      box(
        x + dx / 2 - w / 2,
        0,
        -z - dz / 2,
        dx - 0.012,
        0.025,
        dz - 0.012,
        [
          materiales.suelos[a],
          hospital ? '#a2cfca' : hotel ? '#b57c52' : templo ? '#b47c53' : gas ? '#879ca4' : blanco,
        ][(Math.round(x / baldosa) + Math.round(z / baldosa)) % 2],
      );
    }
  box(0, altura, -d / 2, w, 0.12, d, hotel || templo ? madera : blanco);
  for (const s of [-1, 1]) {
    const lateral = (s * w) / 2,
      z = s === 1 ? 0 : -d;
    box(lateral, altura / 2, -d / 2, 0.12, altura, d, pared);
    box(0, altura / 2, z, w, altura, 0.12, pared);
    box(lateral, 0.41, -d / 2, 0.18, 0.82, d, color);
    box(0, 0.41, z, w, 0.82, 0.18, color);
    for (let j = 1.6; j < d - 0.5; j += templo ? 2.4 : 2.2) {
      if (templo) {
        box(lateral - s * 0.18, 3.4, -j, 0.34, 6.8, 0.33, madera);
        box(0, 7.1, -j, w, 0.34, 0.33, madera);
        for (let a = 0; a < 4; a++)
          for (let b = 0; b < 4; b++)
            box(
              lateral - s * 0.1,
              2.5 + a * 0.84,
              -j + 0.45 + b * 0.32,
              0.07,
              0.77,
              0.28,
              ['#c0444c', '#3c8bbd', '#edac3a', '#448972'][(a + b) % 4],
            );
      } else if (!local && !tienda && !farmacia) {
        box(lateral - s * 0.08, 1.87, -j, 0.12, 1.58, 1.52, oscuro);
        box(lateral - s * 0.15, 1.87, -j, 0.04, 1.42, 1.36, '#94cece');
        for (let k = -2; k <= 2; k++)
          box(lateral - s * 0.19, 2.35 + k * 0.12, -j, 0.05, 0.066, 1.4, hotel ? madera : blanco);
      }
      if (a === 0) round(s * w * 0.24, altura - 0.18, -j, 0.57, 0.3, 0.57, materiales.luces[a]);
      else if (a === 1) box(s * w * 0.24, altura - 0.13, -j, 1.44, 0.12, 0.36, materiales.luces[a]);
      else {
        box(s * w * 0.24, altura - 0.25, -j, 0.03, 0.5, 0.03, oscuro);
        box(s * w * 0.24, altura - 0.53, -j, 0.53, 0.21, 0.53, materiales.luces[a]);
      }
    }
  }
  raiz.userData.luz = templo ? '#ffc988' : hospital || farmacia ? '#d1f3ff' : hotel ? '#ffdfa9' : '#fff1d8';
  sign(lema, 0, templo ? 4.5 : altura - 0.43, -d + 1.14, Math.min(w - 0.5, 6), 0.62, color);
  box(0, 1.1, -0.11, 1.7, 2.2, 0.09, madera);
  sign('SALIDA', 0, 2.45, -0.14, 1.6, 0.32, oscuro, 'white', Math.PI);
  if (templo) {
    for (let i = 0; i < 7; i++) box(0, 0.33 + i * 0.35, -d + 1, 0.24, 0.37, 0.24, oro);
    if (datos.cristiano) {
      box(0, 2.8, -d + 0.18, 0.18, 2.6, 0.2, madera);
      box(0, 3.33, -d + 0.18, 1.48, 0.16, 0.2, madera);
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) box(s * (1.4 + i * 0.22), 1, -d + 0.72, 0.12, 1.6, 0.12, blanco);
  }
  if (hotel || hospital) {
    const x = -w * 0.28;
    box(x, 0.54, -3.36, w * 0.38, 1.08, 0.78, hospital ? verde : madera);
    box(x, 1.12, -3.36, w * 0.4, 0.12, 0.87, blanco);
    box(x, 1.45, -3.34, 0.69, 0.52, 0.13, oscuro);
    sign(hotel ? 'RECEPCIÓN' : 'ADMISIONES', x, 0.82, -2.95, hotel ? 1.12 : 0.78, hotel ? 0.24 : 0.17, color);
    box(x, 1.49, -5.2, w * 0.44, 2.98, 0.12, hotel ? madera : verde);
    if (hotel)
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 3; j++) {
          round(x + (i - 3) * 0.32, 1.55 + j * 0.37, -5.1, 0.11, 0.11, 0.07, oro);
          box(x + (i - 3) * 0.32, 1.47 + j * 0.37, -5.09, 0.046, 0.17, 0.05, oro);
        }
    if (hospital)
      for (let i = 0; i < 4; i++) {
        box(w * 0.4, 0.29, -1.7 - i * 0.86, 0.76, 0.55, 0.72, verde);
        box(w * 0.44, 0.84, -1.7 - i * 0.86, 0.13, 0.73, 0.72, verde);
      }
    box(w * 0.32, 1.45, -5.2, w * 0.36, 2.9, 0.15, pared);
    sign(hotel ? 'HABITACIONES' : 'CONSULTA', w * 0.32, 2.02, -5.09, w * 0.31, 0.38, color);
  }
  if (tienda || farmacia || gas) {
    const x = -w * 0.16;
    box(x, 0.57, -3.46, w * 0.6, 1.14, 0.74, farmacia ? verde : gas ? oscuro : madera);
    box(x, 1.15, -3.46, w * 0.62, 0.11, 0.84, blanco);
    box(x - 0.52, 1.36, -3.43, 0.59, 0.38, 0.48, oscuro);
    sign(farmacia ? 'FARMACIA' : gas ? 'SERVICIO' : 'CAJA', x, 0.89, -3.06, 0.63, 0.14, color);
    for (let i = 0; i < 5; i++) {
      const y = 0.29 + i * 0.435;
      box(0, y, -d + 0.51, w - 0.4, 0.065, 0.81, madera);
      for (let j = 0; j < 19; j++) {
        const u = ((j - 9) * (w - 0.64)) / 19,
          c = [oro, '#d85840', verde, '#6988b7'][(i + j) % 4];
        if (farmacia) {
          box(u, y + 0.17, -d + 0.63, 0.22, 0.27, 0.29, blanco);
          box(u, y + 0.11, -d + 0.78, 0.22, 0.057, 0.014, c);
        } else if (j < 9) {
          box(u, y + 0.17, -d + 0.68, 0.19, 0.29, 0.18, c);
          box(u, y + 0.34, -d + 0.68, 0.085, 0.08, 0.085, blanco);
        } else {
          round(u, y + 0.2, -d + 0.68, 0.23, 0.34, 0.22, c);
          box(u, y + 0.35, -d + 0.68, 0.23, 0.025, 0.14, oro);
        }
      }
    }
    if (tienda) {
      box(x + 0.63, 1.36, -3.3, 0.5, 0.31, 0.37, '#c3c5b9');
      round(x + 0.63, 1.57, -3.3, 0.68, 0.14, 0.57, oscuro);
      for (let i = 0; i < 4; i++) round(x + 0.48 + i * 0.1, 1.72, -3.3, 0.12, 0.16, 0.12, oro);
    }
    if (gas) {
      box(w * 0.39, 1.12, -2, 0.87, 2.25, 1, oscuro);
      box(w * 0.39, 1.2, -1.48, 0.74, 1.64, 0.05, '#84b5bb');
      sign('TINTOS', w * 0.39, 2, -1.43, 0.83, 0.25, madera);
      for (let i = 0; i < 4; i++) box(w * 0.39, 0.57 + i * 0.35, -1.42, 0.74, 0.06, 0.05, blanco);
    }
  }
  return finish();
}
