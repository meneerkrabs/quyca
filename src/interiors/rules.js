import data from './san-andres/tiendas.json' with { type: 'json' };
import corrections from './san-andres/correcciones-tiendas.json' with { type: 'json' };
import { pay } from '../game/state.js';

export const shops = data.locales.filter(shop => !corrections.cierres.some(c => c.id === shop.id && c.fuente));
// Local ficticio en una fachada sin rótulo de North End.
export const restaurant = corrections.cierres.some(c=>c.id==='olla-azul' && c.fuente) ? null : {
  id:'olla-azul',nombre:'La Olla Azul',tipo:'corrientazo',puerta:[1646.1,-4731.4,-.67052],
  horario:[0,24],festivo:[0,24],ancho:8,fondo:8,color:'#126579',lema:'Sopa · seco · jugo',
  caja:[0,-6.5,4],clientes:[],estantes:[],mostrador:true,dining:true,
};
export const products = data.productos;
export function hours(shop, clock) {
  return data.festivos.includes((clock.day - 1) % 30 + 1) ? shop.festivo : shop.horario;
}
export function openAt(shop, clock) {
  if (shop.lodging) return true;
  const [start,end] = hours(shop,clock);
  return clock.hours >= start && clock.hours < end;
}
export const total = basket => basket.reduce((sum,id) => sum + products[id][1],0);
export function checkout(state, token, basket) {
  const amount = total(basket);
  if (!amount || !pay(state,'tienda:'+token,-amount)) return 0;
  basket.forEach((id,index) => state.found.push({
    id:`mercado:${token}:${index}`, kind:'Mercado:'+id, name:products[id][0],
  }));
  return amount;
}
export function edible(items, id) {
  return items.find(f => (!id || f.id === id) && f.id.startsWith('mercado:') && Object.hasOwn(products,f.kind.split(':')[1]));
}
export function consume(state, id) {
  const item = edible(state.found, id);
  if (!item) return false;
  state.found.splice(state.found.indexOf(item),1);
  state.energy = Math.min(100,state.energy + products[item.kind.split(':')[1]][2]);
  return true;
}
export function clear(shop,x,z) {
  if (shop.lodging) return Math.abs(x)<3.15 && z<=-.32 && z>=-2.84 &&
    !(x< -1.26 && z< -2.7);
  if (Math.abs(x) > shop.ancho/2-.32 || z > -.32 || z < .32-shop.fondo) return false;
  if (shop.locales) return Math.abs(x)<=1.85 && !(x>shop.mesa.x-.71 && Math.abs(z-shop.mesa.z)<.87);
  const blocks = ([a,b,width]) => Math.abs(a-x) < width/2+.29 && Math.abs(b-z) < .71;
  const [a,b] = shop.caja;
  return !blocks(shop.caja) && !shop.estantes.some(blocks) && !blocks([a,b-1,.55]) &&
    !shop.clientes.some(([u,v]) => Math.hypot(u-x,v-z)<.55) &&
    !(shop.carrito && blocks([...shop.carrito,.65]));
}
