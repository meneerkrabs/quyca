// Rueda ficticia. Los números de jugador son fichas locales de la partida.
export const vueltaMs = 48000;
const radio = 8;

export function crearRueda() {
  return { fase: 'embarque', fila: [], cabina: [], revisados: [], tiempoMs: 0 };
}

// Una acción no permitida devuelve el mismo estado. La fila sigue abierta en viaje.
export function actuar(r, accion, id) {
  const { fase, fila, cabina, revisados } = r;
  if (accion === 'partir') {
    if (fase !== 'embarque' || !cabina.length || !cabina.every(i => revisados.includes(i))) return r;
    return { ...r, fase: 'viaje' };
  }
  if (!Number.isSafeInteger(id) || id < 1) return r;
  const dentro = cabina.includes(id);
  switch (accion) {
    case 'esperar':
      if (dentro || fila.includes(id)) return r;
      return { ...r, fila: [...fila, id] };
    case 'retirarse':
      if (!fila.includes(id)) return r;
      return { ...r, fila: fila.filter(i => i !== id) };
    case 'subir':
      if (fase !== 'embarque' || fila[0] !== id || cabina.length >= 2) return r;
      return { ...r, fila: fila.slice(1), cabina: [...cabina, id] };
    case 'revisar':
      if (fase !== 'embarque' || !dentro || revisados.includes(id)) return r;
      return { ...r, revisados: [...revisados, id] };
    case 'bajar':
      if (!dentro || fase === 'viaje') return r;
      if (cabina.length === 1) return { ...crearRueda(), fila };
      return { ...r, cabina: cabina.filter(i => i !== id), revisados: revisados.filter(i => i !== id) };
    default:
      return r;
  }
}

// Reloj entero de juego. El tiempo sobrante no inicia otro viaje.
export function avanzar(r, ms) {
  if (r.fase !== 'viaje' || !Number.isSafeInteger(ms) || ms <= 0) return r;
  const tiempoMs = Math.min(vueltaMs, r.tiempoMs + ms);
  return { ...r, tiempoMs, fase: tiempoMs === vueltaMs ? 'desembarque' : 'viaje' };
}

// Coordenadas locales en metros. La cámara mira siempre hacia -z, sin balanceo.
export function vista(r, reducirMovimiento = false) {
  const t = r.tiempoMs / vueltaMs;
  // La pendiente se anula en ambos extremos. No se acumulan ángulos por cuadro.
  const angulo = 2 * Math.PI * (t * t * (3 - 2 * t));
  const x = t === 1 ? 0 : radio * Math.sin(angulo);
  const y = radio * (1 - Math.cos(angulo));
  const camara = reducirMovimiento ? { x: 0, y: radio, z: 24 } : { x, y: y + 1.4, z: 0 };
  return { angulo, x, y, camara };
}
