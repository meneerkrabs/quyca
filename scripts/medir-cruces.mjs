// Recibir las mismas filas de tráfico en ambas versiones. Velocidad inicial en m/s.
import { makeContext } from '../src/context.js';
import { traffic } from '../src/life/traffic.js';

function calle(seed,marked,rows) {
  const road={name:'Circunvalar',width:8,kind:'trunk',line:[[-500,0],[-300,0],[300,0],[500,0]]};
  const ctx=makeContext({roads:[road],height:()=>0,crossings:[{x:0,z:0,marked}]});
  Object.assign(ctx.player,{mode:'voet',vehicle:'voet',z:4.4,x:0});
  ctx.net.host=false;
  const f=traffic(ctx,()=>0,()=>true,seed);
  f.apply(rows); ctx.net.host=true;
  return f;
}
const fila=(id,tipo,x,v,dir=1)=>[id,tipo,Math.round(x*100),dir*200,dir*v*100,0,dir*157,0];
for(const seed of [715,136,120]) {
  const paradas={},esperas=[];
  for(const tipo of [0,1,6,7,8,9]) {
    for(const marked of [false,true]) {
      let n=0,kind;
      for(let id=1;id<=100;id++) {
        const f=calle(seed,marked,[fila(id,tipo,-20,8)]),c=f.cars[0]; kind=c.kind;
        for(let i=0;i<180 && c.x<0;i++) {
          f.update(.05,[]);
          if(c.speed<.15 && c.x<0) { n++; break; }
        }
      }
      (paradas[kind]??=[]).push(n);
    }
  }
  // 20 vehículos, en ambos sentidos. Exigir 3,1 s hasta el siguiente frente
  // móvil y al menos un metro libre delante de todo vehículo detenido.
  for(let k=0;k<40;k++) {
    const rows=[];
    for(let j=0;j<10;j++) for(const dir of [-1,1]) {
      const id=1+rows.length+20*k;
      rows.push(fila(id,id%9,-dir*(6+j*(10+(k%5))+((k+dir*3+12)%7)),7,dir));
    }
    const f=calle(seed,k%2===0,rows);
    let i=0;
    while(i<2400) {
      f.update(.05,[]);
      if(f.cars.every(c=>{
        const d=-c.x*c.dx, l=c.end+c.r+1;
        return d< -l || d>l+3.1*Math.max(0,c.speed);
      })) break;
      i++;
    }
    esperas.push(i*.05);
  }
  esperas.sort((a,b)=>a-b);
  console.log(JSON.stringify({seed,paradas,mediana:(esperas[19]+esperas[20])/2,max:esperas.at(-1),esperas}));
}
