import { night } from './night.js';

export function rest(ctx) {
  const {bus,hud,t} = ctx;
  const vote = night(ctx);
  bus.on('net:msg',vote.receive);
  const bar = document.createElement('div');
  bar.className = 'interiors-night';
  bar.hidden = true;
  const text = document.createElement('span');
  bar.append(text);
  hud.append(bar);
  const buttons = [true,false].map(yes => {
    const b = document.createElement('button');
    b.onclick = () => vote.vote(yes);
    bar.append(b);
    return b;
  });
  addEventListener('keydown',e => {
    if (vote.pending && !e.repeat && !ctx.netOpen && !ctx.paused && ['KeyJ','KeyN'].includes(e.code))
      vote.vote(e.code === 'KeyJ');
  });
  let held = [];
  function update() {
    vote.update();
    bar.hidden = !vote.seconds || ctx.netOpen || ctx.paused;
    const pad = navigator.getGamepads?.()[0]?.buttons ?? [];
    const previous = held;
    held = [pad[0]?.pressed,pad[1]?.pressed];
    if (bar.hidden) return;
    const pending = vote.pending;
    text.textContent = (pending ? t('Naar 07:00?', '¿Pasar a las 07:00?') : t('Wachten op de groep','Esperando al grupo'))+' '+vote.seconds+' s';
    buttons.forEach((b,i) => {
      b.hidden = !pending;
      b.textContent = i ? t('Nee','No')+' · N/B' : t('Ja','Sí')+' · J/A';
      if (pending && pad[i]?.pressed && !previous[i]) vote.vote(!i);
    });
  }
  function sleep(hotel) {
    if (!ctx.inventory.change(s => {
      s.energy = 100;
      if (hotel) s.returnTo = hotel.id;
      return true;
    },'Descanso')) return;
    if(!ctx.net.publico) vote.request();
    bus.emit('notify',{text:t('Uitgerust · opgeslagen','Descanso guardado')});
    return true;
  }
  return {update,sleep,propose:()=>!ctx.net.publico && vote.request()};
}
