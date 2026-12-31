import { sculpt } from './sculpt.js';
const ink = 0x0d1c29,
  ivory = 0xffefcd,
  gold = 0xffbf24,
  sides = [-1, 1];
export function marine(kind) {
  return sculpt(({ tube, oval, point, face }) => {
    function eyes(x, y, z, r) {
      for (const s of sides) {
        oval(gold, x * s, y, z, r, r, r);
        oval(ink, (x + r * 0.5) * s, y, z, r * 0.8, r * 0.8, r * 0.8);
      }
    }
    if (kind === 'ray') {
      tube(
        2,
        0x506572,
        [
          [0, 0, -25, 4, 2],
          [0, 0, -9, 14, 5],
          [0, 0, 14, 15, 6],
          [0, 0, 29, 4, 1],
        ],
        8,
      );
      tube(
        2,
        ink,
        [
          [0, 0, -18, 3],
          [0, 0, -39, 1.3],
          [3, 1, -72, 0.7],
          [1, 1, -103, 0.2],
        ],
        6,
        10,
      );
      for (const s of sides) {
        tube(
          0,
          (i, j) => (j === 1 || j === 2 ? ivory : 0x496477),
          [
            [s * 3, 0, 1, 5, 26],
            [s * 17, 0, 0, 4, 21],
            [s * 35, 2, -3, 2, 12],
            [s * 54, 6, -9, 0.3, 1],
          ],
          8,
          6,
        );
        for (let j = 0; j < 12; j++)
          oval(0xb7e8eb, s * (12 + j * 2.4), 4.2 + j * 0.1, ((j % 3) - 1) * 6, 0.95, 0.6, 1, 0, 4);
      }
      eyes(6, 5, 16, 2);
      return;
    }
    if (kind === 'turtle') {
      const olive = 0x7a8737;
      tube(
        2,
        (i, j) => (j >= 5 ? 0xe6d07c : 0x514329),
        [
          [0, 0, -27, 4, 2],
          [0, 1, -16, 16, 8],
          [0, 2, 3, 21, 11],
          [0, 1, 18, 15, 8],
          [0, 0, 25, 6, 4],
        ],
        10,
      );
      for (let j = -2; j <= 2; j++) oval(0xa57c38, 0, 11 - j * j * 1.7, j * 9, 7, 3, 5);
      tube(
        2,
        olive,
        [
          [0, 0, 18, 5],
          [0, 2, 27, 5],
          [0, 5, 34, 7],
          [0, 4, 40, 4],
        ],
        8,
      );
      eyes(5, 7, 36, 1.6);
      for (const s of sides) {
        for (let j = -1; j <= 1; j++) oval(0x94652b, s * 11, 8.5 - j * j * 2, j * 11, 6, 3, 6);
        tube(
          0,
          olive,
          [
            [s * 11, 0, 14, 3, 6],
            [s * 23, 1, 18, 3, 6],
            [s * 34, -3, 10, 2, 5],
            [s * 41, -9, -2, 0.5, 1],
          ],
          6,
          6,
        );
        tube(
          0,
          olive,
          [
            [s * 9, 0, -14, 3, 5],
            [s * 17, -2, -23, 2, 6],
            [s * 21, -3, -30, 0.6, 2],
          ],
          6,
        );
      }
      return;
    }
    if (kind === 'eel') {
      const green = 0x758638;
      tube(
        2,
        (i, j) => ((i + j * 3) % 4 ? green : 0x37452c),
        Array.from({ length: 20 }, (_, j) => [
          8 * Math.sin(j * 0.55),
          j < 15 ? 0 : (j - 15) * 2,
          j * 6 - 78,
          Math.min(6, 0.5 + j * 0.5),
          Math.min(8, 1 + j * 0.65),
        ]),
        8,
        10,
      );
      tube(
        2,
        green,
        [
          [0, 9, 31, 6, 6],
          [0, 13, 40, 5, 5],
          [0, 15, 49, 2, 2],
        ],
        8,
      );
      tube(
        2,
        green,
        [
          [0, 4, 32, 5, 4],
          [0, 2, 46, 2, 1],
        ],
        6,
      );
      for (let j = 0; j < 6; j++) point(ivory, [0, 4, 35 + j * 2], [0, 7, 35 + j * 2], 0.8);
      eyes(4, 15, 41, 1.4);
      return;
    }
    const shark = kind === 'shark',
      long = kind === 'barracuda',
      angel = kind === 'angel',
      lion = kind === 'lion';
    const [l, h, w, body, fin] = {
      shark: [75, 12, 14, 0x958275, 0x806856],
      barracuda: [53, 5, 5, 0xb6d5de, 0x345264],
      angel: [19, 15, 5, 0x194bad, gold],
      lion: [16, 8, 6, 0xab3926, 0xffd6b7],
      parrot: [26, 10, 7, 0x10bcaa, 0xfc6684],
    }[kind];
    const path = [0.19, 0.36, 0.51, 0.65, 0.81, 0.9, 0.98, 1, 1, 0.97, 0.89, 0.75, 0.53, 0.31].map((r, j) => [
      0,
      0,
      l * (j / 6.5 - 1),
      r * w,
      r * h,
    ]);
    tube(
      2,
      (i, j) => {
        if (lion) return i % 3 === 1 ? ivory : i % 3 === 2 ? 0x732421 : body;
        if (angel) return i === 11 ? ink : i % 4 === 2 ? 0x59e4ff : body;
        if (long && i % 2 && j < 5) return fin;
        if (!shark && !long) return j >= 5 ? 0x54e49f : i === 10 || j === 2 ? fin : body;
        return j >= 5 ? ivory : j === 1 || j === 2 ? fin : body;
      },
      path,
      8,
    );
    eyes(w * 0.76, h * 0.27, l * 0.69, long ? 1.4 : h * 0.16);
    for (const s of sides) {
      const fork = shark && s > 0 ? 1.78 : 1.42;
      tube(
        2,
        fin,
        [
          [0, 0, -l * 0.89, 1, h * 0.18],
          [0, s * h * 0.28, -l * 1.14, 1.4, h * 0.34],
          [0, s * h * (long ? 1.35 : 0.88), -l * fork, 0.4, h * (angel ? 0.38 : 0.13)],
        ],
        6,
        10,
      );
      tube(
        0,
        fin,
        [
          [s * w * 0.7, 0, l * 0.24, 2, l * 0.16],
          [s * w * 1.4, -2, 0, 1, l * 0.15],
          [s * w * (shark ? 2.7 : 2), -4, -l * 0.29, 0.3, 0.6],
        ],
        5,
      );
      if (angel)
        tube(
          2,
          gold,
          [
            [0, s * h * 0.78, 6, 1, 2],
            [0, s * h, -7, 1, 4],
            [0, s * h * 1.2, -23, 0.2, 0.3],
          ],
          5,
        );
      if (shark) {
        point(fin, [s * 4, -2, 72], [s * 5, -10, 72], 1);
        for (let j = 0; j < 5; j++)
          face(0x493831, [s * 13, 3, 20 + j * 2], [s * 14, -4, 18 + j * 2], [s * 14, 3, 19 + j * 2]);
      }
      if (lion)
        for (let j = 0; j < 8; j++) {
          const z = 6 - j * 3;
          tube(
            0,
            (i) => (i % 2 ? body : ivory),
            [
              [s * 4, 0, 5, 1, 1.5],
              [s * 10, -2, z * 0.5, 1, 1.5],
              [s * 14, -3, z, 1, 1.5],
              [s * 18, -4, z * 1.35, 0.3, 0.5],
            ],
            4,
          );
        }
    }
    if (lion)
      for (let j = -5; j <= 5; j++)
        tube(
          1,
          (i) => (i % 2 ? body : ivory),
          [
            [0, 4, j * 2, 0.8],
            [0, 10, j * 2.5, 1],
            [0, 14, j * 3, 0.7],
            [0, 20 - Math.abs(j), j * 3.7, 0.15],
          ],
          4,
        );
    else if (shark || long) {
      for (const z of [-0.6, -0.18])
        tube(
          1,
          fin,
          [
            [0, h * 0.65, z * l, 2, l * 0.13],
            [0, h * 1.48, (z - 0.1) * l, 1, l * 0.08],
            [0, h * 1.92, (z - 0.19) * l, 0.3, 0.4],
          ],
          5,
        );
      if (long)
        tube(
          2,
          ivory,
          [
            [0, -1, 46, 4, 2],
            [0, -1, 56, 2, 1],
            [0, 0, 58, 0.5, 0.5],
          ],
          6,
        );
    } else if (!angel && !lion) {
      oval(ivory, 0, 0, l, 3, 3, 2);
      tube(
        2,
        0x257dc6,
        [
          [0, 7, -17, 1, 2],
          [0, 11, -6, 1, 2],
          [0, 9, 11, 1, 1],
        ],
        5,
      );
    }
  });
}
