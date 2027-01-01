import assert from 'node:assert/strict';
import { fresh, pay } from '../src/game/state.js';
import { fee } from '../src/game/domicilio.js';
import { GAL, consumo, venta } from '../src/combustible/tanque.js';
import { cercana } from '../src/combustible/red.js';

// Kilometraje de diseño, no enrutamiento. Cada tramo reparte subida y bajada.
const ruta=[['Bogotá',0,-74.07,4.61],['Villeta',80,-74.47,5.01],['Honda',67,-74.74,5.2],
  ['La Dorada',36,-74.66,5.45],['Puerto Triunfo',70,-74.64,5.87],
  ['Cocorná',85,-75.18,6.06],['Medellín',80,-75.57,6.24]];
function tramo(v,km,velocidad,espera) {
  const metros=km*1000;
  return consumo(v,metros/2,velocidad,.05,'asphalt',metros/velocidad/2)+
    consumo(v,metros/2,velocidad,-.05,'asphalt',metros/velocidad/2)+
    consumo(v,0,0,0,'asphalt',espera);
}
const s=fresh(), paradas=[];
let km=0, litros=0;
for (const [nombre,d,lon,lat] of ruta) {
  const gasto=tramo('scooter',d,14,180);
  km+=d; litros+=gasto; s.tanques.scooter-=gasto;
  assert.ok(s.tanques.scooter>0,nombre);
  if (s.tanques.scooter<3.6 && nombre!=='Medellín') {
    const l=cercana({x:(lon+81.9)*110585.9,z:(13.5-lat)*111195.1},false);
    const pesos=venta(s,'scooter',l.tarifa.corriente,s.cash,nombre,()=>true);
    assert.ok(pesos>0); paradas.push([nombre,l.id,pesos]);
  }
}
console.log({km,litros,paradas,saldo:s.cash});
for (const [v,ingreso,distancia] of [['taxi',3000000,16],['scooter',fee,8]]) {
  const jugador=fresh(); let minimo=jugador.cash;
  for (let i=0;i<20;i++) {
    // Dos periodos consecutivos sin pedido cada cinco, sin propina ni bonificación.
    const activo=i%5>1;
    const gasto=tramo(v,activo?distancia:2,8,activo?180:300);
    jugador.tanques[v]-=gasto;
    const importe=venta(jugador,v,18201,jugador.cash,'venta'+i,()=>true);
    assert.ok(Math.abs(importe-gasto/GAL*18201)<1);
    minimo=Math.min(minimo,jugador.cash);
    if (activo) assert.ok(pay(jugador,'pago'+i,ingreso));
    assert.equal(jugador.debt,0);
  }
  console.log({v,minimo,saldo:jugador.cash});
  assert.ok(jugador.cash>85000 && minimo>0);
}
