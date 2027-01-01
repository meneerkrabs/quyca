// El día 1 del juego ya es domingo. UTC solo representa fechas civiles, sin huso del navegador.
const dia = 86400000;
export const fecha = day => Date.UTC(2027,0,3)+(day-1)*dia;

// Cómputo gregoriano de Pascua (Meeus/Jones/Butcher).
function pascua(y) {
  const f=Math.floor, a=y%19, b=f(y/100), c=y%100;
  const h=(19*a+b-f(b/4)-f((b-f((b+8)/25)+1)/3)+15)%30;
  const l=(32+2*(b%4)+2*f(c/4)-h-c%4)%7;
  const n=h+l-7*f((a+11*h+22*l)/451)+114;
  return Date.UTC(y,f(n/31)-1,n%31+1);
}

export function festivo(ms) {
  const y=new Date(ms).getUTCFullYear(), domingo=pascua(y);
  const fijo=(m,d)=>Date.UTC(y,m-1,d);
  const lunes=d=>d+(8-new Date(d).getUTCDay())%7*dia;
  return [fijo(1,1),fijo(5,1),fijo(7,20),fijo(8,7),fijo(12,8),fijo(12,25),
    ...[fijo(1,6),fijo(3,19),fijo(6,29),fijo(8,15),fijo(10,12),fijo(11,1),fijo(11,11)].map(lunes),
    ...[-3,-2,43,64,71].map(n=>domingo+n*dia)].includes(ms);
}
export function activa({day,hours}) {
  return hours>=7 && hours<14 && (day%7===1 || festivo(fecha(day)));
}
