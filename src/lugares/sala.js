import { comercios, surtido } from './comercio.js';
import { semilla } from './volumen.js';
import * as T from 'three';
import { ambiente } from './ambiente.js';
import { precios } from './compra.js';
import { room, workshop } from '../interiors/scene.js';
import { color, rotulo } from './fachadas.js';

const tiendas = ['descuento', 'supermercado', 'hipermercado', 'tienda', 'farmacia'];
const comidas = ['corrientazo', 'cadena', 'café', 'panadería'];
export function acciones(l) {
  if (!l.puerta || l.soloBusqueda || l.estado !== 'registrado') return null;
  const f = l.formato;
  if (['fruver', 'carnicería'].includes(f) || (tiendas.includes(f) && f !== 'farmacia'))
    return ['Water kopen', 'Comprar agua', 1500];
  if (comidas.includes(f)) return ['Eten', 'Comer', precios.Comer];
  if (['hotel', 'hostal'].includes(f)) return ['Slapen', 'Dormir', 24000];
  if (comercios.includes(f) || f === 'farmacia' || f === 'gasolinera')
    return ['Rondkijken', 'Mirar alrededor', 0];
  if (['templo', 'museo', 'estadio', 'escuela', 'hospital'].includes(f))
    return ['Rondkijken', 'Mirar alrededor', 0];
  return null;
}
export function plantilla(l) {
  const f = l.formato,
    ancho = Math.max(
      6,
      Math.min(
        {
          tienda: 6,
          farmacia: 7,
          gasolinera: 7,
          hotel: 9,
          hostal: 9,
          hospital: 10,
          café: 6,
          corrientazo: 7,
          cadena: 9,
          panadería: 7,
          escuela: 10,
        }[f] ?? (comercios.includes(f) ? 7 : 13),
        Math.floor(Math.sqrt(l.area || 36)),
      ),
    ),
    fondo = ['hotel', 'hostal', 'hospital'].includes(f)
      ? Math.max(10, ancho + 2)
      : ['tienda', 'gasolinera', 'farmacia'].includes(f)
        ? 6
        : ancho + 2;
  const estantes = [],
    compra = tiendas.includes(f),
    mostrador = f === 'tienda' || f === 'farmacia';
  if (compra || f === 'panadería' || f === 'gasolinera') {
    const productos =
      f === 'panadería' ? ['pan', 'cafe'] : f === 'farmacia' ? ['agua'] : ['agua', 'arroz', 'jugo', 'pan'];
    estantes.push([0, -fondo + 0.55, ancho - 1, ...productos]);
    if (compra && !mostrador)
      for (let z = -4; z > -fondo + 2; z -= f === 'hipermercado' ? 2 : 3)
        for (const lado of [-1, 1]) estantes.push([lado * ancho * 0.3, z, ancho * 0.32, 'limon', 'mango']);
  }
  return {
    acabado: semilla(l.id) % 3,
    altura: Math.min(
      f === 'templo' ? 8 : f === 'museo' ? 5 : 4,
      (f === 'templo' ? 5 : f === 'museo' ? 3.9 : 2.75) + Math.sqrt(l.area || 36) * 0.041,
    ),
    ancho,
    fondo,
    cristiano: l.cristiano,
    color: color(l),
    lema: rotulo(l),
    estantes,
    mostrador,
    carton: f === 'descuento',
    sinCaja: !(compra || comidas.includes(f) || f === 'gasolinera'),
    caja: [ancho / 2 - 1.3, -2, 2],
  };
}
export function sala(l) {
  const datos = plantilla(l),
    f = l.formato,
    campo = f === 'estadio';
  const propio = !['descuento', 'supermercado', 'hipermercado'].includes(f);
  const root = campo ? new T.Group() : propio ? ambiente(datos, f) : room(datos);
  const { box, round, finish } = workshop(root),
    { ancho: w, fondo: d } = datos;
  const madera = '#915533',
    oro = '#efb44c',
    blanco = '#fff8dd',
    azul = datos.color;
  if (comercios.includes(f)) surtido(f, w, d, { box, round, sign: workshop(root).sign }, azul);
  if (campo) {
    for (let i = 0; i < 10; i++) box(0, -0.07, -5 - i * 9, 60, 0.12, 9, i % 2 ? '#358243' : '#429455');
    for (const lado of [-1, 1]) {
      box(lado * 28, 0.01, -46, 0.14, 0.02, 84, blanco);
      for (let i = 0; i < 12; i++) box(lado * (31 + i), i * 0.52, -46, 1, 0.6, 84, i % 2 ? azul : oro);
      for (const z of [-4, -88]) box(lado * 3.6, 1.2, z, 0.14, 2.4, 0.14, blanco);
    }
    for (const z of [-4, -88]) box(0, 2.4, z, 7.3, 0.14, 0.14, blanco);
    for (const z of [-4, -46, -88]) box(0, 0.01, z, 56, 0.02, 0.14, blanco);
    for (const lado of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        box(lado * (28.5 + i * 0.54), 0.54 + i * 0.67, -46, 0.57, 1, 88, i % 2 ? azul : oro);
        box(0, 0.54 + i * 0.67, -46 + lado * (43 + i * 0.54), 52, 1, 0.57, i % 2 ? azul : oro);
      }
    }
    for (const lado of [-1, 1])
      for (const z of [-10, -82]) {
        box(lado * 29, 9, z, 0.23, 18, 0.23, '#52636a');
        box(lado * 29, 18, z, 3.5, 1.7, 1, blanco);
      }
    for (let i = 0; i < 72; i++)
      box(
        9 * Math.cos((i * Math.PI) / 36),
        0.015,
        -46 + 9 * Math.sin((i * Math.PI) / 36),
        0.64,
        0.03,
        0.64,
        blanco,
      );
  }
  if (f === 'templo') {
    box(0, 0.15, -d + 1, w - 1, 0.3, 1.8, madera);
    box(0, 0.92, -d + 1, 1, 0.9, 0.6, oro);
    for (let z = -2; z > -d + 2; z -= 1.55)
      for (const lado of [-1, 1]) {
        box(lado * w * 0.3, 0.27, z, w * 0.32, 0.54, 0.52, madera);
        box(lado * w * 0.3, 0.71, z + 0.2, w * 0.32, 0.48, 0.1, madera);
      }
  }
  if (comidas.includes(f)) {
    const pasteleria = f === 'panadería';
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * Math.min(w * 0.26, 2.1);
      box(x, 2.87, -d * 0.45, 0.033, 0.65, 0.033, madera);
      round(x, 2.52, -d * 0.45, 0.66, 0.33, 0.66, f === 'café' ? madera : oro);
    }
    if (pasteleria || f === 'café')
      for (let j = 0; j < 3; j++) {
        box(0, 0.31 + j * 0.39, -d + 1.45, Math.min(w - 1, 5), 0.08, 0.35, madera);
        for (let i = -5; i <= 5; i++)
          round(i * 0.398, 0.46 + j * 0.39, -d + 1.42, 0.36, 0.23, 0.3, pasteleria ? '#edab58' : '#dfc9a7');
      }
  }
  if (f === 'museo') {
    box(-w * 0.27, 0.61, -d + 1.9, 1.45, 1.22, 1.45, madera);
    for (let i = 0; i < 9; i++)
      round(
        -w * 0.27 + 0.38 * Math.cos(i * 0.68),
        1.35 + i * 0.17,
        -d + 1.9,
        0.45,
        0.44,
        0.42,
        i % 2 ? oro : azul,
      );
  }
  if (f === 'museo')
    for (const lado of [-1, 1])
      for (let z = -3; z > -d + 1; z -= 2.6) {
        const x = lado * w * 0.31;
        box(x, 0.47, z, 1, 0.94, 1, blanco);
        for (let i = 0; i < 6; i++)
          round(x + 0.22 * Math.cos(i + z), 1 + i * 0.17, z, 0.42, 0.34, 0.42, i % 2 ? oro : azul);
      }
  if (['hotel', 'hostal', 'hospital'].includes(f))
    for (const lado of [-1, 1]) {
      const x = lado * w * 0.29;
      for (let y = 0.48; y <= (f === 'hostal' ? 2.1 : 0.48); y += 1.5) {
        box(x, y / 2, -d + 2, 1.5, y, 2.4, madera);
        box(x, y + 0.12, -d + 2, 1.52, 0.24, 2.4, blanco);
        box(x, y + 0.29, -d + 2.32, 1.55, 0.11, 1.72, f === 'hospital' ? '#66bdbb' : azul);
        round(x, y + 0.36, -d + 1.14, 1.3, 0.27, 0.6, blanco);
      }
      if (f === 'hospital') box(x, 1.93, -d + 0.15, 1.4, 0.84, 0.1, '#397875');
      else {
        box(x, 1.97, -d + 0.12, 1.45, 1.1, 0.15, oro);
        box(x, 1.97, -d + 0.22, 1.32, 0.97, 0.06, '#226872');
      }
    }
  if (comidas.includes(f)) {
    box(0, 0.59, -d + 1, Math.min(w - 1, 5), 1.18, 0.8, madera);
    box(0, 1.2, -d + 1, Math.min(w - 1, 5.2), 0.08, 0.9, blanco);
    for (let i = -3; i <= 3; i++) round(i * 0.53, 1.34, -d + 1, 0.44, 0.2, 0.42, i % 2 ? oro : azul);
  }
  if (comidas.includes(f) || f === 'escuela') {
    if (f === 'escuela') box(0, 1.67, -d + 0.12, w * 0.68, 1.43, 0.08, '#165441');
    for (let z = -2.25; z > -d + 1.9; z -= f === 'escuela' ? 1.49 : 2.15)
      for (const lado of [-1, 1]) {
        const x = lado * w * 0.29;
        for (const a of [-0.57, 0.57]) box(x + a, 0.4, z, 0.07, 0.8, 0.48, madera);
        box(x, 0.82, z, 1.42, 0.09, 0.85, f === 'cadena' ? oro : madera);
        box(x, 0.49, z + 0.7, 0.54, 0.075, 0.52, azul);
        for (const a of [-0.21, 0.21])
          for (const b of [0.51, 0.89]) box(x + a, 0.24, z + b, 0.048, 0.48, 0.048, madera);
        box(x, 0.76, z + 0.93, 0.54, 0.5, 0.07, azul);
        if (f === 'escuela') box(x, 0.89, z, 0.51, 0.04, 0.35, blanco);
        else {
          round(x, 0.9, z, 0.61, 0.09, 0.54, blanco);
          round(x, 0.985, z, 0.45, 0.15, 0.33, f === 'café' ? madera : oro);
        }
      }
  }
  const puestos = ['hospital', 'hotel', 'hostal'].includes(f)
    ? [
        [-w * 0.17, -4.27],
        [0.68, -6.3],
      ]
    : comercios.includes(f)
      ? [[['repuestos', 'ferretería'].includes(f) ? -0.87 : 0.62, -3.57]]
      : ['tienda', 'farmacia', 'gasolinera'].includes(f)
        ? [[-0.18, -4.24]]
        : ['templo', 'estadio'].includes(f)
          ? []
          : ['museo', 'escuela'].includes(f)
            ? [[-0.92, -d + 2.12]]
            : comidas.includes(f)
              ? [
                  [-0.54, -d + 1.86],
                  [1.53, -d * 0.4],
                ]
              : [[0.83, -3.65]];
  root.userData.personal = { id: l.id, puestos };
  return finish();
}
