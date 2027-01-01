// La identidad llega después de abrir la sala. Tampoco se visita mientras se negocia.
export function enRed(ctx) {
  return ctx.netOpen || ctx.net.enSala?.() || ctx.net.id !== 'ik' || ctx.peers.size > 0;
}

export function acceso(ctx, cargar = () => import('./visita.js').then(m => m.preparar(ctx))) {
  let carga, turno = 0;
  function disponible() {
    const p = ctx.player, origen = ctx.drive.source;
    return !ctx.plaza && !enRed(ctx) && !ctx.driver && !ctx.lent && !ctx.report &&
      !p.busy && !p.passenger && !(p.fall > 0) && ['voet','voertuig'].includes(p.mode) &&
      (!origen || origen === 'rental');
  }
  return {
    disponible,
    cancelar() { turno++; },
    async entrar(cerrar, volver) {
      if (!disponible()) return;
      const ticket = ++turno;
      // Al cerrar o cambiar de panel se invalida la solicitud, no la escena reutilizable.
      carga ??= cargar().catch(error => { carga = null; throw error; });
      const abrir = await carga;
      if (ticket !== turno || !disponible()) return;
      cerrar();
      abrir(volver);
    },
  };
}
