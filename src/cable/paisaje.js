import datos from '../../data/bogota/cable.json';
import { duracion } from './linea.js';

export const nombres=datos.estaciones.map(e=>e.id===104?'Mirador del Paraíso':e.nombre);
// Posición longitudinal sobre el eje de cada tramo. Perfil vertical ilustrado, sin cotas.
const postes=datos.tramos.map(({id,xy})=>{
  const [x,y]=xy[0], dx=xy.at(-1)[0]-x, dy=xy.at(-1)[1]-y;
  return datos.pilonas.filter(p=>p.tramo===id).map(({xy:[u,v]})=>((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy));
});
const tinta='#193843', crema='#ffedc5', sol='#ffbf4a';
const casas=['#e48b63','#a95247','#eeb461','#cc6b49','#5caca5','#f8d592','#c07762'];
export function paisaje(canvas) {
  const g=canvas.getContext('2d',{alpha:false});
  const caja=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const bola=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();};
  const trazo=(x,y,u,v,c,r=2)=>{g.strokeStyle=c;g.lineWidth=r;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();};
  function persona(x,y,c,k,paso=0) {
    g.save(); g.translate(x,y); g.scale(k,k);
    for(const i of [-1,1]) {
      trazo(i*4,-20,i*(4+paso),0,tinta,6);
      trazo(i*7,-36,i*(10-paso),-19,'#92543e',5);
    }
    caja(-9,-40,18,22,c); bola(0,-48,9,'#b86a48'); bola(-2,-53,8,'#382933');
    g.restore();
  }
  return (a,v,t,barrio)=>{
    const w=innerWidth,h=innerHeight, d=Math.min(devicePixelRatio,1.5);
    if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d)) {
      canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d);
    }
    const s=Math.min(h/680,w/370),W=w/s,H=h/s;
    g.setTransform(d*s,0,0,d*s,w*d/2,h*d/2);
    const avance=(v?.ms||0)/duracion, sitio=a+(v?v.b-a:0)*avance;
    const cielo=g.createLinearGradient(0,-H/2,0,100);
    cielo.addColorStop(0,'#468cac');cielo.addColorStop(.64,'#ffd9a1');cielo.addColorStop(1,'#ffb17a');
    caja(-W/2,-H/2,W,H,cielo); bola(W*.29,-147,45,'#fff0b7');
    for(let i=0;i<3;i++) {
      const x=-W*.33+i*80;
      trazo(x,-170+i*12,x+6,-166+i*12,tinta);trazo(x+6,-166+i*12,x+12,-171+i*12,tinta);
    }
    for(let j=0;j<3;j++) {
      g.beginPath();g.moveTo(-W/2,H);
      for(let x=-W/2;x<W/2+12;x+=10) {
        const u=x+sitio*(22+j*25);
        g.lineTo(x,-85+j*58+29*Math.sin(u/121+j)+9*Math.sin(u/37)+3*Math.sin(u/6));
      }
      g.lineTo(W/2,H);g.fillStyle=['#a39296','#747e8a','#486975'][j];g.fill();
    }
    for(let j=0;j<6;j++) {
      const paso=23+j*11, mov=sitio*(115+j*80);
      for(let i=Math.floor((mov-W/2)/paso)-1;i<=(mov+W/2)/paso;i++) {
        const x=i*paso-mov, k=Math.abs(13*i+19*j), y=-13+j*44+Math.sin(i*.25+j)*31+(k%5)*6;
        caja(x,y,paso,105,casas[k%7]); caja(x,y,paso*.23,105,'#693f4855');
        caja(x-1,y-3,paso+2,4,'#634852');
        if(k%3===0) caja(x+3,y-10,9,7,'#40586a');
        for(const f of [.31,.65]) caja(x+paso*f,y+7,paso*.18,paso*.24,k%4===0?crema:tinta);
      }
    }
    if(barrio) {
      caja(-W/2,52,W,H,'#cc986c');caja(-W/2,82,W,115,'#46877c');
      caja(-171,-107,172,159,'#eeba61');caja(-153,-40,108,92,tinta);
      for(let i=0;i<8;i++) caja(-179+i*24,-73,24,31,i%2?crema:'#dc5340');
      g.fillStyle=tinta;g.textAlign='center';g.font='bold 17px system-ui';g.fillText('TIENDA EL SOL',-85,-83);
      for(let i=0;i<13;i++) bola(-146+i*7,8+4*Math.sin(i),6,i%2?sol:'#e55c3b');
      caja(-158,12,104,34,'#99523c');persona(-47,68,crema,1.55);
      trazo(30,118,30,4,crema,5);trazo(30,4,146,4,crema,5);trazo(146,4,146,118,crema,5);
      trazo(-W/2,153,W/2,153,crema,3);
      for(const i of [-1,1]) persona(70+i*(70+11*Math.sin(t*3)),128+i*10,i>0?sol:'#ab324a',1.2,5*Math.cos(t*4));
      bola(70+65*Math.cos(t*2),131-24*Math.abs(Math.sin(t*2)),10,crema);
      persona(-123+26*Math.sin(t),153,'#367aa5',1.8,5*Math.cos(t*4));
      return;
    }
    const altura=x=>-119-x*.09;
    if(v?.ms) {
      const i=Math.min(a,v.b), largo=datos.tramos[i].metros*4;
      for(const p of postes[i]) {
        const x=(p+i-sitio)*largo;
        if(Math.abs(x)>W/2+40) continue;
        caja(x-7,altura(x),14,H,'#49616a');caja(x-32,altura(x)-5,64,10,tinta);
      }
    } else {
      caja(-W/2,89,W,H,'#a97a65');caja(-W/2,89,W,15,sol);
      for(let i=-1;i<=1;i+=2) {
        caja(i*154-8,-166,16,255,tinta);
        persona(i*(120+10*Math.sin(t)),100,i===1?'#e35240':sol,1.4,4*Math.cos(4*t));
      }
      caja(-188,-174,376,15,tinta);caja(-188,-181,376,7,sol);
    }
    trazo(-W/2,altura(-W/2),W/2,altura(W/2),tinta,4);
    trazo(0,-120,0,-59,tinta,9);bola(0,-119,11,tinta);
    g.fillStyle=tinta;g.beginPath();g.roundRect(-91,-70,182,156,22);g.fill();
    caja(-81,-54,162,94,'#92c9ce');caja(-81,18,162,22,'#548591');
    v?.ids.forEach((id,i)=>persona(i?39:-39,47,i?sol:'#ed594c',1.48));
    caja(-4,-55,8,98,tinta);caja(-81,40,162,32,'#df4837');caja(-81,44,162,5,sol);
    if(!v?.ms) caja(-34,-52,68,125,tinta);
  };
}
