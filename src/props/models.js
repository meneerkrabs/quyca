import * as T from 'three';
const cream = 0xfff6dc,
  wood = 0xac6234,
  metal = 0x647681,
  black = 0x282932,
  leaf = 0x418934,
  gold = 0xffb92c,
  red = 0xe94836,
  blue = 0x108bb0;
const sides = [-1, 1];
// Alle onderdelen in lokale meters. Hergebruik ook de lokale matrices per variant.
export function model(kind, near, c = null) {
  const parts = [];
  function part(shape, color, x, y, z, w, h, d, rx = 0, rz = 0, ry = 0) {
    const matrix = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(rx, ry, rz))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z);
    parts.push({ shape, color: color === null ? null : new T.Color(color), matrix });
  }
  const box = (...args) => part('box', ...args),
    ball = (...args) => part('ball', ...args),
    tube = (color, x, y, z, w, h, d = w, rx = 0, rz = 0) => part('tube', color, x, y, z, w, h, d, rx, rz);
  const label = (id, x, y, z, w, h = w) => part(id, 0xffffff, x, y, z, w, h, 1);
  function parasol() {
    tube(wood, 0, 1.2, 0, 0.075, 2.55);
    part('shade', c, 0, 2.4, 0, 2.85, 0.69, 2.85);
    if (near) {
      ball(cream, 0, 2.78, 0, 0.14, 0.17, 0.14);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        box(i % 2 ? cream : c, 1.36 * Math.sin(a), 2, 1.36 * Math.cos(a), 0.74, 0.17, 0.04, 0, 0, a);
      }
    }
  }
  function mesh(w, y, h, z) {
    for (let i = -4; i <= 4; i++) box(cream, (w * i) / 8, y, z, 0.019, h, 0.018);
    for (let i = -2; i <= 2; i++) box(cream, 0, y + (i * h) / 4, z, w, 0.02, 0.018);
  }
  if (kind.startsWith('sign')) {
    tube(metal, 0, 1.22, 0, 0.075, 2.52);
    label(kind, 0, 2.28, 0.05, 0.84);
    return parts;
  }
  switch (kind) {
    case 'pole':
      tube(0x927759, 0, 4, 0, 0.26, 8.4);
      box(wood, 0, 7.7, 0, 1.65, 0.13, 0.15);
      if (near) {
        tube(metal, 0.32, 6.56, 0, 0.51, 0.88);
        tube(black, 0.32, 7, 0, 0.55, 0.07);
        for (const x of [-0.72, 0, 0.72]) tube(cream, x, 7.9, 0, 0.12, 0.32);
      }
      break;
    case 'fruit':
    case 'cart':
    case 'coco': {
      const cart = kind === 'cart';
      box(c, 0, 0.58, 0, 1.85, 0.74, 0.94);
      box(cream, 0, 0.97, 0, 2, 0.09, 1.05);
      for (const s of sides) tube(wood, 0.88 * s, 1.59, -0.38, 0.08, 1.57);
      for (let i = -3; i <= 3; i++) box(i % 2 ? cream : c, i * 0.32, 2.27, 0, 0.324, 0.15, 1.58, 0.14);
      if (near) {
        for (const s of sides) {
          tube(black, s * 0.71, 0.25, 0.47, 0.52, 0.13, 0.52, Math.PI / 2);
          tube(metal, s * 0.71, 0.25, 0.55, 0.34, 0.05, 0.34, Math.PI / 2);
        }
        label(kind, 0, 2.07, 0.81, 1.64, 0.46);
        for (let i = -3; i <= 3; i++) {
          box(i % 2 ? cream : c, i * 0.32, 2.025, 0.76, 0.322, 0.245, 0.07);
          box(wood, i * 0.255, 0.74, 0.485, 0.22, 0.36, 0.03);
        }
        if (cart) {
          for (const s of sides) {
            tube(metal, s * 0.41, 1.16, 0, 0.64, 0.27);
            ball(cream, s * 0.41, 1.31, 0, 0.64, 0.16, 0.64);
            tube(black, s * 0.41, 1.41, 0, 0.1, 0.07);
          }
        } else
          for (let i = -3; i <= 3; i++)
            for (let j = -1; j <= 1; j++)
              ball(
                kind === 'coco' ? 0x91a638 : i < 0 ? gold : i < 2 ? red : leaf,
                i * 0.256,
                1.15 + (1 - Math.abs(j)) * 0.06,
                j * 0.26,
                0.26,
                0.29,
                0.26,
              );
      }
      break;
    }
    case 'cafe':
    case 'shade':
      parasol();
      if (kind === 'cafe') {
        tube(cream, 0, 0.8, 0, 1.19, 0.085);
        tube(metal, 0, 0.41, 0, 0.14, 0.8);
        if (near)
          for (const s of sides) {
            box(cream, s * 0.95, 0.46, 0, 0.54, 0.075, 0.54);
            for (const j of sides) {
              for (const k of sides) tube(cream, s * 0.95 + j * 0.21, 0.24, k * 0.21, 0.058, 0.5);
              box(cream, s * 1.19, 0.72, j * 0.21, 0.065, 0.51, 0.06, 0, -s * 0.14);
            }
            for (let k = -1; k <= 1; k++) box(cream, s * 1.2, 0.74, k * 0.11, 0.04, 0.47, 0.06, 0, -s * 0.14);
            box(cream, s * 1.22, 0.97, 0, 0.08, 0.1, 0.54);
          }
      } else
        for (const s of sides) {
          box(cream, 0.76 * s, 0.36, 0.28, 0.69, 0.12, 1.43);
          box(c, 0.76 * s, 0.63, -0.67, 0.69, 0.11, 0.89, 0.72);
          if (near) for (const k of sides) box(wood, 0.76 * s, 0.18, 0.25 + k * 0.49, 0.61, 0.41, 0.07);
        }
      break;
    case 'board':
      for (const s of sides) box(wood, 0, 0.6, s * 0.17, 0.76, 1.24, 0.07, s * 0.26);
      label('menu', 0, 0.65, 0.34, 0.7, 1);
      break;
    case 'pot':
      tube(wood, 0, 0.29, 0, 0.68, 0.6);
      tube(0xd78452, 0, 0.57, 0, 0.78, 0.12);
      ball(leaf, 0, 0.86, 0, 0.93, 0.75, 0.86);
      if (near)
        for (let i = -2; i <= 2; i++)
          ball(i % 2 ? gold : red, i * 0.17, 1.08 - i * i * 0.035, 0.26, 0.16, 0.16, 0.15);
      break;
    case 'bin':
      tube(c, 0, 0.49, 0, 0.65, 1);
      tube(black, 0, 0.99, 0, 0.72, 0.12);
      ball(c, 0, 1.066, 0, 0.71, 0.23, 0.71);
      if (near) box(black, 0, 0.85, 0.305, 0.36, 0.12, 0.05);
      break;
    case 'bench':
      for (const s of sides) box(metal, 0.68 * s, 0.24, 0, 0.12, 0.54, 0.56);
      for (let i = -1; i <= 1; i++) {
        box(wood, 0, 0.53, i * 0.19, 1.83, 0.08, 0.17);
        box(wood, 0, 0.8 + i * 0.15, -0.27, 1.83, 0.13, 0.07);
      }
      break;
    case 'bike':
      for (const s of sides) {
        part('ring', black, s * 0.59, 0.36, 0.13, 0.68, 0.68, 0.68);
        box(c, s * 0.39, 0.55, 0.13, 0.049, 0.59, 0.048, 0, s * 0.7);
        tube(metal, s * 0.52, 0.36, -0.14, 0.05, 0.8);
      }
      box(metal, 0, 0.76, -0.14, 1.09, 0.055, 0.06);
      box(c, 0, 0.66, 0.13, 0.78, 0.06, 0.06);
      if (near) {
        box(c, 0, 0.39, 0.13, 1.17, 0.05, 0.04);
        box(c, 0.44, 0.67, 0.13, 0.05, 0.81, 0.06, 0, 0.36);
        box(black, 0.3, 1, 0.13, 0.06, 0.06, 0.48);
        box(black, -0.27, 0.84, 0.13, 0.29, 0.097, 0.16);
        for (const s of sides)
          for (let i = 0; i < 5; i++) box(metal, s * 0.59, 0.36, 0.13, 0.013, 0.61, 0.014, 0, i * 0.628);
      }
      break;
    case 'crate':
      tube(metal, -0.39, 0.4, 0, 0.44, 0.74);
      ball(metal, -0.39, 0.74, 0, 0.44, 0.26, 0.44);
      tube(red, -0.39, 0.9, 0, 0.17, 0.12);
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 3; i++) box(c, 0.23, j * 0.34 + 0.08 + i * 0.105, 0, 0.66, 0.083, 0.51);
      if (near) for (let i = -1; i <= 1; i++) tube(0x225536, 0.23 + i * 0.17, 0.73, 0, 0.09, 0.24);
      break;
    case 'fence':
    case 'wall':
      for (const s of sides) box(cream, s * 1.4, 0.48, 0, 0.18, 1.12, 0.22);
      if (kind === 'wall') box(0xeac494, 0, 0.39, 0, 2.8, 0.89, 0.19);
      else {
        for (const s of sides) box(wood, 0, 0.53 + s * 0.22, 0, 2.8, 0.11, 0.1);
        if (near) for (let i = -5; i <= 5; i++) box(c, i * 0.25, 0.48, 0.07, 0.14, 1, 0.08);
      }
      break;
    case 'laundry':
    case 'hammock':
    case 'volley': {
      const net = kind === 'volley',
        w = net ? 7.8 : 3.5,
        h = net ? 2.45 : 1.86;
      for (const s of sides) tube(wood, (s * w) / 2, h / 2, 0, 0.11, h + 0.25);
      if (kind === 'hammock') {
        for (let i = -4; i <= 4; i++)
          box(i % 2 ? c : gold, i * 0.4, 0.72 + i * i * 0.051, 0, 0.62, 0.084, 0.8, 0, Math.atan(i * 0.255));
      } else {
        box(cream, 0, h, 0, w, 0.047, 0.04);
        if (net) {
          box(cream, 0, h - 0.97, 0, w, 0.05, 0.04);
          if (near) mesh(w, h - 0.48, 0.96, 0);
        } else
          for (let i = -2; i <= 2; i++) {
            box(i % 2 ? cream : c, i * 0.61, h - 0.36, 0, 0.37, 0.74, 0.045);
            if (near && i % 2)
              for (const s of sides) box(cream, i * 0.61 + s * 0.22, h - 0.14, 0, 0.14, 0.26, 0.05, 0, 0.24 * s);
            if (near) box(wood, i * 0.61, h, 0.02, 0.04, 0.12, 0.05);
          }
      }
      break;
    }
    case 'tent':
      for (const i of sides) {
        for (const j of sides) tube(wood, i * 1.38, 1.14, j * 1.2, 0.085, 2.38);
        box(c, i * 0.77, 2.48, 0, 1.73, 0.1, 2.96, 0, -i * 0.35);
      }
      box(cream, 0, 1.1, -1.21, 2.78, 2.21, 0.05);
      break;
    case 'surf':
      for (const s of sides) {
        ball(s === 1 ? c : gold, s * 0.38, 1, 0, 0.58, 2.43, 0.19, 0, -s * 0.19);
        box(cream, s * 0.38, 1, 0.094, 0.042, 2, 0.02, 0, -s * 0.19);
      }
      break;
    case 'towel':
      box(c, 0, 0.057, 0, 0.96, 0.036, 2);
      for (const s of sides) box(cream, 0, 0.08, 0.84 * s, 0.96, 0.019, 0.1);
      box(blue, 0.86, 0.23, 0, 0.58, 0.45, 0.46);
      box(cream, 0.86, 0.46, 0, 0.62, 0.09, 0.5);
      break;
    case 'pier':
      box(wood, 0, 0.19, 0, 1.95, 0.47, 4.72);
      for (const s of sides) for (const j of sides) tube(wood, s * 0.93, 0.33, j * 2, 0.21, 1.65);
      if (near) {
        for (let i = -8; i <= 8; i++) box(0xe8b275, 0, 0.44, i * 0.27, 2, 0.06, 0.245);
        for (let i = -4; i <= 4; i++) {
          box(cream, -0.93, 0.8, i * 0.5, 0.02, 0.63, 0.022);
          if (i % 2 === 0) ball(i % 4 ? cream : red, -0.93, 1.06, i * 0.5, 0.23, 0.26, 0.23);
        }
        for (let i = -2; i <= 2; i++) box(cream, -0.93, 0.8 + i * 0.14, 0, 0.018, 0.022, 4);
        for (let i = 0; i < 4; i++)
          part('ring', 0xc59254, 0.54, 0.52 + i * 0.05, -1.34, 0.64, 0.64, 0.64, Math.PI / 2);
        part('ring', red, 0.94, 0.77, -1.97, 0.62, 0.62, 0.62);
      }
      break;
    case 'net':
      for (const s of sides) tube(wood, s, 0.65, 0, 0.1, 1.4);
      mesh(2, 0.76, 1, 0);
      for (let i = -2; i <= 2; i++) ball(i % 2 ? red : cream, i * 0.39, 1.23, 0, 0.22, 0.24, 0.21);
      break;
    case 'boat':
    case 'canoe': {
      const boat = kind === 'boat',
        w = boat ? 1.66 : 0.81,
        l = boat ? 4.5 : 3.93;
      ball(c, 0, 0.28, 0, w, 1, l);
      ball(cream, 0, 0.51, 0, w * 0.97, 0.63, l * 0.95);
      ball(blue, 0, 0.62, 0, w * 0.81, 0.48, l * 0.85);
      if (near) {
        for (const j of sides) box(wood, 0, 0.86, j * 0.64, w * 0.78, 0.07, 0.24);
        if (boat) {
          box(black, 0, 0.68, -1.96, 0.4, 0.68, 0.39);
          for (const s of sides) for (const j of sides) tube(metal, s * 0.55, 1.36, j * 0.66, 0.056, 1.41);
          box(c, 0, 2, 0, 1.56, 0.1, 1.94);
          part('ring', cream, 0.82, 0.59, 0, 0.53, 0.53, 0.53, 0, 0, Math.PI / 2);
          for (let j = 0; j < 3; j++) part('ring', wood, 0, 0.91 + j * 0.04, 1.06, 0.45, 0.45, 0.45, Math.PI / 2);
        }
      }
      break;
    }
  }
  return parts;
}
