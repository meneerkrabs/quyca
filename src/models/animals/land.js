import { sculpt } from './sculpt.js';
const black = 0x181523,
  cream = 0xffedd2,
  rust = 0xab4723,
  gold = 0xffb52c,
  red = 0xe72b27,
  sides = [-1, 1];
// Vertex groups: 1/2 opposing steps, 3 tail, 4 head, 5 ears,
// 6 wings, 7 throat, 8 rooster feathers, 9/10 crab steps or fin, 11 neck, 12 comb,
// 13 contact patch, 14/15/16 distant claws, fish and flat body.
function pet({ tube, oval, face }, cat) {
  const coat = cat ? 0xb2a299 : 0xd18b4c,
    dark = cat ? 0x51414a : 0x763f29;
  tube(
    2,
    (i, j) => (j === 6 || j === 5 ? cream : i === 2 ? dark : coat),
    [
      [0, 44, -33, 6, 9],
      [0, 44, -24, 11, 13],
      [0, 46, -9, 9, 10],
      [0, 43, 13, 12, 16],
      [0, 45, 24, 11, 15],
      [0, 48, 30, 6, 9],
    ],
    8,
  );
  tube(
    1,
    (i, j) => (j < 3 ? cream : coat),
    [
      [0, 39, 20, 11, 11],
      [0, 54, 25, 10, 12],
      [0, 65, 34, 8, 8],
    ],
    8,
    11,
  );
  tube(
    2,
    (i, j) => (j >= 5 ? cream : coat),
    [
      [0, 65, 26, 6, 7],
      [0, 66, 33, cat ? 14 : 11, 12],
      [0, 65, 41, cat ? 13 : 10, 11],
      [0, 63, cat ? 46 : 47, 7, 6],
    ],
    8,
    4,
  );
  const nose = cat ? 49 : 57;
  tube(
    2,
    cream,
    [
      [0, 61, 41, 8, 7],
      [0, 61, nose - 2, 6, 5],
      [0, 62, nose, 5, 3],
    ],
    8,
    4,
  );
  oval(cat ? 0xc16d69 : black, 0, 64, nose, 4, 2.6, 2.5, 4);
  tube(
    2,
    black,
    [
      [0, 59, 46, 6, 0.6],
      [0, 59, nose, 4, 0.5],
    ],
    4,
    4,
  );
  for (const s of sides) {
    const x = s * (cat ? 9 : 7),
      z = cat ? 44 : 44;
    oval(cat ? 0xb3d958 : dark, x, 68, z, 3.6, 3.5, 2.5, 4);
    oval(black, x, 68, z + 1.6, cat ? 1.4 : 2.4, 2.6, 1.9, 4);
    oval(cream, x + 0.6, 69, z + 3.1, 0.65, 0.72, 0.65, 4, 4);
    tube(
      1,
      dark,
      [
        [x, 71, 34, 6, 6],
        [s * 11, 78, 33, 5, 4],
        [s * 13, cat ? 89 : 86, 31, 0.6, 1],
      ],
      5,
      5,
    );
    face(0xd99281, [x - s * 3, 75, 39], [s * 14, 76, 37], [s * 13, 84, 34], 5);
    if (cat)
      for (let j = -1; j <= 1; j++) face(cream, [s * 4, 62, 49], [s * 4, 62.6, 49], [s * 24, 62 + j * 4, 48], 4);
    for (const f of sides) {
      const leg = s * f > 0 ? 1 : 2,
        X = s * 8;
      tube(
        1,
        (i) => (i >= 4 ? cream : coat),
        f > 0
          ? [
              [X, 46, 18, 5, 8],
              [X, 30, 17, 4, 5],
              [X, 12, 20, 2.7, 3],
              [X, 4, 19, 2.6, 3],
              [X, 2, 21, 3, 4],
            ]
          : [
              [X, 47, -22, 6, 10],
              [X, 32, -18, 6, 8],
              [X, 17, -28, 3.5, 4],
              [X, 5, -25, 2.7, 3],
              [X, 2, -24, 3, 4],
            ],
        6,
        leg,
      );
      oval(cream, X, 3, f > 0 ? 22 : -22, 4, 3, 6, leg, 4);
    }
  }
  tube(
    2,
    (i) => (i === 4 ? cream : dark),
    cat
      ? [
          [0, 46, -28, 4],
          [0, 60, -40, 4],
          [0, 83, -44, 4],
          [3, 95, -48, 3],
          [6, 94, -55, 2],
        ]
      : [
          [0, 48, -28, 4],
          [0, 46, -40, 3.8],
          [0, 38, -51, 3],
          [0, 34, -60, 2],
          [0, 35, -67, 0.7],
        ],
    6,
    3,
  );
}
function chicken({ oval, tube, point, face }) {
  tube(
    2,
    (i, j) => (i < 2 ? 0x34443c : j > 4 ? cream : rust),
    [
      [0, 31, -20, 3, 5],
      [0, 24, -11, 10, 11],
      [0, 24, 2, 13, 14],
      [0, 25, 12, 9, 12],
      [0, 30, 16, 5, 6],
    ],
    8,
  );
  tube(
    1,
    gold,
    [
      [0, 21, 8, 10, 9],
      [0, 35, 12, 6, 6],
      [0, 43, 14, 4, 4],
    ],
    8,
    4,
  );
  oval(rust, 0, 43, 15, 5, 6, 6, 4, 8);
  point(gold, [0, 42, 19], [0, 41, 26], 3, 4);
  oval(red, 0, 38, 19, 2, 4, 2, 4);
  for (let j = 0; j < 4; j++) oval(red, 0, 48 + Math.sin(j), 11 + j * 2.4, 1.5, 2.6, 2, 12, 4);
  for (const s of sides) {
    oval(black, 4.4 * s, 44, 17, 1, 1.3, 1.3, 4);
    oval(0xb96430, 10 * s, 25, -2, 4, 9, 13);
    const leg = s > 0 ? 1 : 2;
    tube(
      1,
      (i) => (i < 2 ? rust : gold),
      [
        [5 * s, 20, 0, 4],
        [5 * s, 12, 1, 2],
        [5 * s, 8, -2, 1],
        [5 * s, 1, 0, 0.8],
      ],
      5,
      leg,
    );
    for (let j = -1; j <= 1; j++) point(gold, [5 * s, 1, 0], [5 * s + j * 4, 0.4, 6], 1, leg);
    for (let j = 0; j < 4; j++) {
      const x = s * (2 + j * 1.5);
      tube(
        2,
        j % 2 ? 0x163c42 : 0x286562,
        [
          [x, 28, -11, 2, 5],
          [x, 40 - j * 3, -23, 2, 5],
          [x, 46 - j * 4, -33, 1, 3],
          [x, 39 - j * 5, -42, 0.4, 1],
        ],
        4,
        8,
      );
      face(cream, [s * 14, 25 + j, -4], [s * 13, 28 + j, -6], [s * 11, 24 + j, -16]);
    }
  }
}
function iguana({ tube, oval, face, point }, negra) {
  const green = negra ? 0x434143 : 0x769849;
  if (negra) {
    // Anillos de escamas espinosas en la cola de Ctenosaura.
    for (let z=-65;z<-20;z+=4) {
      const y=6+(z+65)*.11, r=2+(z+65)*.10;
      for (let i=0;i<7;i++) {
        const x=Math.cos(i*Math.PI/6), h=Math.sin(i*Math.PI/6);
        point(0x272632,[x*r,y+h*r,z],[x*(r+1.6),y+h*(r+1.6),z-2],1.2);
      }
    }
  }
  tube(
    2,
    (i, j) => negra ? (j>4 ? 0x938774 : i%2 && i<12 ? 0x282735 : 0x776f66) :
      (j > 4 ? 0xc7c879 : i % 3 ? green : 0x446335),
    [
      [0, 4, -89, 0.4],
      [0, 5, -76, 1],
      [0, 6, -66, 2],
      [0, 7, -58, 2.6],
      [0, 8, -48, 3],
      [0, 9, -41, 4],
      [0, 10, -32, 5],
      [0, 11, -19, 7],
      [0, 11, -3, 11, 9],
      [0, 12, 13, 9],
      [0, 16, 23, 6],
      [0, 20, 30, 8],
      [0, 20, 40, 7, 6],
      [0, 19, 45, 4, 4],
    ],
    8,
  );
  for (let z = -46; z < 31; z += 3) {
    const y = z < -12 ? 21 + (z + 12) * 0.31 : 20 + Math.max(z - 12, 0) * 0.4;
    face(negra ? 0x282834 : 0xa1bf4a, [0, y - 2, z], [0, y - 2, z + 4], [0, y + 5 + z * 0.08, z - 3]);
  }
  if (!negra) tube(
    2,
    0xe5953b,
    [
      [0, 13, 20, 1, 3],
      [0, 10, 29, 1, 8],
      [0, 13, 38, 1, 2],
    ],
    5,
  );
  for (const s of sides) {
    oval(negra ? 0x52494b : 0xcbce94, s * 7, 18, 30, 2, 4, 4);
    oval(gold, s * 7, 23, 36, 1.7, 2, 2);
    oval(black, s * 8, 23, 36, 1, 1, 1);
    for (const f of sides) {
      const id = f * s > 0 ? 1 : 2,
        z = f * 14;
      tube(
        0,
        green,
        [
          [s * 6, 12, z, 4],
          [s * 14, 8, z - f * 6, 3],
          [s * 18, 2, z + 2, 2],
        ],
        6,
        id,
      );
      for (let j = -2; j <= 2; j++)
        point(negra ? black : 0x516d36, [18 * s, 2, z + 2], [s * (22 + j * 2), 0.4, z + 9 - j * j], 1, id);
    }
  }
}
function crab({ tube, point, face }) {
  tube(
    2,
    (i, j) => (j < 3 ? 0x302439 : 0x693848),
    [
      [0, 10, -10, 7, 3],
      [0, 11, 0, 15, 8],
      [0, 11, 9, 12, 5],
    ],
    6,
  );
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      const z = j * 5 - 10,
        id = 9 + (j % 2),
        knee = [s * (21 + (j % 2) * 3), 12, z * 1.7];
      tube(
        0,
        0x402437,
        [
          [s * 9, 10, z, 2.3],
          [...knee, 1.5],
        ],
        3,
        id,
      );
      point(0x8a4841, knee, [s * (29 + (j % 2) * 3), 0, z * 2.4], 2, id);
    }
    tube(
      2,
      0x893742,
      [
        [s * 11, 10, 5, 3],
        [s * 19, 12, 11, 4],
        [s * 16, 16, 17, 6],
        [s * 14, 16, 21, 4],
      ],
      4,
    );
    for (const k of sides) point(0xea9166, [s * (14 + k * 2), 16, 20], [s * (10 + k * 2), 17 + k * 3, 28], 2.6);
    tube(
      1,
      black,
      [
        [s * 6, 14, 8, 1.7],
        [s * 6, 20, 10, 2.1],
      ],
      4,
    );
    face(gold, [s * 4, 19, 12.2], [s * 8, 19, 12.2], [s * 6, 21, 11]);
  }
}
function bird({ tube, oval, point, face }, pel) {
  const body = pel ? 0x755843 : 0x242135;
  tube(
    2,
    body,
    [
      [0, 0, -38, 3, 2],
      [0, 1, -22, 9, 9],
      [0, 0, 6, 12, 12],
      [0, 2, 22, 9, 10],
      [0, 7, 30, 6, 5],
    ],
    8,
  );
  tube(
    2,
    pel ? cream : black,
    [
      [0, 5, 17, 7],
      [0, 11, 26, 7],
      [0, 12, 34, 8],
      [0, 11, 41, 5],
    ],
    8,
  );
  if (pel) {
    tube(
      2,
      0xca8650,
      [
        [0, 8, 34, 5],
        [0, 3, 45, 6, 8],
        [0, 4, 59, 4, 6],
        [0, 7, 76, 1],
      ],
      8,
    );
    tube(
      2,
      0xe5bc7b,
      [
        [0, 12, 38, 5, 2],
        [0, 10, 63, 3, 2],
        [0, 8, 77, 1, 1],
        [0, 5, 78, 0.6],
      ],
      6,
    );
  } else {
    oval(red, 0, -3, 25, 10, 11, 13, 7, 8);
    tube(
      2,
      0x968f97,
      [
        [0, 11, 39, 3],
        [0, 10, 55, 1.5],
        [0, 7, 56, 0.5],
      ],
      6,
    );
  }
  for (const s of sides) {
    oval(pel ? black : cream, s * 6, 13, 37, 1.7, 2, 2);
    oval(black, s * 7, 13, 37, 1.2, 1.2, 1.2);
    tube(
      2,
      body,
      [
        [0, 0, -22, 6, 3],
        [s * 6, 0, -37, 6, 2],
        [s * (pel ? 10 : 22), 1, pel ? -48 : -72, pel ? 5 : 0.5, 1],
      ],
      5,
    );
    tube(
      0,
      body,
      [
        [s * 6, 2, 2, 5, 16],
        [s * 36, 7, 3, 4, 19],
        [s * 65, 8, 13, 3, 15],
        [s * 91, 6, pel ? 6 : -1, 2, pel ? 12 : 6],
        [s * 110, 4, -10, 1, 1],
      ],
      6,
      6,
    );
    for (let j = 0; j < 10; j++) {
      const x = 12 + j * 8,
        z = j < 6 ? 0 : 7;
      tube(
        0,
        j % 2 ? body : black,
        [
          [s * x, 4, z, 2, 6],
          [s * (x + 9), 4, z - 10, 1.6, 8],
          [s * (x + 15 + j * 1.5), 3, z - 22 + j * 0.6, 0.5, 1],
        ],
        4,
        6,
      );
    }
  }
}
function distant({ tube, face, point }, kind) {
  if (kind === 'shell') {
    for (const s of sides) {
      face(black, [0, 13, 13], [s * 24, 3, 0], [0, 12, -14], 16);
      face(black, [s * 24, 3, 0], [0, 13, 13], [0, 2, 0], 16);
      point(rust, [s * 12, 10, 5], [s * 18, 15, 22], 6, 14);
    }
    tube(
      2,
      0x3ab6b1,
      [
        [0, 0, -30, 1],
        [0, 0, 1, 8, 11],
        [0, 0, 25, 2],
      ],
      4,
      15,
    );
  } else if (kind === 'sky') {
    tube(
      2,
      black,
      [
        [0, 0, -44, 3],
        [0, 1, 9, 10],
        [0, 6, 49, 2],
      ],
      4,
    );
    for (const s of sides) {
      face(black, [0, 0, -17], [0, 2, 18], [s * 73, 6, 21], 6);
      face(black, [0, 0, -17], [s * 73, 6, 21], [s * 115, 2, -14], 6);
    }
  } else {
    tube(
      2,
      0xb67c51,
      [
        [0, 42, -30, 6],
        [0, 43, 15, 14],
        [0, 61, 38, 10],
        [0, 60, 50, 4],
      ],
      4,
    );
    for (const s of sides)
      for (const f of sides) point(0x754a39, [s * 7, 43, f * 20], [s * 8, 0, f * 21], 6, s * f > 0 ? 1 : 2);
    point(0x754a39, [0, 46, -21], [0, 54, -61], 4);
  }
}
export function model(k) {
  return sculpt((p) => {
    // Contact shadow belongs to the same batch and triangle budget.
    const footprint = { kat: [16, 34], hond: [16, 34], kip: [12, 14], krab: [20, 14], leguaan: [16, 33], iguanaNegra: [16, 33] }[k];
    if (footprint) {
      const edge = (a) => [footprint[0] * Math.cos(a), 0.12, footprint[1] * Math.sin(a)];
      for (let i = 0; i < 10; i++)
        p.face(0x695848, [0, 0.12, 0], edge((i * Math.PI) / 5), edge(((i + 1) * Math.PI) / 5), 13);
    }
    switch (k) {
      case 'hond':
      case 'kat':
        return pet(p, k === 'kat');
      case 'kip':
        return chicken(p);
      case 'leguaan':
      case 'iguanaNegra':
        return iguana(p, k === 'iguanaNegra');
      case 'krab':
        return crab(p);
      case 'pelikaan':
      case 'fregatvogel':
        return bird(p, k === 'pelikaan');
      default:
        return distant(p, k);
    }
  });
}
