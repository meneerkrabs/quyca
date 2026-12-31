import { sharing } from './sharing.js';
import { network, distance } from './map.js';
import { pay, rentals } from './state.js';
import { available, model } from '../life/access.js';

export function mobility(ctx, {show, close, button, text, money, go, shop, state, destinations}) {
  const { player:p, t, drive } = ctx;
  const shared = sharing(ctx,{button,close,show});
  let plan, destination;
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
        const charge = () => ctx.inventory.change(s => pay(s,'taxi:'+s.ledger.length,-fare),'Taxi');
        if (drive.taxi(path,car,charge)) {
          destination = dest;
          return true;
        }
        ctx.bus.emit('notify',{text:t('Betaling mislukt','No se pudo pagar')});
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
  function rental() {
    if (distance(p,shop) > 38) return go(shop);
    show('Taller Brisa · '+t('Verhuur','Alquiler'));
    const current = state().rental;
    if (current) {
      text(t('Gehuurd: ','Alquilado: ')+label(current));
      button(t('Terugbrengen','Devolver'), () => {
        if (distance(p,shop) > 38 || !ctx.inventory.change(s => { s.rental = ''; return true; })) return;
        if (drive.source === 'rental') drive.toggle();
        close();
      }).classList.add('game-return');
    }
    if (p.mode !== 'voet') return text(t('Stap eerst uit','Baja primero'));
    text(t('Spelprijzen. Haal hier na uitstappen je huurauto weer op.',
      'Precios del juego. Al bajar puedes recogerlo aquí de nuevo.'));
    for (const [vehicle,cost] of Object.entries(rentals)) {
      if (current && current !== vehicle) continue;
      const b = button(label(vehicle)+' · '+(current ? t('Ophalen','Recoger') : money(cost)), () => {
        if (p.mode !== 'voet' || p.busy || distance(p,shop)>38 || state().rental !== current) return;
        const pos = drive.space.nearest({...p,vehicle});
        if (!pos || (!current && !ctx.inventory.change(s => {
          s.rental = vehicle;
          return pay(s,'rental:'+s.ledger.length,-cost);
        },t('Huur','Alquiler')))) return;
        close();
        drive.start('rental',{...pos,vehicle});
      });
      b.classList.add('game-rent');
      b.disabled = !current && cost > state().cash;
    }
  }
  function label(vehicle) {
    return vehicle === 'golfkar-lang' ? t('Lange golfkar','Carrito largo') :
      vehicle === 'auto' ? t('Auto','Carro') : vehicle === 'pickup' ? 'Pickup' : 'SUV';
  }
  function menu() {
    shared.menu();
    if (!p.busy && drive.parked && distance(p,drive.parked)>4)
      button(t('Naar eigen voertuig','Ir a mi vehículo'), () => go({...drive.parked,name:t('Eigen voertuig','Mi vehículo')}));
    if (!p.busy) button(t('Verhuur','Alquiler')+' · Taller Brisa', rental);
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
  return { nearby, open, menu, update:shared.update, get destination() { return drive.source === 'taxi' ? destination : null; } };
}