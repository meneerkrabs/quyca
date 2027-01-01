import { amarres, paseos } from './pedales.js';
import * as T from 'three';
import { people } from '../models/people.js';

export function afluencia(dia, hora) {
  if (hora < 5 || hora >= 19) return 0;
  return dia === 0 || dia === 6 ? (hora >= 9 ? 222 : 70) : hora < 9 ? 54 : 35;
}
export function recorrido(p) {
  const tramos = [];
  let total = 0;
  for (let i = 1; i < p.length; i++) {
    const [x, z] = p[i - 1],
      u = p[i][0] - x,
      v = p[i][1] - z,
      l = Math.hypot(u, v);
    if (l) tramos.push({ x, z, u, v, l, inicio: total, yaw: Math.atan2(u, v) });
    total += l;
  }
  function posicion(m) {
    const r = m % (2 * total),
      vuelta = r > total,
      t = vuelta ? 2 * total - r : r;
    const a = tramos.find((e) => e.inicio + e.l >= t) ?? tramos.at(-1);
    const f = (t - a.inicio) / a.l;
    return { x: a.x + a.u * f, z: a.z + a.v * f, yaw: a.yaw + (vuelta ? Math.PI : 0) };
  }
  posicion.largo = total;
  return posicion;
}

export const concierto = (dia, hora, anunciado) => anunciado && dia === 6 && hora >= 19 && hora < 22;
// Reservar primero puestos y familias. Cada visitante prueba un carril libre a ambos lados.
export function reparto(a) {
  const rutas = a.d.senda.filter((e) => e[1].length > 20 && e[6] !== 'service').map((e) => recorrido(e[1]));
  const paseo = recorrido(a.d.senda.find((e) => e[0] === 61758927)[1]);
  const [X, Z] = a.d.origen;
  return (dia, hora, t, centro) => {
    const n = afluencia(dia, hora),
      lista = [];
    if (!n) return lista;
    const cerca = (x, z) => !centro || (x - centro.x) ** 2 + (z - centro.z) ** 2 < 185 ** 2;
    function ubicar(id, tipo, x, z, yaw, velocidad, radio) {
      if (!cerca(x, z)) return;
      const u = Math.cos(yaw),
        v = -Math.sin(yaw);
      for (const lateral of [0, 0.48, -0.48, 0.96, -0.96, 1.44, -1.44, 1.92, -1.92, 2.4, -2.4, 2.88, -2.88]) {
        const px = x + lateral * u,
          pz = z + lateral * v;
        if (lista.some((q) => (q.x - px) ** 2 + (q.z - pz) ** 2 < (q.radio + radio + 0.08) ** 2)) continue;
        if (a.contacto(px + X, pz + Z, radio)) continue;
        const p = { id, tipo, x: px, z: pz, yaw, velocidad, radio };
        lista.push(p);
        return p;
      }
    }
    const domingo = dia === 0 && hora >= 8;
    for (const [x, z] of domingo ? [...a.ventas, [428, -171], [455, -148]] : a.ventas) {
      if (!cerca(x, z)) continue;
      lista.push({ x, z, tipo: 'carro', radio: 1.19 });
      ubicar(800 + lista.length, 'vendedor', x, z + 1.72, Math.PI, 0, 0.35);
    }
    if (domingo)
      for (let i = 0; i < 42; i++) {
        const juego = i < 12,
          ang = i * 2.4 + t * (juego ? 0.085 : 0.18),
          patina = !juego && i % 4 === 0;
        const x = juego ? -288 + 10 * Math.cos(ang) : 442 + 12 * Math.cos(ang),
          z = juego ? 279 + 9 * Math.sin(ang) : -174 + Math.floor((i - 12) / 6) * 8 + 3 * Math.sin(ang);
        ubicar(
          900 + i,
          patina ? 'patinador' : i % 2 ? 'niño' : 'peatón',
          x,
          z,
          Math.atan2(-Math.sin(ang), Math.cos(ang) * (juego ? 0.9 : 0.25)),
          patina ? 2.6 : 1.1,
          patina ? 0.78 : 0.39,
        );
      }
    for (let i = 0; i < n; i++) {
      const ciclista = i % 7 === 2,
        familia = i % 5 === 1,
        ruta = i % 3 === 0 ? paseo : rutas[i % rutas.length];
      const velocidad = ciclista ? 4.7 : familia || i % 4 === 1 ? 1.25 : 2.85;
      const { x, z, yaw } = ruta(((i * 0.61803399) % 1) * ruta.largo + t * velocidad);
      const paso = ciclista ? 0.61 : -0.52;
      const p = ubicar(
        i,
        ciclista ? 'ciclista' : 'peatón',
        x + paso * Math.cos(yaw),
        z - paso * Math.sin(yaw),
        yaw,
        velocidad,
        ciclista ? 1.01 : 0.39,
      );
      if (p && !ciclista && (familia || i % 9 === 0))
        ubicar(
          500 + i,
          familia ? 'niño' : 'perro',
          p.x + 0.94 * Math.cos(yaw),
          p.z - 0.94 * Math.sin(yaw),
          yaw,
          velocidad,
          0.39,
        );
    }
    return lista;
  };
}

export function vida(a, grupo, ctx) {
  const escena = new T.Group(),
    player = {},
    camera = { position: {} };
  grupo.add(escena);
  const [X, Z] = a.d.origen,
    y = a.suelo + 0.078;
  let gente,
    retirado = false,
    t = 0;
  function liberar() {
    escena.traverse((m) => {
      m.geometry?.dispose();
      m.material?.dispose();
      m.customDepthMaterial?.dispose();
      if (m.isInstancedMesh) m.dispose();
    });
    escena.removeFromParent();
  }
  if (typeof window !== 'undefined')
    people({ scene: escena, camera, player, quality: ctx.calidad, gfx: ctx.gfx }, 96).then((g) => {
      if (retirado) liberar();
      else gente = g;
    });
  const visita = reparto(a);
  const forma = new T.Object3D(),
    color = new T.Color();
  function lote(g, n) {
    const m = new T.InstancedMesh(g, new T.MeshLambertMaterial(), n);
    m.frustumCulled = false;
    grupo.add(m);
    return m;
  }
  const anunciado =
    typeof location !== 'undefined' && new URLSearchParams(location.search).get('evento') === 'sabana';
  const multitud = lote(new T.IcosahedronGeometry(1, 0), anunciado ? 1800 : 1);
  const pantalla = new T.Mesh(
    new T.PlaneGeometry(17.7, 7.6),
    new T.ShaderMaterial({
      uniforms: { reloj: { value: 0 } },
      vertexShader: `varying vec2 punto;void main(){punto=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 punto;uniform float reloj;void main(){
      vec2 p=(punto-.5)*vec2(2.3,1.);float f=length(p)+.04*sin(9.*p.x+reloj);
      vec3 c=mix(vec3(.06,.016,.26),vec3(.94,.08,.33),.5+.5*cos(18.*f-reloj*1.6));
      gl_FragColor=vec4(c+vec3(.45,.24,.04)*smoothstep(.84,1.,sin(f*27.-reloj)),1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  pantalla.visible = false;
  pantalla.position.set(442, y + 6.74, -227.45);
  grupo.add(pantalla);
  multitud.visible = false;
  multitud.count = 0;
  if (anunciado)
    for (let i = 0; i < 600; i++) {
      const x = 426 + (i % 30) * 1.09 + 0.34 * Math.sin(i * 2.51),
        z = -205 + Math.floor(i / 30) * 1.22 + 0.41 * Math.cos(i * 1.71),
        h = 1.48 + 0.12 * Math.sin(i * 6.1);
      pieza(
        multitud,
        x,
        y + h * 0.73,
        z,
        0.32,
        h * 0.29,
        0.21,
        [0x333b47, 0x782f40, 0xddbb39, 0x226b89, 0xede3ca][Math.floor(999 * Math.abs(Math.sin(i * 97))) % 5],
        0,
      );
      pieza(multitud, x, y + h * 0.27, z, 0.22, h * 0.37, 0.17, 0x202333, 0);
      pieza(multitud, x, y + h, z, 0.16, 0.21, 0.18, 0x694638, 0);
    }
  const piezas = lote(new T.BoxGeometry(), 960),
    ruedas = lote(new T.TorusGeometry(0.335, 0.026, 5, 18).rotateY(Math.PI / 2), 96);
  function pieza(m, x, h, z, ancho, alto, largo, c, yaw = 0, angulo = 0) {
    forma.position.set(x, h, z);
    forma.rotation.set(angulo, yaw, 0, 'YXZ');
    forma.scale.set(ancho, alto, largo);
    forma.updateMatrix();
    m.setMatrixAt(m.count, forma.matrix);
    m.setColorAt(m.count++, color.setHex(c));
  }
  function bici(x, z, yaw) {
    const u = Math.sin(yaw),
      v = Math.cos(yaw);
    for (const f of [-0.55, 0.55]) {
      pieza(ruedas, x + u * f, y + 0.34, z + v * f, 1, 1, 1, 0x282729, yaw);
      pieza(
        piezas,
        x + u * f * 0.77,
        y + 0.55,
        z + v * f * 0.77,
        0.045,
        0.63,
        0.055,
        0xcc422a,
        yaw,
        -Math.sign(f) * 0.49,
      );
    }
    pieza(piezas, x, y + 0.62, z, 0.06, 0.07, 0.82, 0xcf4631, yaw);
    pieza(piezas, x + 0.34 * u, y + 0.91, z + 0.34 * v, 0.52, 0.05, 0.05, 0x262527, yaw);
  }
  const cascos = lote(new T.SphereGeometry(1, 12, 7), 200);
  function bote(x, h, z, yaw, plazas, tono, id, fase) {
    const u = Math.sin(yaw),
      v = Math.cos(yaw),
      l = plazas === 2 ? 2.62 : 3.56;
    function parte(dx, dz, dy, w, alto, fondo, c, m = piezas) {
      pieza(m, x + dx * v + dz * u, h + dy, z - dx * u + dz * v, w, alto, fondo, c, yaw);
    }
    for (const lado of [-1, 1]) {
      parte(0.66 * lado, 0, 0.075, 0.28, 0.255, l * 0.54, tono, cascos);
      parte(0.66 * lado, 0, 0.254, 0.27, 0.094, l * 0.49, 0xf8e9cd, cascos);
      parte(0.66 * lado, 0, 0.33, 0.18, 0.047, l * 0.44, tono, cascos);
    }
    parte(0, 0, 0.2, 0.94, 0.135, l * 0.51, 0xffedc7, cascos);
    for (let i = 0; i < plazas / 2; i++) {
      const f = plazas === 2 ? -0.21 : 0.34 - i * 1.12;
      for (const lado of [-1, 1]) {
        parte(lado * 0.285, f, 0.412, 0.29, 0.118, 0.314, tono, cascos);
        parte(lado * 0.285, f - 0.24, 0.654, 0.287, 0.328, 0.103, tono, cascos);
        parte(lado * 0.285, f - 0.168, 0.683, 0.22, 0.215, 0.052, 0xebdbb9, cascos);
      }
      parte(0, f + 0.47, 0.597, 0.045, 0.53, 0.048, 0x354044);
      parte(0, f + 0.47, 0.853, 0.41, 0.054, 0.059, 0x232e33);
      parte(-0.27, f + 0.52, 0.32, 0.36, 0.038, 0.048, 0x424846);
      if (id !== null && (id !== 0 || i === 0)) {
        const x0 = x + f * u - 0.27 * v,
          z0 = z + f * v + 0.27 * u;
        gente.add({
          id: 'bote' + id + ':' + i,
          x: x0,
          z: z0,
          y: h + 0.012,
          yaw,
          look: id === 0 ? 3 : 26 + id + i,
          clip: 'sit',
          pedal: fase,
        });
        for (const lado of [-1, 1])
          parte(
            -0.27 + lado * 0.13,
            f + 0.52 + lado * 0.09 * Math.sin(fase),
            0.31 + lado * 0.095 * Math.cos(fase),
            0.14,
            0.034,
            0.09,
            0x22252a,
          );
      }
    }
    if (id !== null) parte(0, l * 0.34, 0.392, 0.045, 0.3, 0.04, 0x52575c);
  }
  function perro(x, z, yaw) {
    const u = Math.sin(yaw),
      v = Math.cos(yaw);
    pieza(piezas, x, y + 0.34, z, 0.22, 0.26, 0.56, 0x995c35, yaw);
    pieza(piezas, x + u * 0.32, y + 0.53, z + v * 0.32, 0.21, 0.24, 0.26, 0x5c3924, yaw);
    for (const f of [-0.2, 0.2])
      for (const l of [-0.08, 0.08])
        pieza(piezas, x + u * f + v * l, y + 0.14, z + v * f - u * l, 0.065, 0.27, 0.07, 0x69422a, yaw);
  }
  return {
    actualizar(dt) {
      if (!gente) return;
      t += dt;
      player.x = ctx.player.x - X;
      player.z = ctx.player.z - Z;
      const retroceso = ctx.player.bote ? 5 : 0;
      camera.position.x = player.x + retroceso * Math.sin(ctx.player.yaw);
      camera.position.z = player.z + retroceso * Math.cos(ctx.player.yaw);
      piezas.count = ruedas.count = cascos.count = 0;
      const b = ctx.player.bote;
      if (b)
        bote(
          player.x,
          ctx.player.y,
          player.z,
          ctx.player.yaw + Math.PI,
          b.plazas,
          b.plazas === 4 ? 0x24a8b9 : 0xf6b427,
          0,
          b.fase,
        );
      if (b?.plazas !== 2)
        bote(
          amarres[2][0],
          a.nivel + 0.037 * Math.sin(t * 2),
          amarres[2][1],
          1.4 + Math.PI,
          2,
          0xffb220,
          null,
          0,
        );
      if (b?.plazas !== 4)
        bote(
          amarres[4][0],
          a.nivel + 0.032 * Math.sin(t * 1.7),
          amarres[4][1],
          1.4 + Math.PI,
          4,
          0x24a8b9,
          null,
          0,
        );
      for (const [i, o] of paseos(ctx.clock.day, ctx.clock.hours, t).entries()) {
        if (Math.hypot(o.x - player.x, o.z - player.z) > 450) continue;
        bote(
          o.x,
          a.nivel + 0.038 * Math.sin(t * 2 + i),
          o.z,
          o.yaw,
          o.plazas,
          [0xe76444, 0x37a9b6, 0xffc833][i % 3],
          i + 1,
          t * 3.4,
        );
      }
      const evento = concierto(ctx.clock.day, ctx.clock.hours, anunciado);
      multitud.visible = evento && Math.hypot(player.x - 442, player.z + 165) < 300;
      pantalla.visible = multitud.visible;
      pantalla.material.uniforms.reloj.value = t;
      for (const { id: i, tipo, x, z, yaw, velocidad } of visita(ctx.clock.day, ctx.clock.hours, t, player)) {
        if (tipo === 'perro') {
          perro(x, z, yaw);
          continue;
        }
        if (tipo !== 'carro') {
          const ciclista = tipo === 'ciclista';
          gente.add({
            id: i,
            x,
            z,
            y: y + (ciclista ? 0.32 : tipo === 'patinador' ? 0.12 : 0),
            yaw,
            look: tipo === 'niño' ? 41 + (i % 3) : 30 + i,
            clip: ciclista ? 'ride' : velocidad === 0 ? 'idle' : velocidad > 2.7 ? 'run' : 'walk',
            speed: velocidad,
            pedal: ciclista ? t * 6.4 : undefined,
          });
          if (ciclista) bici(x, z, yaw);
          if (tipo === 'patinador') {
            pieza(piezas, x, y + 0.11, z, 0.24, 0.06, 0.83, 0x33848d, yaw);
            for (const f of [-0.29, 0.29])
              pieza(
                piezas,
                x + f * Math.sin(yaw),
                y + 0.046,
                z + f * Math.cos(yaw),
                0.29,
                0.09,
                0.09,
                0x292528,
                yaw,
              );
          }
          continue;
        }
        pieza(piezas, x, y + 0.53, z, 1.42, 1, 0.72, 0xca5731);
        pieza(piezas, x, y + 1.07, z, 1.56, 0.09, 0.8, 0xe3ded4);
        for (let i = 0; i < 4; i++)
          pieza(piezas, x - 0.54 + 0.18 * i, y + 1.15, z, 0.15, 0.085, 0.19, 0xe4ae51);
        pieza(piezas, x, y + 1.56, z, 0.055, 1.3, 0.055, 0x434444);
        for (let i = -2; i <= 2; i++)
          pieza(piezas, x + i * 0.36, y + 2.2, z, 0.36, 0.12, 1.42, i % 2 ? 0xffcf44 : 0xf0eee1);
      }
      for (let i = 0; i < 16; i++) {
        const x = 66 + Math.sin(t * 0.12 + i * 2.23) * 6,
          z = -35 + Math.cos(t * 0.12 + i * 1.17) * 7,
          h = a.nivel + 0.065;
        pieza(piezas, x, h, z, 0.19, 0.14, 0.34, 0x373d37, i);
        pieza(
          piezas,
          x + 0.12 * Math.sin(i),
          h + 0.13,
          z + 0.12 * Math.cos(i),
          0.11,
          0.13,
          0.13,
          0x282a29,
          i,
        );
      }
      if (ctx.player.bici) bici(player.x, player.z, ctx.player.yaw + Math.PI);
      gente.flush(dt);
      for (const m of [piezas, ruedas, cascos]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      retirado = true;
      liberar();
    },
  };
}
