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
  box(-0.8, 0.54, -3.7, w * 0.52, 1.08, 0.7, color);
  box(-0.8, 1.11, -3.7, w * 0.54, 0.09, 0.78, madera);
  sign(f.toUpperCase(), -0.8, 0.66, -3.31, w * 0.43, 0.42, '#19394b');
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
