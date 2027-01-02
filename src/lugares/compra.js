import { pay, restore } from '../game/state.js';
import { checkout, consume, total } from '../interiors/rules.js';
import { night } from '../interiors/night.js';
export const precios = { Tinto:1500, 'Comprar agua': total(['agua']), Comer: total(['pan', 'jugo']), Dormir: 24000 };
// Releer la partida para no pisar cambios de otra pestaña ni perder un inventario anterior.
export function efectuar(estado, reloj, clave, almacenamiento, accion, disco) {
  if (disco && !disco.vigente()) return false;
  if (!Object.hasOwn(precios, accion)) return false;
  try {
    const bruto = almacenamiento.getItem(clave);
    const siguiente = restore(bruto ? JSON.parse(bruto) : structuredClone(estado));
    if (disco) {
      siguiente.tanques = { ...estado.tanques };
      // La exposición entre dos sorteos aún no se ha escrito en disco.
      if (estado.salud) siguiente.salud = { ...estado.salud };
    }
    const token = 'local:' + crypto.randomUUID();
    if (accion === 'Tinto') {
      if (!pay(siguiente, token, -precios.Tinto)) return false;
      siguiente.energy=Math.min(100,siguiente.energy+5);
    } else if (accion === 'Dormir') {
      if (!pay(siguiente, token, -precios.Dormir)) return false;
      siguiente.energy = 100;
      const noche = { hours: reloj.hours, day: reloj.day };
      night({ clock: noche, net: { host: true }, peers: new Map() }).request();
      siguiente.day += noche.day - reloj.day;
      siguiente.hours = noche.hours;
      siguiente.amanecer = { minuto: Math.floor(Date.now() / 60000), dia: noche.day % 7 };
    } else {
      const cesta = accion === 'Comer' ? ['pan', 'jugo'] : ['agua'];
      if (!checkout(siguiente, token, cesta)) return false;
      if (accion === 'Comer') cesta.forEach((_, i) => consume(siguiente, `mercado:${token}:${i}`));
    }
    const valor = JSON.stringify(restore(siguiente));
    if (disco) {
      if (!disco.guardar(valor)) return false;
    } else {
      almacenamiento.setItem(clave, valor);
      if (almacenamiento.getItem(clave) !== valor) return false;
    }
    Object.assign(estado, siguiente);
    if (accion === 'Dormir') Object.assign(reloj, { hours: estado.hours, day: estado.amanecer.dia });
    return true;
  } catch {
    return false;
  }
}