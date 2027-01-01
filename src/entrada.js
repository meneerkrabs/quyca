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
  await import('./main.js');
}
