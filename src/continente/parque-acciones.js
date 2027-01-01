import { alquilar, navegar, devolver, cercaMuelle, tarifas, abierto } from './pedales.js';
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
export function llegada(ctx, id) {
  if (id !== 'simon-bolivar' || !ctx.world.parque) return;
  const p = ctx.player,
    [X, Z] = ctx.world.parque.d.origen;
  const destino = { x: p.x, z: p.z, yaw: p.yaw };
  const estacion = { x: X + 101.4, z: Z - 44.2, yaw: 2.54 };
  if (!ctx.drive.space.dry({ ...p, ...estacion })) return;
  ctx.bus.emit('teleport', estacion);
  ctx.drive.toggle();
  if (p.mode === 'voet') ctx.bus.emit('teleport', destino);
}
export function actividades(ctx, estado) {
  const { player: p, t, clock, world } = ctx;
  const barra = document.createElement('div');
  barra.style.cssText =
    'position:absolute;top:var(--acciones,126px);left:12px;right:12px;pointer-events:none;display:flex;flex-wrap:wrap;gap:6px';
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
  const alquileres = [2, 4].map((plazas) => {
    const b = boton(() => {
      if (!ctx.paused && !alquilar(world.parque, p, estado, plazas, clock.hours)) {
        b.textContent = t('Te weinig geld of geen vrije plek', 'Saldo o espacio insuficiente');
      }
    });
    b.textContent = t(
      `Waterfiets · ${plazas} pers. $${tarifas[plazas]}`,
      `Bote de pedal · ${plazas} pers. $${tarifas[plazas]}`,
    );
    return b;
  });
  const volver = boton(() => devolver(p));
  return (dt) => {
    if (p.bote && !ctx.paused) {
      navegar(world.parque, p, ctx.input, dt);
      if (p.bote) {
        const u = Math.sin(p.yaw),
          v = Math.cos(p.yaw);
        ctx.camera.position.set(p.x + u * 5.3, p.y + 3.6, p.z + v * 5.3);
        ctx.camera.lookAt(p.x - u * 0.7, p.y + 0.35, p.z - v * 0.7);
      }
    }
    lugar = accion(world.parque, p, clock.day, clock.hours);
    barra.style.display = lugar && !ctx.paused ? 'flex' : 'none';
    if (!lugar) {
      p.sentado = p.trote = p.bici = false;
      return;
    }
    volver.hidden = !p.bote;
    if (p.bote)
      volver.textContent =
        t('Terug naar steiger', 'Volver al muelle') +
        ' · E · ' +
        Math.ceil((1200 - p.bote.tiempo) / 60) +
        ' min';
    for (const b of alquileres)
      b.hidden = !!(p.bote || p.bici || p.sentado) || !cercaMuelle(world.parque, p) || !abierto(clock.hours);
    correr.hidden = bici.hidden = !!(p.sentado || p.bote);
    silla.hidden = !lugar.banca || !!p.bici || !!p.bote;
    comida.hidden = !lugar.venta || !!p.bici || !!p.bote;
    correr.textContent = p.trote ? t('Wandelen', 'Caminar') : t('Joggen', 'Trotar');
    bici.textContent = p.bici ? t('Afstappen', 'Bajar') : t('Fietsen', 'Bicicleta');
    silla.textContent = p.sentado ? t('Opstaan', 'Levantarse') : t('Zitten', 'Sentarse');
    comida.textContent =
      performance.now() < hasta ? texto : t('Arepa kopen · $3000', 'Comprar arepa · $3000');
  };
}
