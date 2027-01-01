export const duracion = { abordaje:2, despegue:6, nubes:4, espera:6, aterrizaje:6 };

export function avance(fase, segundos, listo) {
  if (segundos < duracion[fase]) return fase;
  if (fase === 'abordaje') return 'despegue';
  if (fase === 'despegue') return 'nubes';
  if (fase === 'aterrizaje') return 'llegada';
  return listo ? 'aterrizaje' : 'espera';
}