import { available, model } from '../life/access.js';

export function mobility(ctx, {show, close, button, text}) {
  const { player:p, t, drive } = ctx;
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
    button(t('Stelen','Robar'), () => { close(); ctx.life.take(car); });
    return true;
  }
  return { nearby, open };
}
