export const comercios = [
  'ropa',
  'ferretería',
  'electrónica',
  'papelería',
  'peluquería',
  'repuestos',
  'muebles',
  'carnicería',
  'fruver',
  'droguería',
  'comercio',
];
// Mismo escaparate en dos escalas. Las piezas usan coordenadas locales al mostrador.
export function muestra(f, caja, redonda, x, y, z, u, c, i) {
  const b = (a, h, w, t, d, color = c) => caja(x + a * u, y + h * u, z, w * u, t * u, d * u, color);
  const r = (a, h, w, t, d, color = c) => redonda(x + a * u, y + h * u, z, w * u, t * u, d * u, color);
  const negro = '#213142',
    metal = '#aac6ce',
    papel = '#ffefd2',
    oro = '#e9a741';
  switch (f) {
    case 'ropa':
      b(0, 0.5, 0.52, 0.69, 0.12);
      b(0, 0.77, 0.86, 0.22, 0.12);
      b(0, 0.94, 0.04, 0.18, 0.05, negro);
      break;
    case 'ferretería':
      b(-0.16, 0.47, 0.09, 0.87, 0.1, oro);
      b(-0.16, 0.87, 0.48, 0.19, 0.21, negro);
      b(0.23, 0.5, 0.09, 0.87, 0.09, metal);
      b(0.23, 0.21, 0.16, 0.37, 0.16, c);
      break;
    case 'electrónica':
      b(0, 0.55, 0.75, 0.58, 0.12, negro);
      b(0, 0.55, 0.64, 0.45, 0.14, c);
      b(0, 0.17, 0.13, 0.25, 0.09, metal);
      b(0, 0.05, 0.59, 0.1, 0.34, negro);
      break;
    case 'papelería':
      b(0, 0.27, 0.85, 0.45, 0.6, metal);
      b(0, 0.6, 0.59, 0.52, 0.04, papel);
      b(0, 0.23, 0.68, 0.12, 0.64, negro);
      b(0, 0.18, 0.55, 0.03, 0.87, papel);
      break;
    case 'peluquería':
      b(0, 0.63, 0.83, 0.88, 0.11, negro);
      b(0, 0.63, 0.72, 0.75, 0.13, '#bde6ee');
      b(0, 0.22, 0.49, 0.25, 0.3);
      break;
    case 'repuestos':
      r(0, 0.51, 0.94, 0.94, 0.41, negro);
      r(0, 0.51, 0.58, 0.58, 0.44, metal);
      r(0, 0.51, 0.26, 0.26, 0.46, negro);
      break;
    case 'muebles':
      b(0, 0.42, 0.86, 0.72, 0.17);
      b(0, 0.29, 0.97, 0.33, 0.83);
      for (const a of [-0.41, 0.41]) b(a, 0.46, 0.16, 0.29, 0.81);
      break;
    case 'carnicería':
      b(0, 0.12, 0.87, 0.12, 0.58, papel);
      r(0, 0.31, 0.78, 0.32, 0.47, '#ae4642');
      r(0.16, 0.35, 0.27, 0.13, 0.5, papel);
      break;
    case 'fruver':
      b(0, 0.14, 0.97, 0.23, 0.53, '#a46935');
      for (let j = -1; j <= 1; j++)
        r(j * 0.26, 0.34, 0.29, 0.3, 0.3, ['#df7733', '#e6b629', '#739347'][i % 3]);
      break;
    case 'droguería':
      b(0, 0.36, 0.43, 0.7, 0.36, papel);
      b(0, 0.43, 0.45, 0.21, 0.38);
      b(0, 0.78, 0.27, 0.15, 0.25, negro);
      break;
    default:
      b(0, 0.24, 0.72, 0.47, 0.56);
      b(0, 0.49, 0.76, 0.08, 0.6, papel);
  }
}
export function surtido(f, w, d, { box, round, sign }, color) {
  const madera = '#714736';
  const metal = '#34485a',
    crema = '#f5ddaf',
    pared = -d + 0.46;
  const paleta = [color, '#b54e33', '#d9ac43', '#527057'];
  const estante = (x, z, a, y) => box(x, y, z, a, 0.075, 0.63, madera);
  if (f === 'ropa') {
    for (const lado of [-1, 1]) {
      const x = lado * 1.39;
      box(x, 0.08, -2.67, 0.65, 0.16, 0.69, metal);
      for (const p of [-0.13, 0.13]) box(x + p, 0.56, -2.67, 0.15, 0.93, 0.16, crema);
      round(x, 1.74, -2.67, 0.34, 0.41, 0.33, crema);
      muestra(f, box, round, x, 0.69, -2.67, 0.98, lado < 0 ? color : '#bd5939', 0);
      box(lado * (w / 2 - 0.53), 1.95, -d * 0.61, 0.06, 0.06, d * 0.55, metal);
      for (let j = 0; j < 9; j++)
        muestra(f, box, round, lado * (w / 2 - 0.53), 0.86, -d * 0.36 - j * 0.47, 1.09, paleta[j % 4], j);
    }
    return;
  }
  if (f === 'peluquería') {
    for (const lado of [-1, 1])
      for (const z of [-3, -6.4]) {
        const x = lado * 1.57;
        box(x, 1.64, z - 0.85, 1.52, 2.14, 0.16, metal);
        box(x, 1.74, z - 0.75, 1.38, 1.8, 0.07, '#b7e4e9');
        for (const a of [-0.62, 0.62])
          for (let j = 0; j < 5; j++) round(x + a, 1.2 + j * 0.31, z - 0.69, 0.12, 0.12, 0.12, crema);
        round(x, 0.14, z, 0.74, 0.2, 0.74, metal);
        box(x, 0.44, z, 0.15, 0.6, 0.15, crema);
        box(x, 0.77, z, 0.85, 0.23, 0.75, color);
        box(x, 1.14, z + 0.3, 0.84, 0.68, 0.17, color);
        for (const a of [-0.41, 0.41]) box(x + a, 0.97, z, 0.09, 0.16, 0.71, metal);
      }
    return;
  }
  if (f === 'muebles') {
    box(0, 0.04, -4, 4.7, 0.06, 3.8, '#cb966e');
    for (const lado of [-1, 1]) {
      muestra(f, box, round, lado * 1.68, 0.08, -3, 1.6, color, 1);
      box(lado * 1.72, 1.22, -d + 1, 1.9, 2.44, 0.85, madera);
      for (const j of [-1, 1]) box(lado * 1.72 + j * 0.12, 1.32, -d + 0.56, 0.05, 0.53, 0.08, crema);
    }
    muestra(f, box, round, 0, 0.08, -5.55, 2.5, '#a05834', 0);
    box(0, 0.47, -4, 1.34, 0.11, 0.77, madera);
    box(0, 0.25, -4, 0.25, 0.5, 0.25, metal);
    return;
  }
  if (f === 'fruver') {
    for (const lado of [-1, 1])
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 3; k++) {
          const x = lado * (1.08 + k * 0.59),
            z = -2.1 - j * 1.39,
            y = 0.33 + k * 0.25;
          box(x, y / 2, z, 0.57, y, 1.3, madera);
          for (let b = -1; b < 2; b++) muestra(f, box, round, x, y, z + b * 0.36, 0.56, color, j + k);
        }
    return;
  }
  if (f === 'carnicería') {
    box(-0.52, 0.41, -3.4, w * 0.71, 0.82, 1, '#ecece4');
    for (const x of [-w * 0.35 - 0.52, w * 0.35 - 0.52]) box(x, 1.08, -3.4, 0.12, 0.65, 1, metal);
    box(-0.52, 1.45, -3.4, w * 0.72, 0.06, 1, '#98d9df');
    box(-0.52, 0.86, -2.87, w * 0.71, 0.1, 0.09, '#a63530');
    for (let i = 0; i < 6; i++)
      muestra(f, box, round, -0.52 + (i - 2.5) * w * 0.11, 0.81, -3.31, 0.72, color, i);
    for (let j = -2; j <= 2; j++) {
      box(j * 0.89, 1.2, pared, 0.84, 2.4, 0.3, '#a3bfc6');
      box(j * 0.89 + 0.28, 1.2, pared + 0.21, 0.055, 0.6, 0.12, metal);
    }
    return;
  }
  if (f === 'repuestos' || f === 'ferretería') {
    const llantas = f === 'repuestos',
      z = llantas ? -4.6 : -4.2;
    if (!llantas) box(0, 1.48, z - 0.26, w - 0.65, 2.73, 0.15, '#a6784c');
    for (let i = -3; i <= 3; i++) {
      const x = (i * (w - 0.9)) / 7;
      if (llantas) box(x, 1.32, z - 0.23, 0.07, 2.63, 0.08, metal);
      for (let j = 0; j < 3; j++)
        muestra(f, box, round, x, 0.19 + j * 0.84, z, 0.81, paleta[(i + 3 + j) % 4], j);
    }
    for (let j = 0; j < 3; j++) estante(0, z, w - 0.61, 0.15 + j * 0.84);
    for (const lado of [-1, 1])
      for (let i = 0; i < (llantas ? 2 : 3); i++)
        muestra(
          f,
          box,
          round,
          lado * (llantas ? w / 2 - 0.64 : 1.96),
          (llantas ? 0.69 : 0.93) * i,
          llantas ? -3.68 : -2.34,
          llantas ? 0.73 : 1.02,
          color,
          i,
        );
    return;
  }
  box(-0.8, 0.54, -3.7, w * 0.52, 1.08, 0.7, color);
  box(-0.8, 1.11, -3.7, w * 0.54, 0.09, 0.78, madera);
  for (let j = 0; j < 2; j++) {
    const y = 0.29 + j * 1.04;
    box(0, y, -d + 0.56, w - 0.45, 0.08, 0.82, madera);
    for (let i = 0; i < 6; i++)
      muestra(
        f,
        box,
        round,
        ((i - 2.5) * (w - 0.7)) / 6,
        y + 0.05,
        -d + 0.68,
        0.84,
        [color, '#ce6248', '#c9974e', '#287a80'][i % 4],
        i,
      );
  }
  for (const s of [-1, 1]) {
    box(s * (w / 2 - 0.58), 0.39, -2.1, 0.94, 0.78, 1.73, madera);
    muestra(f, box, round, s * (w / 2 - 0.58), 0.8, -1.87, 0.94, color, 1);
  }
}
