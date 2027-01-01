import * as T from 'three';

export const rotulo = l => l.nombre || l.red || l.formato.toLocaleUpperCase('es');
const simbolos = { templo:'∩', gasolinera:'⛽︎', estadio:'⚽︎', hospital:'✚', salud:'✚', farmacia:'✚', aeropuerto:'✈︎', terminal:'✈︎', escuela:'ABC', universidad:'U', colegio:'ABC', jardín:'ABC', biblioteca:'LIB', teatro:'◉', cine:'▶', 'centro cultural':'ARTE', museo:'▥', paradero:'BUS', andén:'BUS', 'estación de metro':'M', 'estación de tren':'T', teleférico:'◇', tranvía:'T' };
export function color(l) {
  const costa = l.z < 530000;
  if (['farmacia','salud','hospital'].includes(l.formato)) return '#00665f';
  if (['templo','hotel','museo','hostal'].includes(l.formato)) return costa?'#16476d':'#50395b';
  if (l.tipo?.includes('=')) return '#153248';
  return costa?'#06717e':['#944331','#16575e','#33478a'][Math.floor(l.x)%3];
}
// Un atlas y una sola malla para todas las puertas del barrio.
export function fachadas(ctx, lista) {
  const {world,player:p,origen:o}=ctx;
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=1024;
  const g=canvas.getContext('2d'), puntos=[], uv=[];
  for(const [i,l] of lista.slice(0,32).entries()) {
    const [x,z,yaw]=l.puerta ?? [l.x,l.z,Math.atan2(p.x-l.x,p.z-l.z)];
    const dx=Math.sin(yaw),dz=Math.cos(yaw), h=world.space.ground(x,z);
    if(!Number.isFinite(h)) continue;
    const puerta=!!l.puerta, ancho=puerta?Math.min(4,Math.sqrt(l.area)*.47):2.7;
    const a=i%2*512,b=Math.floor(i/2)*64;
    g.fillStyle=color(l);g.fillRect(a,b,512,64);
    g.fillStyle='#ffe095';g.fillRect(a,b+58,512,6);
    g.textBaseline='middle';g.textAlign='center';g.font='bold 32px system-ui';
    g.fillText(simbolos[l.formato] ?? '◆',a+44,b+29,74);
    g.fillStyle='white';g.font='bold 40px '+(['templo','museo'].includes(l.formato)?'serif':'system-ui');
    g.fillText(rotulo(l),a+292,b+27,402);
    function plano(w,y,alto,distancia,u0,v0,u1,v1) {
      for(const [s,t] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
        const r=(s-.5)*w;
        puntos.push(x-o.x+r*dz+dx*distancia,h+y+alto*t,z-o.z-r*dx+dz*distancia);
        uv.push((a+u0+(u1-u0)*s)/1024,1-(b+v1+(v0-v1)*t)/1024);
      }
    }
    if(puerta) {
      plano(1.44,-.14,2.48,-.99,1,1,4,4);
      for(const lado of [-1,1]) {
        const r=lado*.55;
        for(const [s,t] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
          puntos.push(x-o.x+(r+s*.05)*dz-dx*.97,h+t*2.25,z-o.z-(r+s*.05)*dx-dz*.97);
          uv.push((a+3)/1024,1-(b+60)/1024);
        }
      }
    } else plano(.08,0,2.35,0,1,1,4,4);
    plano(ancho,2.31,.58,puerta?-.92:0,1,1,511,63);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(puntos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  return new T.Mesh(geo,new T.MeshBasicMaterial({map,side:T.DoubleSide}));
}
