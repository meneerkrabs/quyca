// Parámetros de juego, no frecuencias medidas. Las ponderaciones se pueden cambiar por ciudad.
export const isla={afanado:30, tranquilo:22, turista:12, profesional:26, distraido:10};
const rasgos={
  // m/s, seguimiento (s), paciencia, hueco (s), pito, direccional, desviación (m)
  afanado:    [12,.56,.72,.75,.85,.21,.32],
  tranquilo:  [8,1.25,1.12,1.75,.18,.92,-.13],
  turista:    [7,1.42,1.18,2,.24,.7,-.22],
  profesional:[10,.79,.94,1.2,.52,.81,.12],
  distraido:  [9,.94,1,1.4,.38,.32,-.32],
};
export function conductor(id,seed,perfil=isla) {
  let n=Math.imul(id,0x85ebca6b)^seed;
  function azar() {
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  let u=azar()*Object.values(perfil).reduce((a,b)=>a+b,0);
  const name=Object.keys(perfil).find(k=>(u-=perfil[k])<0)??'tranquilo';
  const [v,headway,wait,gap,horn,signal,side]=rasgos[name];
  return {name,v:v+2*azar()-1,headway,wait,gap,horn,signal,side,phase:azar()*6.28};
}
