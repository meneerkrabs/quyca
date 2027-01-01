import datos from '../../data/bogota/parque.json' with {type:'json'};

// Ejes de la mesa del Gran Mapa, con el lado largo hacia la derecha.
export const formas={}, centros={};
for(const nombre of ['parque','mapa','castillo','taj','lago','riel']) {
  const puntos=formas[nombre]=datos[nombre].puntos.map(([lon,lat])=>{
    const x=(lon+73.96048)*34800, z=(4.944274-lat)*35000;
    return [.944*x-.33*z,.33*x+.944*z];
  });
  centros[nombre]=[0,1].map(i=>puntos.slice(1).reduce((s,p)=>s+p[i],0)/(puntos.length-1));
}
export const postes=formas.riel.slice(0,-1).filter((_,i)=>i%2===0);
export const cipreses=[-1,1].flatMap(s=>Array.from({length:9},(_,i)=>[centros.taj[0]+s*7,centros.taj[1]+15+i*3]));
export function dentro(x,z,poligono) {
  let si=false;
  for(let i=1;i<poligono.length;i++) {
    const [a,b]=poligono[i-1], [c,d]=poligono[i];
    if((b>z)!==(d>z) && x<a+(z-b)*(c-a)/(d-b)) si=!si;
  }
  return si;
}

// Silueta de juego dibujada a mano. El archipiélago está ampliado y desplazado.
const pais=[[-4,-3],[-3,-2.5],[-2.8,-3.7],[-1.6,-4.8],[0,-5],[1.8,-6.2],[2.3,-5.7],
  [1,-4.7],[.7,-3.5],[1.3,-2],[3.6,-1.7],[4.3,-2],[4,.3],[5,1.8],[3.4,1.6],[3,3],
  [1.5,2.9],[1.7,5.9],[.7,5.4],[.9,4.4],[-1,3.8],[-2.8,2.7],[-4.8,1.8],[-3.8,.4],[-3.6,-1],[-4,-3]];
export const tierra=(x,z)=>dentro(x,z,pais) || Math.hypot(x+6,z+4)<.62;
function cota(x,z) {
  if(!tierra(x,z)) return 0;
  const loma=x+1.6+.48*z;
  return .16+.72*Math.exp(-3*loma*loma)+.48*Math.exp(-6*(x+2.7)**2)+.1*Math.sin(z*4);
}
export const malla=.2;
// Coincide con las dos caras de cada celda, no con una cota suavizada aparte.
export function altura(x,z) {
  const u=x/malla,v=z/malla,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const h=(dx,dz)=>cota((i+dx)*malla,(j+dz)*malla);
  return a+b<=1 ? h(0,0)*(1-a-b)+h(1,0)*a+h(0,1)*b : h(1,1)*(a+b-1)+h(0,1)*(1-a)+h(1,0)*(1-b);
}
export const marcadores=[['Bogotá',-1.3,-.6],['San Andrés',-6,-4]];
export const cerca=p=>marcadores.find(([,x,z])=>Math.hypot(p.x-x,p.z-z)<1.25)?.[0]??null;
export const inicio=()=>({x:-1.3,z:3.4,yaw:0});
export function libre(x,z) {
  if(Math.abs(x-centros.taj[0])<2.25 && Math.abs(z-centros.taj[1]-32)<8.75) return false;
  return dentro(x,z,formas.parque) && !dentro(x,z,formas.lago) &&
    !cipreses.some(([a,b])=>Math.hypot(x-a,z-b)<.65) &&
    !['castillo','taj'].some(k=>dentro(x,z,formas[k])) &&
    !postes.some(([a,b])=>Math.hypot(x-a,z-b)<.55);
}
export function paso(p,input,dt) {
  const dx=input.steer||0, dz=(input.brake||0)-(input.throttle||0);
  if(!dx && !dz) return;
  p.yaw=Math.atan2(dx,dz);
  const d=(input.run?10:4)*dt/Math.max(1,Math.hypot(dx,dz));
  const n=Math.ceil(d/.18);
  for(let i=0;i<n;i++) {
    if(libre(p.x+dx*d/n,p.z)) p.x+=dx*d/n;
    if(libre(p.x,p.z+dz*d/n)) p.z+=dz*d/n;
  }
}
