import { plano } from './plano.js';

// Lo que se dice en la fila es español del mundo; la interfaz lo traduce con pares nl, es.
const PEROS = [
  ['«Mag ik even door?»', '«¿Me da permiso?»'],
  ['«Deze heeft geen prijs»', '«Este no tiene precio»'],
  ['«Elektronische factuur, alstublieft»', '«¿Factura electrónica?»'],
  ['«En mijn punten?»', '«¿Y los puntos?»'],
  ['«Ik haal even iemand met de code»', '«Llamo al que sabe la clave»'],
];
const LLEGA = 6, SIRVE = [4, 9], PARON = [4, 7];

// Fila frente a la única caja abierta. La gente de delante ocupa los puestos desde la
// cabecera; el jugador espera en el primero libre. La caja avanza despacio y a veces
// se detiene (precio, permiso, factura). Al irse el jugador, la fila vuelve a crecer.
export function cola(shop, plan = plano(shop), semilla = 1) {
  if (!plan) return null;
  const [cx, cz] = shop.caja;
  let azar = (Math.imul(semilla | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  const suerte = () => (azar = (Math.imul(azar, 1664525) + 0x3c6ef35f) >>> 0) / 4294967296;
  const entre = ([a, b]) => a + suerte() * (b - a);
  const enFila = (x, z) => Math.abs(x - cx) < .7 && z > cz + .71 && z < cz + 3.4;
  let delante = 1 + Math.floor(suerte() * 3), espera = entre(SIRVE), aviso = '', dentro = false, cerrado = false, parones = 0;
  function actualizar(dt, x, z) {
    if (cerrado) return;
    dentro = enFila(x, z);
    espera -= dt;
    if (espera > 0) return;
    if (delante > 0 && suerte() < .3) {
      aviso = PEROS[Math.floor(suerte() * PEROS.length)];
      parones++;
      espera = entre(PARON);
    } else if (delante > 0) {
      delante--;
      aviso = '';
      // Al vaciarse, la caja queda libre un rato antes de que llegue otra persona.
      espera = delante ? entre(SIRVE) : LLEGA + suerte() * LLEGA;
    } else if (!dentro) {
      delante = Math.min(3, delante + 1);
      espera = LLEGA + suerte() * LLEGA;
    } else espera = LLEGA;   // con el jugador en la cabecera la caja lo espera
  }
  const npcs = () => (cerrado ? [] : plan.puestos.slice(0, delante));
  const mirada = i => 20 + i * 7 + (semilla | 0) % 5;
  const cabeza = (x, z) => !cerrado && delante === 0 && enFila(x, z);
  function linea(t) {
    if (cerrado) return '';
    const n = delante ? t('Rij · ', 'Fila · ') + delante + (dentro ? t(' voor u', ' delante') : t(' aan de kassa', ' en la caja')) :
      t('Kassa vrij', 'Caja libre');
    return aviso ? n + ' · ' + t(...aviso) : n;
  }
  function cerrar() {
    cerrado = true;
    delante = 0;
    aviso = '';
    dentro = false;
  }
  return { actualizar, puestos: plan.puestos, npcs, mirada, cabeza, enFila, linea, cerrar,
    get delante() { return delante; }, get aviso() { return aviso; }, get dentro() { return dentro; },
    get parones() { return parones; }, get cerrado() { return cerrado; } };
}
