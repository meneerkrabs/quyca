// Perfiles ficticios de prueba. No representan playas ni condiciones reales.
// Metros desde la orilla media, positivos hacia tierra. Horas del juego.
const pendiente = 1 / 16;
const franjaMojada = 2;

function mezcla(valor) {
  const t = Math.max(0, Math.min(1, valor));
  return t * t * (3 - 2 * t);
}

export function marea(costa, horas) {
  const alcance = costa === 'caribe' ? 1 : costa === 'pacifico' ? 16 : 0;
  if (!alcance) throw new RangeError('Costa desconocida');
  if (!Number.isFinite(horas)) throw new TypeError('Hora no finita');
  const fase = ((horas % 12) + 12) % 12;
  const orilla = -alcance * Math.cos(fase * Math.PI / 6);
  // Un metro de arena seca más allá de la franja de pleamar, incluso al saltar de hora.
  return { orilla, nivel: orilla * pendiente, salida: alcance + franjaMojada + 1 };
}

// El mismo plano ascendente sostiene los objetos fijos y continúa bajo el mar.
// Los flotantes descansan sobre él al retirarse el agua. Ambas alturas son de base.
export function muestra(costa, horas, x) {
  if (!Number.isFinite(x)) throw new TypeError('Posición no finita');
  const { orilla, nivel } = marea(costa, horas);
  const suelo = x * pendiente;
  const distancia = x - orilla;
  return {
    suelo,
    flotante: Math.max(suelo, nivel),
    profundidad: Math.max(0, nivel - suelo),
    // Mezclar primero la arena seca con la mojada y luego con el agua en el último metro.
    humedad: 1 - mezcla(distancia / franjaMojada),
    agua: mezcla(-distancia),
  };
}
