// Un solo personaje y un barco fijo junto al muelle. Unidades ficticias de juego.
const PASOS = 4;
const MARGEN_EMBARQUE = 1;

function validarNivel(altura, nivel) {
  if (!Number.isSafeInteger(altura) || !Number.isSafeInteger(nivel) || Math.abs(nivel - altura) > PASOS) {
    throw new RangeError('Altura o nivel fuera del tablero');
  }
}

export function crearCruce({ medio, altura, nivel }) {
  if (medio !== 'mar' && medio !== 'río') throw new RangeError('Medio desconocido');
  validarNivel(altura, nivel);
  return { medio, altura, nivel, fase: 'muelle', paso: 0 };
}

export function posicion({ paso, altura, nivel }) {
  return { paso, altura: altura + (nivel - altura) * paso / PASOS };
}

export function actuar(estado, accion) {
  const { fase, paso, nivel, altura } = estado;
  if (accion === 'embarcar' && fase === 'muelle' && Math.abs(nivel - altura) <= MARGEN_EMBARQUE) {
    return { ...estado, fase: 'embarque' };
  }
  if (accion === 'volver' && (fase === 'barco' || fase === 'embarque')) {
    return { ...estado, fase: paso === 0 ? 'muelle' : 'regreso' };
  }
  return estado;
}

// Cada turno mueve el agua una casilla como máximo. La pasarela de regreso
// permanece disponible en todo el tablero, incluso si se cierra el embarque.
export function avanzar(estado, objetivo) {
  validarNivel(estado.altura, objetivo);
  const nivel = estado.nivel + Math.sign(objetivo - estado.nivel);
  let { paso, fase } = estado;
  if (fase === 'embarque' && Math.abs(nivel - estado.altura) > MARGEN_EMBARQUE) {
    fase = paso === 0 ? 'muelle' : 'regreso';
  }
  if (fase === 'embarque') {
    if (++paso === PASOS) fase = 'barco';
  } else if (fase === 'regreso') {
    if (--paso === 0) fase = 'muelle';
  }
  return { ...estado, nivel, paso, fase };
}
