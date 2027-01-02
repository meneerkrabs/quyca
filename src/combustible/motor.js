import { consumo, fichas } from './tanque.js';

export function motor(p, estado) {
  const propio = fuente => (!fuente || fuente === 'rental') && !p.busy && p.mode==='voertuig' && !!fichas[p.vehicle];
  const m = {
    apagado:false, propio,
    puedeGuiar:fuente=>!propio(fuente) || (!m.apagado && estado().tanques[p.vehicle]>0),
    mando(fuente, entrada) {
      if (!propio(fuente)) return entrada;
      if (m.apagado) return {handbrake:true};
      const potencia = Math.min(1,estado().tanques[p.vehicle]/.003);
      if (potencia===1) return entrada;
      return {...entrada, throttle:(entrada.throttle || 0)*(p.speed<0 ? 1 : potencia),
        brake:(entrada.brake || 0)*(p.speed>0 ? 1 : potencia)};
    },
    avanzar(fuente,x,z,pendiente,suelo,dt) {
      if (!propio(fuente) || m.apagado) return;
      const v=p.vehicle, tanques=estado().tanques;
      if (!tanques[v]) {
        p.speed=Math.sign(p.speed)*Math.max(0,Math.abs(p.speed)-3.2*dt);
        return;
      }
      const metros=Math.hypot(p.x-x,p.z-z);
      if (metros>0 && Number.isFinite(metros)) m.recorrido=(m.recorrido||0)+metros;
      const gasto=consumo(v,metros,p.speed,p.speed<0 ? -pendiente : pendiente,suelo,dt);
      if (Number.isFinite(gasto)) tanques[v]=Math.max(0,tanques[v]-gasto);
    },
  };
  return m;
}
