import { shops, products, total, clear } from '../rules.js';

// Formato «descuento». La tienda ya está en tiendas.json: el punto es © OpenStreetMap
// contributors (ODbL 1.0) y nombre, horario, estantes y caja son datos de juego (MIT).
// Este archivo no define otra tienda ni otro flujo de entrada. Parte de ese local y añade
// su reparto (palés con cajas de cartón abiertas, una sola caja funcionando, la fila),
// sus obstáculos y sus interacciones, para que interiors los use con el mismo flujo.
export const local = shops.find(s => s.tipo === 'descuento') ?? null;

export const ALCANCE = 1.8;   // el mismo alcance que los estantes compartidos
const CUERPO = .29;           // medio cuerpo del jugador, como en rules.clear
const money = n => '$' + n.toLocaleString('es-CO');
const CREMA = '#fff2d8', OSCURO = '#193d45', SOL = '#ffca4f';
const bloquea = (b, x, z) => b.radio ? Math.hypot(b.x - x, b.z - z) < b.radio :
  Math.abs(b.x - x) < b.ancho / 2 + CUERPO && Math.abs(b.z - z) < b.fondo / 2 + CUERPO;

// Plano en metros locales: la puerta es (0, 0) y la sala avanza hacia -z, como en rules.clear.
export function plano(shop = local) {
  if (!shop || shop.tipo !== 'descuento') return null;
  const [cx, cz, ancho] = shop.caja;
  const limite = shop.ancho / 2 - .32, fondo = .32 - shop.fondo;
  const trasero = shop.estantes.reduce((a, b) => a[1] < b[1] ? a : b);
  const borde = trasero[0] + trasero[2] / 2 + CUERPO;
  const caja = { ancho: 1.3, fondo: .84 };
  // Palés con cajas abiertas: entrada izquierda, centro y esquina trasera derecha.
  const palé = { ancho: .95, fondo: .95 };
  const palés = [
    { ...palé, id: 'mango', x: -limite + .6, z: -1.5 },
    { ...palé, id: 'agua', x: -1.7, z: cz + 2.3 },
    { ...palé, id: 'arroz', x: borde + palé.ancho / 2 + CUERPO, z: fondo + palé.fondo / 2 + CUERPO },
  ];
  const plan = {
    caja: shop.caja,
    // Caja 2: cerrada con cadena, junto a la pared derecha y a la altura de la caja 1.
    cerrada: { x: shop.ancho / 2 - 1.1, z: cz, ...caja },
    // Cuatro puestos frente a la caja abierta, de la cabecera hacia la puerta.
    puestos: Array.from({ length: 4 }, (_, i) => [cx, cz + .95 + .7 * i]),
    // Rieles a ambos lados de la fila; la entrada queda abierta junto al último puesto.
    rieles: [-1, 1].map(lado => ({ x: cx + lado * .7, z: cz + 1.75, ancho: .05, fondo: 2 })),
    palés,
    // Zona del cajero: nadie se cuela por detrás de la caja hacia la caja cerrada.
    trasCaja: { x: cx + 1.1, z: cz - .9, ancho: .8, fondo: 1.2 },
    // Cartón aplastado: llena la esquina trasera izquierda y el hueco junto a los carritos.
    esquina: {
      x: (-limite - borde) / 2, z: (fondo + trasero[1] + .71) / 2,
      ancho: limite - borde - 2 * CUERPO, fondo: trasero[1] + .71 - fondo - 2 * CUERPO,
    },
    cartón: { x: shop.ancho / 2 - .6, z: shop.carrito ? shop.carrito[1] + .2 : -2.8, ancho: .5, fondo: 1 },
    porSurtir: { id: 'cafe', x: -1.4, z: cz - 1.2, ancho: .6, fondo: .5 },
    surtidor: { x: -2.3, z: cz - 1.15, radio: .55 },
  };
  plan.bloques = [...plan.rieles, plan.cerrada, ...palés, plan.esquina, plan.cartón, plan.trasCaja, plan.porSurtir, plan.surtidor];
  const bandera = p => ({
    texto: products[p.id][0] + ' · ' + money(products[p.id][1]),
    x: p.x + p.ancho / 2 - .08, y: .95, z: p.z + p.fondo / 2 + .36, ancho: 1.05, alto: .24, fondo: SOL, tinta: OSCURO, giro: 0,
  });
  plan.carteles = [
    ...palés.map(bandera),
    { texto: 'CAJA 2 · CERRADA', x: plan.cerrada.x, y: 1.32, z: plan.cerrada.z + .41, ancho: 1.2, alto: .3, fondo: SOL, tinta: OSCURO, giro: 0 },
    { texto: '02   CERRADA', x: plan.cerrada.x, y: 2.46, z: plan.cerrada.z, ancho: 1.67, alto: .44, fondo: SOL, tinta: OSCURO, giro: 0 },
    { texto: 'FILA · PAGUE AQUÍ', x: cx, y: 2.3, z: cz + 2.9, ancho: 1.6, alto: .36, fondo: SOL, tinta: OSCURO, giro: 0 },
    { texto: 'POR SURTIR', x: plan.porSurtir.x + .2, y: .95, z: plan.porSurtir.z + .3, ancho: .8, alto: .18, fondo: CREMA, tinta: OSCURO, giro: 0 },
    { texto: 'CAJAS ABIERTAS · PRECIOS CERRADOS', x: -shop.ancho / 2 + .06, y: .95, z: -2.5, ancho: 1.3, alto: .42,
      fondo: shop.color, tinta: 'white', giro: Math.PI / 2 },
  ];
  return plan;
}

// Fuentes de producto: los estantes compartidos y, además, los palés del piso.
export function fuentes(shop, plan = plano(shop)) {
  if (!plan) return [];
  return [
    ...shop.estantes.map(([x, z, ancho, ...ids]) => ({ x, z, ancho, ids, tipo: 'estante' })),
    ...plan.palés.map(p => ({ x: p.x, z: p.z, ancho: p.ancho, ids: [p.id], tipo: 'palé' })),
  ];
}

// Paso libre: lo de rules.clear más lo que este formato pone en el piso y la gente de la fila.
export function libre(shop, x, z, plan = plano(shop), fila = null) {
  if (!plan || !clear(shop, x, z)) return false;
  if (plan.bloques.some(b => bloquea(b, x, z))) return false;
  return !fila || fila.npcs().every(([u, v]) => Math.hypot(u - x, v - z) >= .55);
}

// Opción de F o X en la posición del jugador, con los mismos rótulos que el interior compartido.
// Solo se paga desde el lado del cliente y con la fila despejada: una sola caja funcionando.
export function objetivo(shop, p, fila = null, t = (_, es) => es, plan = plano(shop)) {
  if (!plan) return null;
  const { x, z, yaw, basket = [] } = p;
  if (Math.abs(x) < 1.15 && z > -1.25 && Math.cos(yaw) < 0) return { exit: true, label: t('Naar buiten', 'Salir') };
  const [u, v, ancho] = shop.caja;
  if (Math.abs(x - u) < ancho / 2 + .16 && Math.abs(z - v) < ALCANCE && z > v + .71 && fila?.cabeza(x, z))
    return { pay: true, label: basket.length ? t('Betalen', 'Pagar') + ' · ' + money(total(basket)) : t('Leeg mandje', 'Canasta vacía') };
  let mejor = null, cerca = Infinity;
  for (const f of fuentes(shop, plan)) {
    if (Math.abs(x - f.x) > f.ancho / 2 + .15 || Math.abs(z - f.z) > ALCANCE) continue;
    const d = Math.hypot(x - f.x, z - f.z);
    if (d >= cerca) continue;
    cerca = d;
    const id = f.ids[Math.min(f.ids.length - 1, Math.max(0, Math.floor(((x - f.x) / f.ancho + .5) * f.ids.length)))];
    mejor = { id, palé: f.tipo === 'palé', label: t('Pakken', 'Tomar') + ' · ' + products[id][0] + ' · ' + money(products[id][1]) };
  }
  return mejor;
}

// Gente del formato para la vista de modelos: el cajero de la única caja abierta,
// quienes esperan delante del jugador y quien surte detrás del estante izquierdo.
// Sustituye a los clientes fijos de tiendas.json, que aquí son la fila.
export function vecinos(shop, plan = plano(shop), fila = null) {
  if (!plan) return [];
  const [cx, cz] = shop.caja;
  const gente = [{ id: 'caja', x: cx, y: 0, z: cz - 1, yaw: 0, look: 4 }];
  for (const [i, p] of (fila?.npcs() ?? []).entries())
    gente.push({ id: 'fila' + i, x: p[0], y: 0, z: p[1], yaw: Math.PI, look: fila.mirada(i) });
  gente.push({ id: 'surtidor', x: plan.surtidor.x, y: 0, z: plan.surtidor.z,
    yaw: Math.atan2(plan.porSurtir.x - plan.surtidor.x, plan.porSurtir.z - plan.surtidor.z), look: 37 });
  return gente;
}
