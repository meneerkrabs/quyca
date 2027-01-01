import { ciudades } from './ciudades.js';
const clave = texto => texto.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function catalogo(filas) {
  const lista = filas.map(([id,nombre,departamento,lon,lat]) => ({id,nombre,departamento,lon,lat}));
  for (const [id,nombre,lon,lat] of ciudades) {
    const sitio = cercano(lista,{lon,lat});
    if (clave(sitio.nombre) === clave(nombre)) continue;
    lista.push({id,nombre,lon,lat,departamento:sitio.departamento});
  }
  return lista.map(l => ({...l, clave:clave(l.nombre), texto:clave(l.nombre+' '+l.departamento)}));
}
function parecido(a,b) {
  if (a.length < 4 || Math.abs(a.length-b.length)>1) return false;
  if (b.length>a.length) [a,b]=[b,a];
  let i=0;
  while (i<b.length && a[i]===b[i]) i++;
  return a.slice(i+1)===b.slice(a.length===b.length ? i+1 : i) ||
    (a[i]===b[i+1] && b[i]===a[i+1] && a.slice(i+2)===b.slice(i+2));
}
export function punto(valor) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(valor);
  if (!m || Math.abs(+m[1])>90 || Math.abs(+m[2])>180) return null;
  const lat=+m[1], lon=+m[2];
  return {id:`${lat},${lon}`,nombre:`${lat}, ${lon}`,lat,lon};
}
export function buscar(lista, valor) {
  const coord = punto(valor);
  if (coord) return [coord];
  const q=clave(valor);
  if (!q) return [];
  const grupos=[[],[],[],[]];
  for (const l of lista) {
    if (l.clave===q) grupos[0].push(l);
    else if (l.texto.startsWith(q)) grupos[1].push(l);
    else if (l.clave.includes(q)) grupos[2].push(l);
    else if (parecido(q,l.clave)) grupos[3].push(l);
  }
  return grupos.flat();
}
export function cercano(lista,p) {
  const d=l => ((l.lon-p.lon)*Math.cos(p.lat*Math.PI/180))**2+(l.lat-p.lat)**2;
  return lista.reduce((a,b)=>d(a)<d(b)?a:b);
}
export function cubierto(bits,lon,lat) {
  const x=Math.floor(lon*10)+820, y=139-Math.floor(lat*10), n=y*160+x;
  return x>=0 && x<160 && y>=0 && y<190 && !!(bits[n>>3] & (1<<(n%8)));
}
