// Parámetros narrativos, no estimaciones clínicas. Se guarda el estado del generador.
export function inicio(semilla) {
  return { activo:true, volumen:25, semilla:semilla||1, dia:0, fecha:0,
    ropa:false, repelente:false, toldillo:false, segundos:0 };
}
export function valida(a) {
  const modelo=inicio(1);
  return a && Object.keys(a).length===Object.keys(modelo).length &&
    Object.entries(modelo).every(([k,v])=>Object.hasOwn(a,k) && typeof a[k]===typeof v &&
      (typeof v==='boolean' || (Number.isSafeInteger(a[k]) && a[k]>=0))) &&
    a.volumen<=100 && a.semilla>0 && a.semilla<=0xffffffff && a.segundos<30 &&
    (!!a.dia===!!a.fecha) && (a.activo || !a.dia);
}
function azar(a) {
  let x=a.semilla;
  x^=x<<13; x^=x>>>17; x^=x<<5;
  a.semilla=x>>>0;
  return a.semilla/4294967296;
}
export function probabilidad(a,hora,humedal) {
  if(!a.activo || (hora>=5 && hora<18)) return 0;
  return (hora>=18 && hora<22 ? .24 : .08)*(humedal?1:.25)*
    (a.ropa?.6:1)*(a.repelente?.35:1)*(a.toldillo?.1:1);
}
export function intento(a,p,riesgo,dia,fecha) {
  if (!a.activo) return false;
  const pica=azar(a)<p, contagio=azar(a)<.02;
  if (pica && riesgo && contagio && !a.dia) {
    a.dia=dia;
    a.fecha=fecha;
  }
  return pica;
}
// El continente usa hora colombiana; dormir también adelanta el contador de la partida.
export const fiebre=(a,dia,fecha)=>!!a?.activo && !!a.dia && Math.max(dia-a.dia,fecha-a.fecha)>=2;
export function tratar(a) { a.dia=a.fecha=0; }
export function activar(a,activo) {
  a.activo=activo;
  if (!activo) tratar(a);
}
