function fechaValida(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha.startsWith('0000')) return false;
  const dia = new Date(`${fecha}T00:00:00Z`);
  return Number.isFinite(dia.getTime()) && dia.toISOString().slice(0, 10) === fecha;
}

function texto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

// El corte es explícito. La fecha de cada parte corresponde a la observación,
// no a la publicación. La revisión de la fuente se hace antes de crear la ficha.
export function fichaVigencia(objeto, corte) {
  if (!fechaValida(corte)) throw new RangeError('Fecha de corte no válida');
  const { tipo, id, mapa, partes } = objeto ?? {};
  const fuente = texto(mapa?.fuente) || 'fuente por confirmar';
  const fecha = fechaValida(mapa?.fecha) && mapa.fecha <= corte ? mapa.fecha : 'fecha por confirmar';
  const historial = new Set();
  const estados = new Set();
  const fuentes = new Set();
  if (['capa', 'lugar'].includes(tipo) && texto(id) && Array.isArray(partes)) {
    for (const parte of partes) {
      if (parte?.tipo !== tipo || parte.id !== id || parte.verificado !== true) continue;
      if (!fechaValida(parte.fecha) || parte.fecha > corte || !texto(parte.fuente)) continue;
      const observado = texto(parte.estado).normalize('NFC');
      if (!['daños', 'reparación'].includes(observado)) continue;
      historial.add(`${parte.fecha} · ${observado} · ${texto(parte.fuente)}`);
      if (parte.fecha === corte) {
        estados.add(observado);
        fuentes.add(texto(parte.fuente));
      }
    }
  }
  const estado = estados.size === 1 ? [...estados][0] : 'por confirmar';
  const citas = fuentes.size ? ` (${[...fuentes].sort().join('; ')})` : '';
  const conflicto = fuentes.size === 1 ? 'información en conflicto' : 'fuentes en conflicto';
  return {
    mapa: `Mapa: ${fuente} · ${fecha}`,
    estado,
    resumen: `Estado al ${corte}: ${estados.size > 1 ? conflicto : estado}${citas}.`,
    historial: [...historial].sort()
  };
}
