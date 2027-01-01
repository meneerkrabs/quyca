import { pay } from '../game/state.js';

export const GAL = 3.785411784;
// Estimaciones de juego por clase: L, L/100 km a velocidad moderada, L/h al ralentí.
const ficha = (litros, consumo, ralenti, diesel = false) => ({ litros, consumo, ralenti, diesel });
export const fichas = {
  golfkar: ficha(20, 5, .35), scooter: ficha(6, 2.5, .17), motor: ficha(12, 3.5, .22),
  auto: ficha(45, 7, .7), taxi: ficha(43, 7.5, .75), suv: ficha(60, 10, .95),
  pickup: ficha(75, 10.5, .9, true), 'golfkar-lang': ficha(24, 6, .4),
};
export const llenos = () => Object.fromEntries(Object.entries(fichas).map(([v,f]) => [v,f.litros]));
export function consumo(v, metros, velocidad, pendiente, suelo, segundos) {
  const f = fichas[v];
  const resistencia = suelo === 'sand' ? 1.65 :
    ['grass','ground','gravel','unpaved','dirt','compacted'].includes(suelo) ? 1.28 : 1;
  const carga = Math.max(.25, 1 + 9 * Math.min(.2, pendiente) + .00065 * velocidad ** 2);
  return metros * f.consumo * resistencia * carga / 100000 + segundos * f.ralenti / 3600;
}
export function cupo(s,v,precio) {
  return Math.min(s.cash, Math.floor((fichas[v].litros - s.tanques[v]) * precio / GAL));
}
// Un solo comprobante por despacho; el contador es una vista previa hasta cortar.
export function venta(s,v,precio,pedido,id,guardar,auxilio = false) {
  if (!Number.isSafeInteger(precio) || precio <= 0 || !Number.isSafeInteger(pedido)) return false;
  const anterior = s.tanques[v], gratis = auxilio && !anterior && !s.cash;
  const pesos = Math.min(cupo(s,v,precio), pedido);
  if ((!gratis && pesos <= 0) || !pay(s,id,-pesos)) return false;
  s.tanques[v] = Math.min(fichas[v].litros, anterior + (gratis ? .25 : pesos / precio * GAL));
  try {
    if (guardar()) return pesos;
  } catch { /* Revertir también si se agotó la cuota. */ }
  s.tanques[v] = anterior;
  s.cash += pesos;
  s.ledger.pop();
  return false;
}
