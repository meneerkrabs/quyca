// Simulación aislada sobre una red dirigida de prueba, sin coordenadas ni reloj externo.
function entero(n, minimo = 0) {
  if (!Number.isSafeInteger(n) || n < minimo) throw new RangeError('Cantidad o tiempo no válido');
  return n;
}

export function despachar(pedido) {
  entero(pedido.cantidad, 1);
  for (const campo of ['id', 'producto', 'origen', 'destino']) {
    if (typeof pedido[campo] !== 'string' || !pedido[campo].trim()) throw new TypeError(campo);
  }
  if (pedido.origen === pedido.destino) throw new RangeError('El destino coincide con el origen');
  return { pedido: { ...pedido }, recorrido: [pedido.origen], tramo: null, avance: 0, turno: 0, llegada: null };
}

// Dijkstra para redes pequeñas. En caso de empate prevalece el orden de la red.
function ruta(red, origen, destino, cierres) {
  const pendientes = new Map([[origen, { tiempo: 0, primero: null }]]);
  const vistos = new Set();
  while (pendientes.size) {
    let nodo, mejor;
    for (const [id, opcion] of pendientes) {
      if (!mejor || opcion.tiempo < mejor.tiempo) {
        nodo = id;
        mejor = opcion;
      }
    }
    if (nodo === destino) return mejor;
    pendientes.delete(nodo);
    vistos.add(nodo);
    for (const tramo of red) {
      if (tramo.de !== nodo || vistos.has(tramo.a) || cierres.includes(tramo.id)) continue;
      const tiempo = entero(mejor.tiempo + entero(tramo.turnos, 1));
      if (tiempo < (pendientes.get(tramo.a)?.tiempo ?? Infinity)) {
        pendientes.set(tramo.a, { tiempo, primero: mejor.primero ?? tramo });
      }
    }
  }
  return null;
}

// Reposición desde el origen: recargo ficticio del 5 % por turno adicional.
export function cotizar({ origen, destino }, red, base, cierres = []) {
  entero(base, 1);
  const plan = ruta(red, origen, destino, cierres);
  if (!plan) return null;
  const normal = ruta(red, origen, destino, []);
  const recargo = Math.ceil(base * (plan.tiempo - normal.tiempo) / 20);
  return { turnos: plan.tiempo, precio: entero(base + recargo) };
}

// Un cierre impide entrar. Quien ya circula termina el tramo antes de elegir otro.
export function avanzar(lote, red, turnos, cierres = []) {
  entero(turnos);
  const siguiente = { ...lote, recorrido: [...lote.recorrido] };
  while (turnos && siguiente.llegada === null) {
    const origen = siguiente.recorrido.at(-1);
    const destino = lote.pedido.destino;
    if (!siguiente.tramo) {
      const plan = ruta(red, origen, destino, cierres);
      if (!plan) {
        siguiente.turno = entero(siguiente.turno + turnos);
        break;
      }
      siguiente.tramo = { ...plan.primero };
    }
    const tramo = siguiente.tramo;
    const paso = Math.min(turnos, tramo.turnos - siguiente.avance);
    siguiente.avance += paso;
    siguiente.turno = entero(siguiente.turno + paso);
    turnos -= paso;
    if (siguiente.avance === tramo.turnos) {
      siguiente.recorrido.push(tramo.a);
      siguiente.tramo = null;
      siguiente.avance = 0;
      if (tramo.a === destino) siguiente.llegada = siguiente.turno;
    }
  }
  return siguiente;
}

// Solo los lotes guardan estado. Cambiar de distancia no crea ni consume mercancía.
export function proyectar(lotes, cercanos = []) {
  const vistos = new Set(), grupos = new Map();
  const vista = { lejos: [], camiones: [], enNodo: [], entregas: [] };
  for (const { pedido, tramo, avance, recorrido, llegada } of lotes) {
    const { id, producto, cantidad } = pedido;
    if (vistos.has(id)) throw new Error('Lote duplicado');
    vistos.add(id);
    const fila = { ids: [id], producto, cantidad };
    if (!tramo) {
      const lista = llegada === null ? vista.enNodo : vista.entregas;
      lista.push({ ...fila, nodo: recorrido.at(-1) });
    } else if (cercanos.includes(tramo.id)) {
      vista.camiones.push({ ...fila, tramo: tramo.id, fraccion: avance / tramo.turnos });
    } else {
      const clave = JSON.stringify([tramo.id, producto]);
      const grupo = grupos.get(clave);
      if (grupo) {
        grupo.ids.push(id);
        grupo.cantidad = entero(grupo.cantidad + cantidad);
      } else {
        grupos.set(clave, { ...fila, tramo: tramo.id });
      }
    }
  }
  vista.lejos = [...grupos.values()];
  return vista;
}

// Existencias iniciales apartadas para las misiones previstas, no para la venta.
export function abrirTienda(nodo, producto, reserva) {
  return { nodo, producto, reserva: entero(reserva), venta: 0, recibidos: [] };
}

export function recibir(tienda, { pedido, llegada }) {
  if (llegada === null) throw new Error('Entrega pendiente');
  if (pedido.destino !== tienda.nodo || pedido.producto !== tienda.producto) {
    throw new Error('Entrega ajena a este inventario');
  }
  if (tienda.recibidos.includes(pedido.id)) return tienda;
  return {
    ...tienda, venta: entero(tienda.venta + entero(pedido.cantidad, 1)),
    recibidos: [...tienda.recibidos, pedido.id],
  };
}

export function retirar(tienda, cantidad, uso = 'venta') {
  entero(cantidad, 1);
  if (uso !== 'venta' && uso !== 'mision') throw new TypeError('Uso desconocido');
  const fondo = uso === 'mision' ? 'reserva' : 'venta';
  if (tienda[fondo] < cantidad) throw new RangeError('Inventario insuficiente');
  return { ...tienda, [fondo]: tienda[fondo] - cantidad };
}
