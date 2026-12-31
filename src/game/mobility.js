import { network, distance } from './map.js';
import { pay } from './state.js';
import { available, model } from '../life/access.js';

export function mobility(ctx, {show, close, button, text, money, destinations}) {
  const { player:p, t, drive } = ctx;
  let plan;
  function taxi(car) {
    show('Taxi');
    text(t('Speltarief per rit. E om eerder uit te stappen.', 'Tarifa del juego por viaje. E para bajar antes.'));
    plan ??= network(ctx.world.roads);
    let count = 0, used = false;
    for (const dest of destinations) {
      const path = plan(car ?? p,dest);
      if (path.length < 2 || distance(path[0],p) > 30) continue;
      const meters = path.slice(1).reduce((sum,point,i) => sum+distance(path[i],point),0);
      const fare = 3000+500*Math.ceil(meters/500);
      const board = () => {
        if (p.busy || p.mode !== 'voet' || distance(path[0],p) > 30) return;
        const ok = ctx.inventory.change(s => pay(s,'taxi:'+s.ledger.length,-fare),'Taxi');
        if (ok) drive.taxi(path);
        else ctx.bus.emit('notify',{text:t('Betaling mislukt','No se pudo pagar')});
      };
      const b = button(dest.name+' · '+money(fare), () => {
        if (used) return;
        used = true;
        close();
        if (car) ctx.life.take(car,board);
        else board();
      });
      b.classList.add('game-fare');
      b.dataset.cost = fare;
      b.disabled = fare > ctx.inventory.cash;
      if (++count === 5) break;
    }
    if (!count) text(t('Loop naar een doorgaande weg','Acércate a una vía principal'));
  }
  function menu() {
    if (!p.busy && p.mode === 'voet') button('Taxi · '+t('Aanhouden','Pedir'), () => taxi());
  }
  function nearby() {
    if (p.busy || p.mode !== 'voet' || ctx.report) return;
    return ctx.life?.near(p.x,p.z,4.5).find(c => available(c,p));
  }
  function open() {
    const car = nearby();
    if (!car) return false;
    show(t('Voertuig','Vehículo'));
    const names = { auto:'Carro', motor:'Moto', scooter:'Escúter', golfkar:'Carrito', 'golfkar-lang':'Carrito largo' };
    text(names[model(car)] ?? model(car).toUpperCase());
    if (car.kind === 'taxi') button(t('Meerijden','Viajar'), () => taxi(car));
    button(t('Stelen','Robar'), () => { close(); ctx.life.take(car); });
    return true;
  }
  return { nearby, open, menu };
}
