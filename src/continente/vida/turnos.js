// Una arista de espera siempre apunta a un número estrictamente menor.
// El jugador tiene el cero. La caducidad no sustituye el control físico.
export function turno(c,o,entrada,ahora) {
  // Incluir la aproximación a 3 m/s, sin renovar por el mero paso del tiempo.
  if(o.id<c.id) return {o,entrada,salida:0,revision:o.revision,vence:ahora+Math.min(90,8+Math.max(0,entrada)/3)};
}
export function vigente(t,ahora,vias) {
  const {o}=t;
  return ahora<t.vence && !o.fuera && o.revision===t.revision && o.wait<1 &&
    o.avance<=t.salida && vias.has(t.edge??o.edge);
}