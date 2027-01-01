// Una arista de espera siempre apunta a un número estrictamente menor.
// El jugador tiene el cero. La caducidad no sustituye el control físico.
export function turno(c,o,entrada,ahora) {
  if(o.id<c.id) return {o,entrada,salida:0,revision:o.revision,vence:ahora+8};
}
export function vigente(t,ahora,vias) {
  const {o}=t;
  return ahora<t.vence && !o.fuera && o.revision===t.revision && o.wait<1 &&
    o.avance<=t.salida && (o.id===0 || vias.has(o.edge));
}
