import { afluencia } from './parque-vida.js';

// El continente mantiene su saldo de sesión separado de la partida de la isla.
export function comprar(estado) {
  if (estado.cash < 3000) return false;
  estado.cash -= 3000;
  return true;
}
export function accion(a, p, dia, hora) {
  if (!a || p.mode !== 'voet' || !a.dentro(p.x, p.z)) return;
  const [X, Z] = a.d.origen;
  const cerca = ([x, z]) => Math.hypot(x + X - p.x, z + Z - p.z) < 4;
  return { banca: a.bancas.find(cerca), venta: afluencia(dia, hora) > 0 && a.ventas.some(cerca) };
}
export function actividades(ctx, estado) {
  const { player: p, t, clock, world } = ctx;
  const barra = document.createElement('div');
  barra.style.cssText =
    'position:absolute;top:126px;left:12px;right:12px;pointer-events:none;display:flex;flex-wrap:wrap;gap:6px';
  ctx.hud.append(barra);
  let lugar,
    hasta = 0,
    texto;
  function boton(fn) {
    const b = document.createElement('button');
    b.style.cssText =
      'pointer-events:auto;border:1px solid #ffffff82;border-radius:12px;padding:10px;color:white;background:#16453eec;font:bold 13px system-ui';
    b.onclick = fn;
    barra.append(b);
    return b;
  }
  const correr = boton(() => {
    p.trote = !p.trote;
    p.bici = false;
  });
  const bici = boton(() => {
    p.bici = !p.bici;
    if (p.bici && !ctx.drive.space.free(p)) p.bici = false;
    p.trote = false;
  });
  const silla = boton(() => {
    if (p.sentado) {
      p.sentado = false;
      return;
    }
    const [X, Z] = world.parque.d.origen;
    const pos = { ...p, x: X + lugar.banca[0], z: Z + lugar.banca[1], yaw: 0 };
    if (ctx.drive.space.free(pos)) Object.assign(p, pos, { sentado: true, trote: false, speed: 0 });
  });
  const comida = boton(() => {
    if (performance.now() < hasta) return;
    texto = comprar(estado)
      ? t('Arepa gegeten', 'Comiste una arepa')
      : t('Te weinig geld', 'Saldo insuficiente');
    hasta = performance.now() + 2600;
  });
  return () => {
    lugar = accion(world.parque, p, clock.day, clock.hours);
    barra.style.display = lugar && !ctx.paused ? 'flex' : 'none';
    if (!lugar) {
      p.sentado = p.trote = p.bici = false;
      return;
    }
    correr.hidden = bici.hidden = !!p.sentado;
    silla.hidden = !lugar.banca || !!p.bici;
    comida.hidden = !lugar.venta || !!p.bici;
    correr.textContent = p.trote ? t('Wandelen', 'Caminar') : t('Joggen', 'Trotar');
    bici.textContent = p.bici ? t('Afstappen', 'Bajar') : t('Fietsen', 'Bicicleta');
    silla.textContent = p.sentado ? t('Opstaan', 'Levantarse') : t('Zitten', 'Sentarse');
    comida.textContent =
      performance.now() < hasta ? texto : t('Arepa kopen · $3000', 'Comprar arepa · $3000');
  };
}
