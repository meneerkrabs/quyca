// Perfil ilustrado, no geográfico. Cada tramo a pie tiene doce escalones.
const limitar = x => Math.min(1,Math.max(0,x));
export function recorrido(ruta,x) {
  if (ruta==='cable') return x;
  if (ruta==='riel') return x*(.48+.52*x);
  const tramo = Math.min(2,Math.floor(x*3));
  const u = limitar((3*x-tramo-.1)/.8);
  return (tramo+Math.round(12*u)/12)**1.85 / 3**1.85;
}

export function avanzar(viaje,dt,paso) {
  const {ruta,sentido} = viaje;
  const v = ruta==='pie' ? paso/18 : ruta==='riel' ? 1/12 : 1/9;
  viaje.x = limitar(viaje.x + sentido*dt*v);
}

export function guardarPostal(inventario) {
  const id = 'postal:monserrate';
  return inventario.items.some(f=>f.id===id) || inventario.change(({found})=>{
    found.push({id,kind:'Postal',name:'Bogotá desde Monserrate'});
    return true;
  });
}
