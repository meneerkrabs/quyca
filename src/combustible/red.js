import datos from '../../data/estaciones.json' with { type:'json' };
import { precio } from './precios.js';

export function estacion([id,nombre,municipio,departamento,x,z,dx,dz,grande]) {
  nombre ||= 'Estación de servicio';
  return {id,nombre,name:nombre,municipio,departamento,x,z,dx,dz,grande,tarifa:precio(municipio,x,z)};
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
