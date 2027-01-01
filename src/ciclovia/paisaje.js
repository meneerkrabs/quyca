import { ancho, eje, largo, puestos } from './tramo.js';

// Vista lateral: se despliega la distancia del eje, no la longitud en pantalla del mapa.
export function paisaje(canvas,p,autos,abierta) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w || !h) return;
  const d=Math.min(2,devicePixelRatio);
  if(canvas.width!==Math.round(w*d) || canvas.height!==Math.round(h*d)) {
    canvas.width=Math.round(w*d); canvas.height=Math.round(h*d);
  }
  const c=canvas.getContext('2d'), k=Math.min(h/400,w/340,1.55), W=w/k,H=h/k;
  c.setTransform(k*d,0,0,k*d,0,0);
  const tinta='#183442', sol='#ffcd48', blanco='#fff6d8';
  const caja=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b);};
  function punto(x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=color; c.fill();
  }
  function linea(color,g,...pts) {
    c.beginPath(); c.lineWidth=g; c.strokeStyle=color; c.lineCap=c.lineJoin='round';
    for(const [x,y] of pts) c.lineTo(x,y);
    c.stroke();
  }
  function cartel(x,y,s,color=tinta) {
    c.font='bold 12px system-ui'; c.textAlign='center';
    const a=c.measureText(s).width+18;
    caja(x-a/2,y-15,a,22,color); c.fillStyle=blanco; c.fillText(s,x,y);
  }
  const base=H*.81, fondo=base-134, origen=Math.min(W*.32,260);
  const escala=Math.min(9,W/53), X=m=>origen+(m-p.m)*escala;
  const cielo=c.createLinearGradient(0,0,0,fondo);
  cielo.addColorStop(0,'#70cbd9'); cielo.addColorStop(1,'#ffecbe');
  caja(0,0,W,H,cielo); punto(W*.75,H*.15,31,'#fff5b1');
  for(let i=0;i<2;i++) {
    const y=fondo-(fondo*.45)+i*46;
    for(let x=0;x<W;x+=2) {
      const a=x+p.m*(i+.3);
      caja(x,y+24*Math.sin(a/83)+13*Math.cos(a/37)+3*Math.sin(a/7),3,H,i?'#478a7c':'#70a6a0');
    }
  }
  for(let i=Math.floor(p.m/35)-1;i<p.m/35+W/70+1;i++) {
    const x=i*70-p.m*2, alto=56+Math.abs(i*47%70);
    caja(x,fondo-alto,65,alto,['#c56d51','#e3b275','#b05847'][Math.abs(i)%3]);
    caja(x,fondo-alto,65,5,blanco);
    for(let j=12;j<alto-9;j+=19) for(let u=6;u<60;u+=15) caja(x+u,fondo-alto+j,9,11,'#385863');
  }
  caja(0,fondo,W,H,'#58636b'); caja(0,fondo+22,W,95,'#a8c58a');
  caja(0,base-23,W,8,'#e1d6be'); caja(0,base+29,W,H,'#23856f');
  for(let x=X(0)%68-68;x<W;x+=68) caja(x,base+13,36,3,blanco);
  for(const [i,a] of autos.entries()) {
    const giro=a.via==='giro', vuelta=a.via==='regreso';
    const y=base-134*(giro?a.m/ancho:vuelta?1-a.m/ancho:a.via==='paralela'?1:0);
    const x=X(giro?0:vuelta?largo:a.m);
    if(x<-45 || x>W+45) continue;
    c.save(); c.translate(x,y); c.scale(y===fondo?.75:1,y===fondo?.75:1);
    const color=[sol,'#ee6d4d',blanco][i%3];
    caja(-25,-15,50,13,color); caja(-16,-25,30,12,color); caja(-12,-23,10,8,tinta); caja(1,-23,10,8,tinta);
    for(const u of [-15,15]) punto(u,-3,6,tinta);
    c.restore();
  }
  for(let x=X(0)%144-144;x<W;x+=144) {
    caja(x,base-103,7,70,'#885137');
    punto(x,base-96,25,'#1b6453'); punto(x+14,base-97,17,'#32855a'); punto(x-6,base-110,16,'#55a65c');
  }
  cartel(53,fondo-40,abierta?'DESVÍO →':'TRÁFICO');
  if(abierta) for(const q of puestos) {
    const x=X(q.m), y=base-36;
    const color=q.id==='jugos'?'#e96136':'#176a79';
    caja(x-31,y-55,4,55,tinta); caja(x+27,y-55,4,55,tinta);
    caja(x-34,y-25,68,25,color);
    for(let i=-4;i<4;i++) caja(x+i*10,y-63,10,14,i%2?color:blanco);
    cartel(x,y-70,q.id==='jugos'?'JUGOS':'TALLER');
    if(q.id==='jugos') for(let j=-2;j<=2;j++) punto(x+j*10,y-30,5,'#ff961c');
    else {punto(x,y-21,17,tinta); punto(x,y-21,12,'#b1d5bd');}
  }
  if(p.m>largo-50) cartel(X(largo)-30,base-120,'PARQUE NACIONAL');
  const x=origen,y=base-(abierta?0:30);
  c.save(); c.translate(x,y);
  for(const u of [-25,25]) {
    punto(u,-16,17,tinta); punto(u,-16,14,'#adc7c8');
    for(let i=0;i<3;i++) {
      const a=p.m*3+i*Math.PI/3,dx=Math.sin(a)*14,dy=Math.cos(a)*14;
      linea(blanco,1,[u-dx,-16-dy],[u+dx,-16+dy]);
    }
  }
  linea(sol,4,[-25,-16],[-10,-35],[0,-16],[-25,-16]);
  linea(sol,4,[-10,-35],[16,-35],[0,-16]);
  linea(tinta,4,[25,-16],[13,-46],[19,-46]);
  linea(tinta,5,[-17,-39],[-5,-39]);
  const u=p.bici?-10:-46, v=p.bici?-43:-36;
  for(const f of [-1,1]) {
    const pie=p.bici?f*8*Math.sin(p.m*2):f*6;
    linea(f===1?tinta:'#324c70',7,[u,v],[u+(p.bici?15:0),v+15],[p.bici?pie:u+pie,p.bici?-16+f*7*Math.cos(p.m*2):-3]);
  }
  const hombro=u+(p.bici?10:1);
  linea('#ed5542',16,[u,v],[hombro,v-20]);
  linea('#923f29',6,[hombro,v-17],[hombro+9,v-6],[p.bici?18:-12,p.bici?-45:-40]);
  punto(hombro+4,v-32,10,'#b9653e'); punto(hombro+3,v-37,10,sol); caja(hombro-7,v-37,24,4,tinta);
  c.restore();
  // El perfil superior conserva los vértices reales y la posición interpolada.
  const ruta=eje.map(a=>[18+a.y/eje.at(-1).y*(W-36),52-a.x*.085]);
  linea('#18485a',8,...ruta); linea(blanco,3,...ruta);
  const i=eje.findIndex(a=>a.m>=p.m), j=Math.max(0,i-1);
  const t=i?(p.m-eje[j].m)/(eje[i].m-eje[j].m):0;
  const pos=ruta[j].map((n,b)=>n+(ruta[i][b]-n)*t);
  punto(...pos,10,tinta); punto(...pos,7,sol);
  cartel(51,21,'CALLE 26'); cartel(W-84,58,'PARQUE NACIONAL');
}
