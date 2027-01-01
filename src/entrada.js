import { elegir, protegerTeclas } from './inicio/panel.js';

const q = new URLSearchParams(location.search);
const directo = location.hash || ['lugar','regreso','plek','plaza','grupo','visita','wereld'].some(k => q.has(k));
protegerTeclas();
if (!directo && (!q.has('test') || q.get('inicio') === '1')) {
  const ctx = { t:(nl,es) => document.documentElement.lang === 'nl' ? nl : es, test:q.has('test') };
  elegir(ctx, {inicio:true});
} else {
  document.querySelector('#laden').hidden = false;
  if (!q.has('lugar')) {
    document.head.append(document.querySelector('#isla').content);
    const img = document.querySelector('#laden img');
    img.src = img.dataset.src;
  }
  try { await import('./main.js'); }
  catch (e) {
    // main.js no llegó a ejecutarse: su recuperación todavía no existe.
    console.error(e);
    const estado = document.querySelector('#laden'), nl = document.documentElement.lang === 'nl';
    estado.textContent = nl ? 'Laden mislukt' : 'Error al cargar';
    const boton = (texto, alPulsar) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = texto; b.style.minHeight = '48px'; b.onclick = alPulsar;
      estado.append(b);
    };
    boton(nl ? 'Opnieuw proberen' : 'Reintentar', () => location.reload());
    boton(nl ? 'Naar het startscherm' : 'Ir al inicio', () => location.assign(location.pathname + (q.has('test') ? '?test&inicio=1' : '')));
  }
}
