// Una partida representa un solo trayecto. Los importes son fichas del juego.
export const tarifa = 40;
const etapas = [
  ['reserva', 'reservar', 'enMano'],
  ['mostrador', 'entregar', 'enMano'],
  ['equipaje', 'irASala', 'entregado'],
  ['sala', 'abordar', 'entregado'],
  ['aBordo', 'despegar', 'entregado'],
  ['vuelo', 'aterrizar', 'entregado'],
  ['enDestino', 'desembarcar', 'entregado'],
  ['banda', 'recoger', 'enBanda'],
  ['salida', 'salir', 'enMano'],
  ['fin', null, 'enMano'],
];

// El saldo se deriva siempre del inicial, nunca se vuelve a restar del saldo guardado.
function estado({ origen, destino, iniciales }, indice) {
  const [fase, accion, equipaje] = etapas[indice];
  const saldos = iniciales.map(saldo => indice === 0 ? saldo : saldo - tarifa);
  return { origen, destino, iniciales: [...iniciales], fase, accion, equipaje, saldos, esperandoA: null, demora: null };
}

export const ciudades = Object.freeze(['Nubelia', 'Soluna', 'Brisamar', 'Luzalta', 'Florazul', 'Rocanube']);

function validar(origen, destino, saldos, sala) {
  if (!ciudades.includes(origen) || !ciudades.includes(destino) || origen === destino) {
    throw new RangeError('Trayecto desconocido');
  }
  if (!Array.isArray(saldos) || saldos.length < 1 || saldos.length > 2 ||
      (saldos.length === 2 && sala !== 'invitacion')) throw new RangeError('Grupo no permitido');
  for (const saldo of saldos) {
    if (!Number.isSafeInteger(saldo) || saldo < tarifa) throw new RangeError('Saldo insuficiente o inválido');
  }
}

export function crearViaje({ origen, destino, saldos }, sala) {
  validar(origen, destino, saldos, sala);
  return estado({ origen, destino, iniciales: saldos }, 0);
}

const demoras = ['niebla', 'tormenta'];

// El clima del juego se recibe al esperar el despegue, sin consultar un reloj.
export function cambiarClima(viaje, clima, sala) {
  if (viaje.fase !== 'aBordo' || (viaje.iniciales.length === 2 && sala !== 'invitacion')) return viaje;
  if (clima !== 'despejado' && !demoras.includes(clima)) return viaje;
  return { ...viaje, demora: clima === 'despejado' ? null : clima };
}

// La sala y el índice del jugador los proporciona la partida local, no el guardado.
export function actuar(viaje, jugador, accion, sala) {
  if (viaje.demora || !accion || accion !== viaje.accion) return viaje;
  if (viaje.iniciales.length === 2) {
    if (sala !== 'invitacion' || ![0, 1].includes(jugador)) return viaje;
    if (viaje.esperandoA === null) return { ...viaje, esperandoA: 1 - jugador };
    if (viaje.esperandoA !== jugador) return viaje;
  } else if (jugador !== 0) return viaje;
  const indice = etapas.findIndex(([fase]) => fase === viaje.fase);
  return estado(viaje, indice + 1);
}

export function reanudar(datos, sala) {
  const { origen, destino, iniciales, esperandoA, saldos } = datos;
  validar(origen, destino, iniciales, sala);
  const indice = etapas.findIndex(([fase]) => fase === datos.fase);
  if (indice < 0) throw new RangeError('Fase desconocida');
  const viaje = estado(datos, indice);
  if (esperandoA !== null && (iniciales.length !== 2 || !viaje.accion || ![0, 1].includes(esperandoA))) {
    throw new RangeError('Confirmación inválida');
  }
  if (datos.accion !== viaje.accion || datos.equipaje !== viaje.equipaje ||
      !Array.isArray(saldos) || saldos.length !== iniciales.length ||
      viaje.saldos.some((saldo, i) => saldo !== saldos[i])) throw new RangeError('Guardado incoherente');
  if (datos.demora !== null && (viaje.fase !== 'aBordo' || !demoras.includes(datos.demora))) {
    throw new RangeError('Demora inválida');
  }
  return { ...viaje, esperandoA, demora: datos.demora };
}
