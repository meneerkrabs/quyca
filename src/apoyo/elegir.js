function validarCodigo(codigo) {
  if (typeof codigo !== 'string' || !codigo.trim()) {
    throw new TypeError('El código debe ser una cadena no vacía');
  }
}

// Bomberos ficticios: disponibles indica qué municipios pueden enviar una unidad.
// Dijkstra inverso desde el destino para comparar todos los orígenes en una sola búsqueda.
export function elegirApoyo({ municipio, vecinos, disponibles, destino, tramos }) {
  validarCodigo(municipio);
  validarCodigo(destino);
  if (!Array.isArray(vecinos) || !Array.isArray(disponibles)) {
    throw new TypeError('Se requieren listas de vecinos y municipios disponibles');
  }
  for (const codigo of vecinos) validarCodigo(codigo);
  for (const codigo of disponibles) validarCodigo(codigo);

  const entradas = new Map();
  // Tramos dirigidos; el tráfico añade unidades enteras de tiempo de juego.
  for (const { desde, hasta, tiempo, trafico = 0, cerrado } of tramos) {
    validarCodigo(desde);
    validarCodigo(hasta);
    if (cerrado) continue;
    if (!Number.isSafeInteger(tiempo) || tiempo <= 0 || !Number.isSafeInteger(trafico) || trafico < 0) {
      throw new RangeError('Tiempo o demora de tráfico no válidos');
    }
    if (!entradas.has(hasta)) entradas.set(hasta, []);
    entradas.get(hasta).push({ desde, tiempo: tiempo + trafico });
  }

  const pendientes = new Map([[destino, 0]]);
  const visitados = new Set();
  // A igual tiempo se prefiere el municipio propio y después el menor código.
  // La disponibilidad limita los orígenes, no los nodos de paso.
  const conBomberos = new Set(disponibles);
  const prioridad = new Map();
  for (const codigo of [municipio, ...vecinos.toSorted()]) {
    if (conBomberos.has(codigo) && !prioridad.has(codigo)) prioridad.set(codigo, prioridad.size);
  }
  if (!prioridad.size) return null;
  const orden = id => prioridad.get(id) ?? Infinity;
  while (pendientes.size) {
    let nodo, tiempo = Infinity;
    for (const [id, total] of pendientes) {
      if (total < tiempo || (total === tiempo && orden(id) < orden(nodo))) {
        nodo = id;
        tiempo = total;
      }
    }
    if (prioridad.has(nodo)) return { municipio: nodo, tiempo };
    pendientes.delete(nodo);
    visitados.add(nodo);
    for (const tramo of entradas.get(nodo) ?? []) {
      const total = tiempo + tramo.tiempo;
      if (!Number.isSafeInteger(total)) throw new RangeError('Tiempo acumulado fuera de rango');
      if (!visitados.has(tramo.desde) && total < (pendientes.get(tramo.desde) ?? Infinity)) {
        pendientes.set(tramo.desde, total);
      }
    }
  }
  return null;

}
