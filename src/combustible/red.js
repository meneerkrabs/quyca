import datos from '../../data/estaciones.json' with { type:'json' };
import { precio } from './precios.js';

export function estacion([id,nombre,municipio,departamento,x,z,dx,dz,grande]) {
  nombre ||= 'Estación de servicio';
  return {id,nombre,name:nombre,municipio,departamento,x,z,dx,dz,grande,tarifa:precio(municipio,x,z)};
}
// El mobiliario y la vegetación se generan después de elegir las bahías.
export function reservasIsla() {
  return datos.isla.flatMap(([,,,,x,z,,,,a,b])=>[
    {x,z,r:5}, {x:(x+a)/2,z:(z+b)/2,r:Math.hypot(x-a,z-b)/2+2},
  ]);
}
export function cercana(p,isla) {
  let mejor, distancia=Infinity;
  for (const fila of isla ? datos.isla : datos.estaciones) {
    const d=(p.x-fila[4])**2+(p.z-fila[5])**2;
    if (d<distancia) { distancia=d; mejor=fila; }
  }
  return estacion(mejor);
}
export function aviso(id) {
  const fila=datos.estaciones.find(e=>e[0]===id);
  if (!fila) return 'SERVICIO';
  const {corriente,estimado}=estacion(fila).tarifa;
  return `CORRIENTE $${corriente} ${estimado?'EST.':'REF.'}`;
}
export function buscarEstaciones(q,p) {
  if (!/^gasolin(?:a|era)$/i.test(q.trim())) return null;
  const d=e=>(p.x-e[4])**2+(p.z-e[5])**2, lista=[], vistos=new Set();
  for (const e of datos.estaciones.slice().sort((a,b)=>d(a)-d(b))) {
    const l=estacion(e), lat=13.5-l.z/111195.1, lon=l.x/110585.9-81.9;
    const id=`${lat.toFixed(6)},${lon.toFixed(6)}`;
    if (vistos.has(id)) continue;
    vistos.add(id);
    lista.push({...l,id,lat,lon,sitio:l.nombre,formato:'gasolinera'});
    if (lista.length===12) break;
  }
  return lista;
}
