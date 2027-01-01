// La identidad llega después de abrir la sala. Tampoco se visita mientras se negocia.
export function enRed(ctx) {
  return ctx.netOpen || ctx.net.enSala?.() || ctx.net.id !== 'ik' || ctx.peers.size > 0;
}

// La ruta y la velocidad de la isla no se reanudan al salir de otra escena.
export function aparcar({drive,player}) {
  if (player.mode!=='voertuig') return;
  drive.auto.park();
  player.speed=player.steer=0;
}

export function acceso(ctx, cargar = () => import('./visita.js').then(m => m.preparar(ctx))) {
  let carga, turno = 0;
  function disponible(vuelo = null, parque = null) {
    const p = ctx.player, origen = ctx.drive.source;
    const local = parque ? ctx.plaza === parque && p.busy === 'parque' : !ctx.plaza;
    return local && !ctx.cable && !enRed(ctx) && !ctx.driver && !ctx.lent && !ctx.report &&
      (vuelo ? ctx.vuelo === vuelo && p.busy === 'vuelo' : (parque || !p.busy) && !ctx.vuelo) &&
      !p.passenger && !(p.fall > 0) && ['voet','voertuig'].includes(p.mode) &&
      (!origen || origen === 'rental');
  }
  function preparar() {
    if (carga) return carga;
    const destino = cargar();
    let alarma;
    const plazo = new Promise((_,rechazar) => {
      alarma = setTimeout(()=>rechazar(Error('Se agotó el plazo para cargar Bogotá')),30000);
    });
    // Un import no se puede abortar. Solo el ganador modifica la caché;
    // un intento vencido no abre la escena ni invalida el siguiente.
    carga = Promise.race([destino,plazo])
      .finally(()=>clearTimeout(alarma))
      .catch(error => { carga = null; throw error; });
    return carga;
  }
  return {
    preparar,
    disponible,
    cancelar() { turno++; },
    async entrar(cerrar, volver) {
      if (!disponible()) return;
      const ticket = ++turno;
      // Al cerrar o cambiar de panel se invalida la solicitud, no la escena reutilizable.
      const abrir = await preparar();
      if (ticket !== turno || !disponible()) return;
      aparcar(ctx);
      cerrar();
      abrir(volver);
    },
  };
}
