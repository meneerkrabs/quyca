import datos from '../../data/bogota/plaza.json' with { type: 'json' };

export const inicio = () => ({ x:-16, z:-4, yaw:-Math.PI/2, pitch:.085 });
export const suelo = (x,z) => altura(x,z)-2624;
export const venta = [-9,-7], vecinos = [12,-14];
export function saludo({x,z}) {
  if (Math.hypot(x-venta[0],z-venta[1]) < 5) return 'venta';
  if (Math.hypot(x-vecinos[0],z-vecinos[1]) < 5) return 'vecinos';
  return '';
}

const limite = v => Math.max(-24, Math.min(24,v));
function libre(x,z) {
  return (Math.abs(x)>2 || Math.abs(z)>2) &&
    (Math.abs(x-venta[0])>1.45 || Math.abs(z-venta[1]+.25)>1.65) &&
    Math.hypot(x-vecinos[0],z-vecinos[1])>1.3;
}
export function paso(p, input, dt) {
  p.yaw -= (input.steer || 0)*dt*2 + (input.lookX || 0);
  p.pitch = Math.max(-.9, Math.min(1.2,p.pitch-(input.lookY || 0)));
  const d = ((input.throttle || 0)-(input.brake || 0))*(input.run ? 5 : 2.4)*dt;
  const x = limite(p.x-Math.sin(p.yaw)*d), z = limite(p.z-Math.cos(p.yaw)*d);
  if (libre(x,p.z)) p.x = x;
  if (libre(p.x,z)) p.z = z;
}

// La misma diagonal NE-SO que las losas. Coordenadas relativas al centro.
export function altura(x, z) {
  const { cm, paso } = datos;
  const n = cm.length - 1;
  const u = x / paso + n/2, v = z / paso + n/2;
  const i = Math.min(n-1, Math.floor(u)), j = Math.min(n-1, Math.floor(v));
  const a = u-i, b = v-j;
  const norte = cm[j], sur = cm[j+1];
  return (a+b <= 1 ? norte[i]*(1-a-b) + norte[i+1]*a + sur[i]*b :
    sur[i+1]*(a+b-1) + norte[i+1]*(1-b) + sur[i]*(1-a)) / 100;
}
