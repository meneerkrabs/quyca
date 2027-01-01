import * as T from 'three';
const sides = [-1, 1],
  pi = Math.PI,
  black = 0x151c24,
  trim = 0x33404c,
  chrome = 0xabbec4,
  ivory = 0xffefd0,
  leather = 0x50352e,
  sky = 0x699db6;
// Negative values mark shader-controlled surfaces.
const paint = -1,
  head = -2,
  tail = -3,
  glass = -5,
  shadow = -6;
function spec(w, d, base, r, paint, hip, rows, offset) {
  const seats = [];
  for (const z of rows)
    for (const x of offset ? [offset, -offset] : [0])
      seats.push({ x, y: hip, z, clip: offset ? (seats.length ? 'sit' : 'drive') : 'ride' });
  return { w, d, base, r, paint, seats };
}
export const specs = {
  scooter: spec(0.8, 2, 1.24, 0.244, 0x39c6b2, 0.86, [0.065, -0.29, -0.65]),
  motor: spec(0.8, 2.1, 1.46, 0.31, 0xc93020, 0.87, [0, -0.34, -0.68]),
  golfkar: spec(1.5, 2.86, 1.68, 0.284, 0xe65928, 0.76, [0.05, -0.84], 0.31),
  'golfkar-lang': spec(1.5, 3.74, 2.56, 0.284, 0x39c6b2, 0.76, [0.49, -0.4, -1.29], 0.31),
  taxi: spec(1.76, 4.02, 2.48, 0.31, 0xffbe12, 0.6, [0.03, -0.86], 0.39),
  auto: spec(1.76, 4.02, 2.58, 0.31, 0x2579b0, 0.6, [0.03, -0.86], 0.39),
  suv: spec(1.76, 4.02, 2.58, 0.346, 0x637b64, 0.7, [0.03, -0.86], 0.39),
  pickup: spec(1.76, 4.02, 2.58, 0.346, 0xb14527, 0.7, [0.03], 0.39),
  bus: spec(2.12, 6.96, 4.3, 0.41, 0x079589, 1.05, [2.46, 1.48, 0.57, -0.34, -1.25, -2.16, -3.04], 0.56),
};
const glyph = {
  Q: '75571',
  U: '55557',
  Y: '55222',
  C: '74447',
  A: '75755',
  B: '65656',
  1: '26227',
  2: '71747',
  3: '71717',
  4: '55711',
  5: '74717',
  6: '74757',
  7: '71111',
  8: '75757',
  9: '75717',
};
export function build(kind, lod) {
  const { w, d, base, r, seats } = specs[kind],
    near = !lod,
    far = lod === 2;
  const bike = !seats[0].x,
    motor = kind === 'motor',
    cart = kind.startsWith('golfkar'),
    bus = kind === 'bus',
    taxi = kind === 'taxi',
    pickup = kind === 'pickup',
    tall = pickup || kind === 'suv';
  const pos = [],
    norm = [],
    colors = [],
    joints = [],
    surfaces = [],
    windows = [];
  let joint = [0, 0, 0, 0];
  const fixed = () => (joint = [0, 0, 0, 0]);
  function put(g, c, x, y, z, tilt = 0) {
    if (c === glass) {
      windows.push([g, x, y, z, tilt]);
      return;
    }
    const surface = c === -7 ? -4 : c === sky ? 5 : c < 0 ? -c : 0;
    const rgb = new T.Color(
      c < 0 ? [0, 0xffffff, 0xffefbc, 0xed1712, 0xff9308, sky, 0x0b0e15, 0xff9308][Math.abs(c)] : c,
    );
    g.rotateX(tilt).translate(x, y, z);
    const { position, normal } = g.attributes;
    for (let i = 0; i < (g.index?.count ?? position.count); i++) {
      const k = g.index ? g.index.getX(i) : i;
      pos.push(position.getX(k), position.getY(k), position.getZ(k));
      norm.push(normal.getX(k), normal.getY(k), normal.getZ(k));
      colors.push(rgb.r, rgb.g, rgb.b);
      joints.push(...joint);
      surfaces.push(surface);
    }
  }
  const box = (c, x, y, z, a, b, e, t) => put(new T.BoxGeometry(a, b, e), c, x, y, z, t);
  const oval = (c, x, y, z, a, b, e, t) =>
    put(new T.SphereGeometry(0.5, near ? 10 : 6, near ? 6 : 3).scale(a, b, e), c, x, y, z, t);
  function bar(c, a, b, r, n = 6) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b),
      dir = to.clone().sub(from),
      mid = from.lerp(to, 0.5);
    put(
      new T.CylinderGeometry(r, r, dir.length(), n, 1, true).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
      ),
      c,
      ...mid,
    );
  }
  // Rounded horizontal sections: height, width, depth, longitudinal offset, corner radius.
  function hull(c, ...sections) {
    const vertices = [],
      indices = [],
      steps = near ? 3 : 1,
      n = 4 * (steps + 1);
    for (const [y, a, b, z, corner = 0.12] of sections) {
      const rad = Math.min(a * 0.49, b * 0.49, corner);
      for (let j = 0; j < 4; j++)
        for (let i = 0; i <= steps; i++) {
          const angle = ((j + i / steps) * pi) / 2;
          vertices.push(
            (j === 0 || j === 3 ? 1 : -1) * (a / 2 - rad) + rad * Math.cos(angle),
            y,
            z + (j < 2 ? 1 : -1) * (b / 2 - rad) + rad * Math.sin(angle),
          );
        }
    }
    const top = (sections.length - 1) * n;
    for (let k = 0; k < top; k += n)
      for (let i = 0; i < n; i++) {
        const a = k + i,
          b = k + ((i + 1) % n);
        indices.push(a, a + n, b, b, a + n, b + n);
      }
    for (let i = 1; i < n - 1; i++) indices.push(0, i, i + 1, top, top + i + 1, top + i);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    put(g, c, 0, 0, 0);
  }
  function plate(text, y, z) {
    const u = bike ? 0.009 : 0.016;
    box(taxi || bus ? 0xf6f7f3 : 0xffc213, 0, y, z, 26 * u, 9 * u, 0.018);
    if (!near) return;
    for (let i = 0; i < text.length; i++)
      for (let row = 0; row < 5; row++)
        for (let j = 0; j < 3; j++)
          if (glyph[text[i]][row] & (4 >> j))
            put(new T.PlaneGeometry(u, u), black, (11 - i * 4 - j) * u, y + (2 - row) * u, z - 0.011);
  }
  put(new T.CircleGeometry(1, 16).scale(w * 0.57, d * 0.54, 1), shadow, 0, 0.012, 0, -pi / 2);
  const tyre = bike ? 0.136 : cart ? 0.215 : bus ? 0.27 : 0.198;
  for (const sign of sides)
    for (const side of bike ? [0] : sides) {
      const x = side * (w / 2 - tyre * 0.49),
        z = (sign * base) / 2;
      joint = [x, r, z, sign < 0 ? 1 : 2];
      const axle = (c, rad, width, offset = 0) =>
        put(new T.CylinderGeometry(rad, rad, width, near ? 16 : far ? 6 : 8).rotateZ(pi / 2), c, x + offset, r, z);
      if (near) {
        put(new T.TorusGeometry(r - tyre * 0.45, tyre * 0.46, 6, bike ? 22 : 16).rotateY(pi / 2), black, x, r, z);
        axle(trim, r - tyre * 0.74, tyre * 0.52);
        for (const s of bike ? sides : [side]) {
          put(
            new T.TorusGeometry(r - tyre * 0.8, 0.012, 4, 14).rotateY(pi / 2),
            chrome,
            x + s * tyre * 0.31,
            r,
            z,
          );
          for (let j = 0; j < 3; j++)
            box(chrome, x + s * tyre * 0.34, r, z, 0.026, (r - tyre * 0.78) * 2, 0.032, (j * pi) / 3);
        }
        axle(chrome, 0.055, tyre * 0.96);
      } else {
        axle(black, r, tyre);
        if (!far) axle(chrome, r * 0.57, tyre + 0.012);
      }
      fixed();
    }
  if (bike) {
    const f = base / 2;
    hull(
      paint,
      [0.245, 0.29, 0.34, -0.123],
      [0.44, 0.42, 0.77, -0.294, 0.19],
      [0.57, 0.49, 0.98, -0.35, 0.23],
      [0.69, 0.5, 1.02, -0.37, 0.23],
      [0.77, 0.39, 0.89, -0.36],
    );
    hull(black, [0.73, 0.41, 1.02, -0.36, 0.2], [0.81, 0.43, 1.04, -0.36, 0.2], [0.86, 0.35, 0.96, -0.36, 0.16]);
    if (motor) {
      hull(
        paint,
        [0.59, 0.28, 0.46, 0.25],
        [0.78, 0.465, 0.62, 0.25, 0.22],
        [0.92, 0.4, 0.53, 0.23, 0.2],
        [0.97, 0.24, 0.31, 0.22],
      );
      box(trim, 0, 0.46, 0.14, 0.39, 0.34, 0.39, -0.28);
      if (near) for (let i = 0; i < 6; i++) box(chrome, 0, 0.39 + i * 0.035, 0.15, 0.412, 0.012, 0.38);
    } else {
      hull(paint, [0.145, 0.34, 0.88, 0.13], [0.2, 0.47, 0.97, 0.14], [0.27, 0.45, 0.91, 0.12]);
      box(black, 0, 0.277, 0.15, 0.43, 0.028, 0.54);
      hull(
        paint,
        [0.2, 0.38, 0.18, 0.343],
        [0.43, 0.5, 0.18, 0.413],
        [0.78, 0.51, 0.24, 0.534],
        [0.98, 0.35, 0.21, 0.475],
        [1.04, 0.19, 0.15, 0.45],
      );
      if (near) {
        oval(trim, 0, 0.74, 0.634, 0.24, 0.35, 0.083, 0.19);
        for (let j = 0; j < 4; j++) box(chrome, 0, 0.68 + j * 0.032, 0.671 + j * 0.003, 0.13, 0.008, 0.014);
      }
    }
    box(tail, 0, 0.678, -0.873, 0.28, 0.079, 0.052);
    box(black, 0, 0.52, -0.897, 0.226, 0.235, 0.03);
    plate(motor ? 'QUY52A' : 'CUA73B', 0.513, -0.917);
    if (!far) {
      bar(trim, [0, r, -f], [0, 0.31, 0.08], 0.092);
      bar(chrome, [0.16, 0.33, 0.13], [0.23, 0.31, -0.48], 0.04);
      bar(trim, [0.225, 0.31, -0.32], [0.225, 0.39, -0.85], 0.074, 10);
      bar(chrome, [0.226, 0.32, -0.39], [0.226, 0.374, -0.74], 0.079, 10);
      for (const s of sides) {
        bar(chrome, [s * 0.105, r, -f], [s * 0.19, 0.68, -0.46], 0.027);
        box(s === 1 ? -4 : -7, s * 0.174, 0.67, -0.84, 0.064, 0.056, 0.065);
        if (near) {
          bar(chrome, [s * 0.16, 0.8, -0.69], [s * 0.16, 0.87, -0.94], 0.019);
          bar(black, [s * 0.12, 0.34, -0.01], [s * 0.31, 0.34, -0.01], 0.028);
        }
      }
      if (near) bar(chrome, [-0.16, 0.87, -0.94], [0.16, 0.87, -0.94], 0.019);
    }
    joint = [0, r, f, 3];
    for (const s of sides) {
      bar(chrome, [s * 0.094, r, f], [s * 0.094, 1.14, 0.441], 0.025);
      bar(trim, [s * 0.094, r, f], [s * 0.094, 0.52, f - 0.05], 0.038);
      bar(black, [0, 1.13, 0.45], [s * 0.39, 1.14, 0.38], 0.028);
      box(s === 1 ? -4 : -7, s * 0.176, 1.104, 0.52, 0.063, 0.052, 0.063);
      if (near) {
        bar(chrome, [s * 0.226, 1.14, 0.408], [s * 0.305, 1.33, 0.456], 0.011);
        oval(black, s * 0.32, 1.345, 0.46, 0.158, 0.105, 0.067);
        oval(0x99c5d4, s * 0.32, 1.345, 0.439, 0.135, 0.083, 0.034);
        bar(chrome, [s * 0.24, 1.14, 0.45], [s * 0.38, 1.14, 0.428], 0.009);
      }
    }
    oval(paint, 0, 2 * r + 0.025, f, 0.25, 0.13, 0.59);
    oval(motor ? black : paint, 0, 1.137, 0.47, 0.43, 0.247, 0.266);
    oval(chrome, 0, 1.136, 0.57, 0.289, 0.193, 0.116);
    oval(head, 0, 1.136, 0.598, 0.251, 0.156, 0.099);
    if (near) {
      // Tilt the instrument face up towards the rider.
      oval(black, 0, 1.251, 0.471, 0.245, 0.181, 0.196, -0.55);
      const dial = (c, radius, z) => put(new T.CircleGeometry(radius, 24), c, 0, 1.302, z, 0.56);
      dial(chrome, 0.072, 0.4);
      dial(black, 0.066, 0.396);
      function mark(c, x, y, w, h, a) {
        put(
          new T.PlaneGeometry(w, h).rotateZ(-a),
          c,
          x,
          1.304 + y * Math.cos(0.56),
          0.392 + y * Math.sin(0.56),
          0.56,
        );
      }
      for (let i = -5; i <= 5; i++) {
        const a = i * 0.47;
        mark(i > 3 ? tail : ivory, 0.054 * Math.sin(a), 0.054 * Math.cos(a), 0.003, 0.012, a);
      }
      mark(tail, -0.019, -0.009, 0.004, 0.05, -2.01);
      mark(0x91d4d6, 0, -0.029, 0.036, 0.014, 0);
      for (const s of sides) {
        bar(chrome, [s * 0.248, 0.613, -0.18], [s * 0.248, 0.665, -0.63], 0.008);
        for (let j = 0; j < 3; j++) box(trim, s * 0.25, 0.56, -0.28 - 0.04 * j, 0.012, 0.063, 0.013, -0.42);
      }
    }
    fixed();
  } else {
    const end = d / 2,
      hip = seats[0].y,
      driver = seats[0],
      hood = cart ? 0.87 : bus ? 1.32 : tall ? 1.037 : 0.926;
    const roof = cart ? 1.99 : bus ? 2.75 : tall ? 1.75 : 1.603;
    const front = cart ? end - 0.32 : bus ? end - 0.06 : 1.062,
      rear = cart ? -front : bus ? -front : pickup ? -0.426 : taxi ? -1.48 : -1.91;
    const rake = cart ? 0.18 : bus ? 0.09 : 0.526,
      back = cart || bus || pickup ? 0.05 : taxi ? 0.49 : 0.28;
    box(black, 0, r + 0.04, 0, w - 2 * tyre - 0.035, 0.2, d - 0.12);
    box(bus ? trim : paint, 0, r + 0.107, 0, w - 0.06, 0.305, base - 2 * r - 0.075);
    for (const s of sides) {
      const gap = end - base / 2 - r - 0.023;
      box(trim, 0, r + 0.105, s * (end - gap / 2 - 0.018), w - 0.067, 0.318, gap);
      box(black, 0, r + 0.064, s * (end - 0.025), w - 0.115, 0.11, 0.09);
      if (near) {
        box(black, 0, r - 0.03, 0, w - 0.041, 0.065, base - 2 * r - 0.075);
        for (let j = 0; j < 7; j++)
          box(
            0x726050,
            s * (w / 2 - 0.022),
            r + 0.003 + 0.008 * Math.sin(j),
            0.099 * j - 0.35,
            0.012,
            0.009 + 0.013 * Math.sin(j * 2) ** 2,
            0.032 + 0.015 * Math.cos(j),
          );
        for (const axle of sides)
          put(
            new T.TorusGeometry(r + 0.024, 0.035, 4, 9, pi).rotateY(pi / 2),
            trim,
            s * (w / 2 - 0.026),
            r,
            (axle * base) / 2,
          );
      }
    }
    if (cart) {
      box(black, 0, 0.375, 0, w, 0.082, d - 0.12);
      hull(
        paint,
        [0.5, w - 0.12, 0.74, end - 0.4],
        [0.66, w, 0.86, end - 0.43],
        [0.804, w - 0.05, 0.77, end - 0.47],
        [hood, w - 0.19, 0.49, end - 0.55],
      );
      hull(
        paint,
        [0.52, w - 0.12, 0.68, -end + 0.37],
        [0.65, w, 0.75, -end + 0.38],
        [0.733, w - 0.07, 0.67, -end + 0.4],
      );
    } else {
      hull(
        paint,
        [r * 2 - 0.034, w - 0.08, d - 0.05, 0, 0.18],
        [r * 2 + 0.065, w, d, 0, 0.205],
        [hood - 0.08, w - 0.015, d - 0.04, 0, 0.25],
        [hood, w - 0.106, d - 0.28, -0.038, 0.24],
      );
      if (pickup) {
        box(trim, 0, hood, -1.21, 1.48, 0.03, 1.39);
        for (const s of sides) box(paint, s * 0.79, hood + 0.06, -1.21, 0.099, 0.15, 1.39);
      }
    }
    const topFront = front - rake,
      topRear = rear + back,
      roofD = topFront - topRear + 0.235,
      center = (topFront + topRear) / 2,
      roofW = w - (cart || bus ? 0.035 : 0.177);
    hull(
      cart || bus ? ivory : paint,
      [roof - 0.09, roofW - 0.065, roofD - 0.04, center],
      [roof - 0.039, roofW, roofD, center],
      [roof + 0.02, roofW - 0.114, roofD - 0.18, center],
    );
    const high = roof - 0.071,
      dh = high - hood;
    for (const s of sides) {
      const x = s * (roofW / 2 - 0.043),
        post = cart ? black : paint;
      bar(post, [x, cart ? 0.69 : hood - 0.02, front], [x, high, topFront], cart ? 0.028 : 0.054);
      bar(post, [x, cart ? 0.59 : hood - 0.02, rear], [x, high, topRear], cart ? 0.028 : 0.075);
      if (!cart) {
        if (!far)
          for (let i = 0; i < (bus ? 6 : pickup ? 0 : 1); i++)
            box(black, x, hood + dh / 2, bus ? 2.34 - i * 0.956 : -0.36, 0.053, dh, 0.079);
        if (near)
          for (let i = 0; i < (pickup || bus ? 1 : 2); i++)
            box(chrome, s * w * 0.5, hood - 0.142, -0.19 - i * 0.928, 0.03, 0.043, 0.18);
      }
      if (!far) {
        bar(black, [x, hood + 0.08, front - 0.14], [s * w * 0.541, hood + 0.142, front - 0.146], 0.023);
        oval(trim, s * w * 0.54, hood + 0.144, front - 0.147, 0.21, 0.134, 0.145);
        box(0x9ec8d3, s * w * 0.54, hood + 0.144, front - 0.208, 0.151, 0.083, 0.02);
      }
      const ly = cart ? 0.688 : bus ? 0.91 : hood - 0.191;
      for (const dir of sides) {
        box(black, s * w * 0.31, ly, dir * (end - 0.039), w * 0.255, 0.165, 0.088);
        box(dir > 0 ? head : tail, s * w * 0.294, ly, dir * (end + 0.01), w * 0.173, 0.119, 0.038);
        box(s === 1 ? -4 : -7, s * w * 0.408, ly, dir * (end + 0.008), 0.068, 0.111, 0.032);
      }
      if (bus) {
        // Puerta delantera derecha: dos montantes y el zócalo, sin el asiento de esa fila.
        if (s < 0) {
          for (const z of [1.0, 2.0]) box(trim, s * (w / 2 - 0.02), (hood + roof) / 2 - 0.05, z, 0.045, roof - hood - 0.1, 0.07);
          box(trim, s * (w / 2 - 0.02), hood + 0.02, 1.5, 0.045, 0.05, 1.07);
          box(black, s * (w / 2 - 0.05), r + 0.3, 1.5, 0.035, 0.03, 1.0);
        }
        box(ivory, s * w * 0.5, 1.12, 0, 0.013, 0.149, d - 0.41);
        box(0xf69720, s * w * 0.5, 0.917, 0, 0.013, 0.062, d - 0.41);
      }
    }
    if (!cart) {
      box(trim, 0, hood - 0.19, end - 0.015, w * 0.378, 0.181, 0.053);
      if (near) {
        for (let j = 0; j < 3; j++) box(chrome, 0, hood - 0.244 + j * 0.052, end + 0.017, w * 0.35, 0.012, 0.012);
        bar(chrome, [-0.51, 0.22, -end + 0.32], [-0.51, 0.22, -end], 0.042);
      }
    }
    if (taxi) box(ivory, 0, roof + 0.092, 0, 0.535, 0.165, 0.193);
    plate(
      { auto: 'QUY321', taxi: 'CUA512', bus: 'QUA764', suv: 'YUB438', pickup: 'CAB678' }[kind] ?? 'CUY359',
      cart ? 0.63 : hood - 0.165,
      -end - 0.018,
    );
    if (!far) {
      const seatColor = cart ? ivory : bus ? 0x246483 : leather;
      for (const seat of seats) {
        if (cart && seat.x < 0) continue;
        if (bus && seat.x < 0 && seat.z === 1.48) continue;
        const x = cart ? 0 : seat.x,
          z = seat.z,
          breadth = cart ? 1.26 : 0.56;
        box(trim, x, hip - 0.189, z, breadth - 0.06, 0.245, 0.392);
        box(seatColor, x, hip - 0.055, z, breadth, 0.134, 0.48);
        box(seatColor, x, hip + 0.212, z - 0.281, breadth, 0.51, 0.121, -0.119);
        if (!cart && near) box(seatColor, x, hip + 0.54, z - 0.312, 0.315, 0.18, 0.12);
      }
      const sx = driver.x,
        sy = hip + 0.347,
        sz = driver.z + 0.469;
      box(black, 0, sy - 0.12, sz + 0.246, w - 0.21, 0.212, 0.323);
      bar(trim, [sx, sy - 0.13, sz + 0.17], [sx, sy, sz], 0.046);
      if (near) {
        for (const s of sides) {
          oval(trim, sx + s * 0.085, sy + 0.003, sz + 0.16, 0.18, 0.164, 0.103);
          oval(0x92c8cd, sx + s * 0.085, sy + 0.003, sz + 0.143, 0.14, 0.13, 0.096);
          box(tail, sx + s * 0.085, sy + 0.009, sz + 0.092, 0.009, 0.061, 0.008);
        }
        joint = [sx, sy, sz, 4];
        put(new T.TorusGeometry(0.179, 0.019, 6, 18), black, sx, sy, sz);
        box(trim, sx, sy, sz, 0.355, 0.041, 0.035);
        box(black, sx, sy - 0.07, sz, 0.044, 0.211, 0.035);
        fixed();
      }
    }
    // Draw glass after the interior. Only the windshield is glazed on the carts.
    const pane = (z, lean) =>
      put(
        new T.PlaneGeometry(roofW - 0.08, Math.hypot(dh, lean)),
        glass,
        0,
        hood + dh / 2,
        z + lean / 2,
        Math.atan2(lean, dh),
      );
    pane(front, -rake);
    if (!cart) {
      pane(rear, back);
      for (const s of sides) {
        const paneSide = new T.PlaneGeometry(1, 1).rotateY(pi / 2);
        const attr = paneSide.attributes.position;
        [topFront, topRear, front, rear].forEach((z, i) => attr.setZ(i, z));
        paneSide.scale(1, dh, 1);
        put(paneSide, glass, s * (roofW / 2 - 0.049), hood + dh / 2, 0);
      }
    }
  }
  for (const [g, x, y, z, t] of windows) put(g, sky, x, y, z, t);
  const geometry = new T.BufferGeometry();
  for (const [name, data, size] of [
    ['position', pos, 3],
    ['normal', norm, 3],
    ['color', colors, 3],
    ['joint', joints, 4],
    ['surface', surfaces, 1],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(data, size));
  return geometry;
}
