// El propio valor leído es la revisión, incluso para partidas sin metadatos.
// Comprobar también justo antes de escribir: storage puede llegar después del checkpoint.
export function partida(clave, t) {
  let base, antigua = false;
  try { base = localStorage.getItem(clave); } catch { /* Sin acceso no se autoriza escribir. */ }
  function caducar() {
    if (antigua) return false;
    antigua = true;
    const aviso = document.createElement('div');
    aviso.dataset.partidaAntigua = '';
    aviso.role = 'alert';
    aviso.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9999;padding:10px;border-radius:12px;color:white;background:#14384a;pointer-events:auto';
    aviso.textContent = t('Je spel is elders verdergegaan. ', 'La partida continuó en otra pestaña. ');
    const boton = document.createElement('button');
    boton.textContent = t('Herladen', 'Volver a cargar');
    boton.onclick = () => location.reload();
    aviso.append(boton);
    document.body.append(aviso);
    return false;
  }
  function vigente() {
    if (antigua || base === undefined) return false;
    try { return localStorage.getItem(clave) === base || caducar(); }
    catch { return false; }
  }
  function guardar(valor) {
    if (!vigente()) return false;
    localStorage.setItem(clave, valor);
    const escrito = localStorage.getItem(clave);
    if (escrito !== valor) {
      if (escrito !== base) caducar();
      throw Error('No se pudo guardar la partida');
    }
    base = valor;
    return true;
  }
  addEventListener('storage', e => {
    if (e.key === clave || e.key === null) vigente();
  });
  addEventListener('pageshow', vigente);
  return { inicial: base, vigente, guardar };
}
