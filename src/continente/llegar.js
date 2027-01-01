import { inside } from '../world.js';

export function posicionSegura(w, vehicle, ajustar) {
  const pos = { ...w.spawn, vehicle };
  const apto = ({x,z}) => w.listo(x,z) && w.onLand(x,z) && Number.isFinite(w.height(x,z)) &&
    !w.areas.some(a => /water|military|private|restricted|prison/.test(a.kind) &&
      inside(x,z,a.ring) && !a.holes?.some(h => inside(x,z,h)));
  if (!ajustar && apto(pos) && w.space.dry(pos)) return pos;
  const via = w.space.nearest(pos, false, (p,r) =>
    !/runway|taxiway|cycleway/.test(r.kind) && r.width >= 2 && apto(p));
  if (via) return via;
  const paso = w.space.nearest({...pos,vehicle:'voet'},false,apto);
  if (paso) return {...paso,vehicle:'voet',mode:'voet'};
  const pie={...pos,vehicle:'voet',mode:'voet'};
  if (apto(pie) && w.space.dry(pie)) return pie;
  return null;
}