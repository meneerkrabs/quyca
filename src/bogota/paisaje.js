import { recorrido } from './monserrate.js';

// Ilustración propia en capas. Coordenadas de pantalla, no metros ni teselas.
export function paisaje(canvas,estado) {
  const {vista,ruta,x,noche,comida,postal,sentido}=estado;
  const ancho=canvas.clientWidth, alto=canvas.clientHeight;
  if (!ancho || !alto) return;
  if (canvas.width!==ancho || canvas.height!==alto) {
    canvas.width=ancho;
    canvas.height=alto;
  }
  const c=canvas.getContext('2d'), w=ancho*720/alto;
  c.setTransform(alto/720,0,0,alto/720,0,0);
  function caja(color,x,y,a,h) {
    c.fillStyle=color;
    c.fillRect(x,y,a,h);
  }
  function disco(color,x,y,r) {
    c.fillStyle=color;
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
  }
  function trazo(color,grosor,...puntos) {
    c.beginPath();
    for (const [x,y] of puntos) c.lineTo(x,y);
    if (grosor) {
      c.strokeStyle=color; c.lineWidth=grosor; c.stroke();
    } else { c.fillStyle=color; c.fill(); }
  }
  function rotulo(texto,x,y,tamano) {
    c.font=`bold ${tamano}px system-ui`;
    c.fillStyle='#fff4c9'; c.textAlign='center'; c.fillText(texto,x,y);
  }
  const tinta='#173a42', oro='#ffc45a', cal='#fff5d8';
  const oeste=vista==='vista', cima=vista==='cumbre';
  const cielo=c.createLinearGradient(0,0,0,440);
  cielo.addColorStop(0,oeste?'#70477f':'#409cc1');
  cielo.addColorStop(.63,oeste?'#ff8b67':'#bfe4db');
  cielo.addColorStop(1,'#ffdea2');
  caja(cielo,0,0,w,720);
  disco('#fff2b0',w*.31, oeste?252+noche*140:165,46);
  for(let i=0;i<16;i++) caja('#fff1d34d',(i*167)%w,95+(i*53)%176,42+i*5,3+i%6);
  if (oeste) {
    caja(`rgba(12,21,59,${noche*.74})`,0,0,w,720);
    c.globalAlpha=noche;
    for(let i=0;i<120;i++) disco(cal,i*131%w,34+i*29%255,i%3===0?1:.5);
    c.globalAlpha=1;
  }
  for (let j=0;j<3;j++) {
    const puntos=[[0,720]];
    for (let i=0;i<w+24;i+=24) puntos.push([i,308+j*40+24*Math.sin(i*.014+j*4)+13*Math.cos(i*.04+j)]);
    trazo(['#988da3','#607893','#34586c'][j],0,...puntos,[w,720]);
  }
  // Encender las ventanas antes de dibujar la siguiente hilera para
  // que los edificios más cercanos también oculten las luces lejanas.
  for(let j=0;j<10;j++) {
    const a=6+j*3, base=395+j*j*2.7;
    for(let i=0;i<w/a;i++) {
      const h=7+(i*31+j*19)%23+j*2+(j===6 && i%5===3?84:0);
      caja(['#456577','#805e65','#c18267','#38576a'][(i*3+j)%4],i*a,base-h,a+.5,h+90);
      caja('#ffdea855',i*a,base-h,2,h);
      if (oeste) {
        caja(`rgba(6,18,44,${noche*.67})`,i*a,base-h,a+.5,h+90);
        for(let k=5;k<h;k+=6) {
          c.globalAlpha=Math.min(1,Math.max(0,3*noche-(i*7+j*3+k)%23/10));
          caja((i+k)%3?oro:cal,i*a+2,base-h+k,a*.3,2);
        }
        c.globalAlpha=1;
      }
    }
  }
  if (oeste) {
    c.globalAlpha=.3+.7*noche;
    for(const dir of [-1,1]) for(let i=0;i<75;i++) disco('#ffbd61',w*.48+dir*i*3,416+i*2.4,1+i*.019);
    c.globalAlpha=1;
    caja('#102435',0,624,w,96);
    for(let i=0;i<w;i+=62) caja(tinta,i,553,7,78);
    caja('#142e38',0,548,w,12);
    return;
  }
  function arbol(x,y,r) {
    caja('#4a4535',x-2,y-r,4,r);
    disco('#154942',x,y-r,r*.81);
    disco('#357255',x-r*.3,y-r*1.35,r*.59);
    disco('#7c9f52',x-r*.55,y-r*1.57,r*.32);
  }
  function iglesia(x,y,s) {
    c.save(); c.translate(x,y); c.scale(s,s);
    caja('#d2b190',-56,-72,132,72);
    trazo('#995341',0,[-61,-72],[-25,-100],[54,-100],[79,-72]);
    caja(cal,-62,-77,89,77);
    trazo(cal,0,[-66,-76],[-18,-106],[30,-76]);
    caja('#dbbc99',-30,-147,35,147);
    caja(cal,-38,-147,36,147);
    for (const y of [-148,-111,-78,-8]) caja('#d3b68e',-41,y,47,5);
    trazo('#59636a',0,[-42,-148],[-20,-179],[7,-148]);
    caja(tinta,-22,-193,4,19); caja(tinta,-28,-188,16,3);
    for (const [u,v,r] of [[-20,-31,12],[-20,-131,7],[-50,-52,5],[12,-52,5],[43,-49,5],[62,-49,5]]) {
      disco(tinta,u,v,r); caja(tinta,u-r,v,2*r,r*2.6);
    }
    disco('#bd8d4a',-20,-91,10); disco(cal,-20,-91,7);
    caja(tinta,-21,-97,2,7); caja(tinta,-20,-91,5,2);
    c.restore();
  }
  if (cima) {
    caja('#587548',0,405,w,315);
    for(let i=0;i<w+40;i+=37) arbol(i,406,26+i%17);
    caja('#ca996d',0,431,w,289);
    for(let i=0;i<8;i++) caja('#e9b888',0,432+i*i*4,w,2);
    c.save(); c.translate(w*.5,430);
    const s=Math.min(1.48,w/340); c.scale(s,s);
    iglesia(-71,0,1.08);
    for(let j=0;j<4;j++) caja(j%2?'#ead6b0':'#af8869',-144-j*4,j*5,151+j*7,5);
    caja('#6d3d32',29,-84,6,104); caja('#6d3d32',137,-84,6,104);
    caja('#703f32',23,-30,126,56);
    for(let i=0;i<10;i++) caja(i%2?cal:'#db5039',16+i*14,-94,14,24);
    caja(tinta,26,-119,120,25); rotulo('CHOCOLATE',86,-102,13);
    rotulo('Almojábanas',86,-6,12); rotulo('y postales',86,10,12);
    for(let i=0;i<4;i++) disco(oro,43+i*11,-35,7);
    caja(cal,102,-52,21,22); disco(cal,125,-43,7); disco('#754832',125,-43,4);
    if (comida) {
      disco('#fff5d8',7,46,34); disco('#edb35b',-5,49,15);
      disco('#91d6d3',19,37,16); disco('#653824',19,37,12);
    }
    if (postal) {
      c.translate(-95,56); c.rotate(-.11);
      caja(cal,-55,-34,110,68); caja('#f09267',-50,-29,100,42);
      disco(oro,21,-14,10); iglesia(-15,12,.19);
      caja(tinta,-50,13,100,16); rotulo('MONSERRATE',0,25,10);
    }
    c.restore(); return;
  }
  const X=u=>w*(.12+.76*u), Y=(r,u)=>485-275*recorrido(r,u);
  const perfil=Array.from({length:101},(_,i)=>[X(i/100),Y('pie',i/100)+12]);
  trazo('#37634b',0,[0,510],...perfil,[w,220],[w,720],[0,720]);
  for(let i=0;i<140;i++) {
    const u=i*37%139/139;
    arbol(X(u)+30,Y('pie',u)+64+i*59%270,12+i%14);
  }
  for(const u of [0,.5,1]) {
    const y=Y('cable',u)-52;
    caja(tinta,X(u)-3,y,6,Y('pie',u)-y+8);
    caja(tinta,X(u)-12,y,24,5);
  }
  trazo(tinta,3,[X(0),433],[X(1),158]);
  for(const dy of [0,7]) trazo('#362f32',3,...perfil.map(([x],i)=>[x,Y('riel',i/100)+dy]));
  for(let i=0;i<=60;i++) {
    const u=i/60;
    caja('#6a4537',X(u),Y('riel',u)-1,3,11);
  }
  const escalera=[];
  for(const [x,y] of perfil) {
    if(escalera.length) escalera.push([x,escalera.at(-1)[1]]);
    escalera.push([x,y]);
  }
  trazo('#ffdb91',5,...escalera);
  for(const u of [1/3,2/3]) {
    const y=Y('pie',u)+12;
    caja('#5e3529',X(u)-11,y-13,22,10);
    caja(oro,X(u)-13,y-6,26,3);
  }
  iglesia(X(1)+Math.min(33,w*.12-25),221,.35);
  caja('#f9e1b5',X(0)-35,463,41,38); caja('#a74432',X(0)-40,456,51,9);
  const u=ruta?x:0;
  c.save(); c.translate(X(u),Y(ruta||'cable',u));
  if(ruta==='pie') {
    const d=6*Math.sin(x*120);
    for(const a of [-d,d]) trazo(tinta,5,[0,-3],[a,11]);
    caja('#f05d37',-7,-23,14,22); caja(oro,-sentido*10-3,-22,7,16);
    disco('#b96f43',0,-30,8); caja(cal,-10,-38,20,5);
  } else {
    if(ruta==='riel') {
      c.rotate(Math.atan2(-275*(.48+1.04*u),w*.76));
      for (const a of [-19,19]) disco(tinta,a,-3,6);
    } else { caja(tinta,-2,-52,4,18); disco(tinta,0,-52,5); }
    caja(tinta,-30,-40,60,35); caja(ruta==='riel'?oro:'#ef5038',-28,-38,56,31);
    for(let i=-1;i<=1;i++) {
      caja('#25475a',i*17-7,-34,14,16); caja('#a9d8da',i*17-6,-33,12,5);
    }
    caja(cal,-28,-15,56,3);
  }
  c.restore();
}
