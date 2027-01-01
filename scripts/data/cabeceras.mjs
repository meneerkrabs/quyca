// DANE, DIVIPOLA (CC BY-SA 4.0). Véase docs/INICIO.md.
import { writeFile } from 'node:fs/promises';
import { MAPA } from '../../src/continente/red.js';
import { leerIndice } from '../../src/teselas.js';
const obtener = async url => (await fetch(url)).json();
const fuente = id => obtener(`https://www.datos.gov.co/resource/${id}.json?$limit=20000`);
const [centros, municipios, mapa] = await Promise.all([fuente('xaxy-8nri'), fuente('gdxc-w37w'), obtener(MAPA+'indice.json')]);
const indice = leerIndice(mapa);
const numero = s => Number(s.replace(',', '.'));
const titulo = s => s.toLowerCase().replace(/(^|[ -])\p{L}/gu, l => l.toUpperCase()).replace('D.c.', 'D.C.')
  .replace(/(?<= )(De|Del)(?= )/g, l => l.toLowerCase()).replace(/(?<= de )(La|Las|Los|El)(?= )/g, l => l.toLowerCase());
const filas = centros.filter(c => c.tipo_centro_poblado === 'CM').map(c => {
  const id = c.codigo_municipio;
  // La cabecera de Medellín tiene dos comas en la latitud. Usar el mismo punto de la tabla municipal.
  const m = municipios.find(d => d.cod_mpio === id);
  const lon = numero(id === '05001' ? m.longitud : c.longitud), lat = numero(id === '05001' ? m.latitud : c.latitud);
  if (!m || !(lon >= -82 && lon < -66 && lat >= -5 && lat < 14)) throw Error(id);
  return [id,titulo(c.nombre_municipio),titulo(c.nombre_departamento),lon,lat];
}).sort(([a],[b]) => a.localeCompare(b));
const codigos = new Set(filas.map(f => f[0]));
if (codigos.size !== filas.length || municipios.some(m => m.tipo_municipio !== 'Área no municipalizada' && !codigos.has(m.cod_mpio))) throw Error('Lista incompleta');
console.log(filas.length, 'Sin cobertura:', filas.filter(([, , ,x,y]) => !indice.teselaEn(x,y)));
await writeFile('data/cabeceras.json',JSON.stringify({
  bron:'DANE, DIVIPOLA. https://www.datos.gov.co/d/xaxy-8nri y https://www.datos.gov.co/d/gdxc-w37w. Selección de cabeceras y normalización.',
  licentie:'CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/', filas,
})+'\n');
const mascara = new Uint8Array(160*190/8);
for (const {ix,iz} of indice.teselas) {
  const n = (139-iz)*160+ix+820;
  mascara[n>>3] |= 1<<(n%8);
}
await writeFile('data/cobertura.bin',mascara);