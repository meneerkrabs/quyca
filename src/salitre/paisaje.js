// Ilustraciones propias en coordenadas de cartel, sin teselas ni fotos.
export function paisaje(canvas) {
  const c=canvas.getContext('2d');
  const tinta='#153743', crema='#fff2cf', teja='#af503d', ocre='#f7b94b';
  function caja(x,y,w,h,color,r=0) {
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function circulo(x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
  function texto(s,y,n,color=crema,x=0){
    c.textAlign='center';c.font=`bold ${n}px system-ui`;c.fillStyle=color;c.fillText(s,x,y);
  }
  function casa(x,y,k,puerta) {
    c.save();c.translate(x,y);c.scale(k,k);
    caja(-79,-96,158,96,crema);caja(-80,-12,160,12,'#94614a');
    caja(-86,-110,172,18,teja);caja(-90,-96,180,6,'#653934');
    for(let i=-80;i<=80;i+=8)caja(i,-110,4,16,'#d67550',2);
    caja(-19,-64,38,64,puerta,3);
    for(const a of [-52,52]){
      caja(a-14,-61,28,34,puerta);caja(a-17,-30,34,5,'#754432');
      for(let j=-10;j<=10;j+=5)caja(a+j,-61,2,31,'#77918a');
      for(let j=0;j<5;j++)circulo(a-12+j*6,-30-j%2*4,4,j%2?'#b9324a':'#577042');
    }
    c.restore();
  }
  function bus(destino) {
    caja(-177,-61,354,135,crema,22);caja(-177,24,354,50,'#148584',12);
    caja(-177,16,354,9,ocre);
    for(let i=-165;i<160;i+=47)caja(i,-49,42,55,tinta,6);
    caja(121,-46,42,118,tinta,5);caja(140,-45,3,118,ocre);
    for(const x of [-110,86]){circulo(x,74,24,tinta);circulo(x,74,12,'#95acaa');}
    texto('Loma de Niebla',54,19,crema,-12);
    caja(-142,-109,284,42,tinta,6);texto(destino,-81,20,ocre);
  }
  function terminal(destino,rojo) {
    caja(-204,-120,408,220,'#e1c49b');
    caja(-217,-130,434,51,rojo?'#a33135':'#286e66',6);
    texto(rojo?'MÓDULO ROJO  /  NORTE':'TERMINAL  /  SALIDAS',-96,24);
    caja(-190,-67,380,142,tinta);texto('¡Para '+destino+'!',-33,22,ocre);
    circulo(0,6,21,'#c87e54');circulo(0,-5,18,'#573b31');
    caja(-34,25,68,46,'#218c84',17);
    caja(-207,56,414,60,'#8e4835');texto('TAQUILLA   03',94,23);
    caja(-166,56,41,38,tinta,5);caja(-178,72,65,57,ocre,7);
    caja(-164,72,5,57,teja);caja(-134,72,5,57,teja);
    if(rojo) ['#ecbd3e','#277297','#b43c37','#438465','#865880'].forEach((col,i)=>caja(-200+80*i,-149,76,11,col));
  }
  let anterior='';
  return (vista,destino,rojo,paso,tiempo)=>{
    const w=innerWidth,h=innerHeight,clave=[w,h,vista,destino,paso,Math.floor(tiempo*15)].join();
    if(clave===anterior)return;
    anterior=clave;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    c.setTransform(1,0,0,1,0,0);
    const cielo=c.createLinearGradient(0,0,0,h*.64);
    cielo.addColorStop(0,'#548a9d');cielo.addColorStop(1,'#ffe6ae');
    caja(0,0,w,h,cielo);circulo(w*.77,h*.28,42,'#ffe6a0');
    c.translate(w/2,h*.46);
    const k=Math.min(w/465,h/490,1.7);c.scale(k,k);
    const lado=w/k/2+20;
    for(let j=0;j<3;j++) {
      c.beginPath();c.moveTo(-lado,160);
      for(let x=-lado;x<=lado+5;x+=5){
        const u=x+tiempo*(j+1)*15;
        c.lineTo(x,-125+j*55+Math.sin(u/90+j)*40+Math.cos(u/41)*14+Math.sin(u/10)*3);
      }
      c.lineTo(lado,160);c.fillStyle=['#7b9b93','#517e77','#456653'][j];c.fill();
    }
    caja(-lado,28,lado*2,h/k,'#bc9771');
    if(vista==='viaje') {
      caja(-lado,28,lado*2,h/k,'#8d9a51');
      for(let i=-3;i<5;i++)casa(i*435-(tiempo*80)%435,52,.65,tinta);
      caja(-lado,104,lado*2,53,'#646667');
      for(let x=-lado;x<lado+140;x+=140)caja(x-(tiempo*260)%140,124,80,5,crema);
      caja(-lado,152,lado*2,h/k,tinta);caja(-lado,152,lado*2,13,ocre);
      for(const x of [-lado+12,lado-36])caja(x,-h/k,24,h/k+155,tinta);
    } else {
      for(let i=0;i<19;i++)for(let x=-lado;x<lado;x+=28+i*3)
        caja(x-i%2*15,30+i*12+i*i,26+i*3,10+i*2,['#d3b792','#c7aa89','#bda080'][(Math.floor(x)+i+5000)%3],4);
      if(vista==='pie') {
        for(let i=-6;i<=6;i++)casa(i*157,28,.98,i%2?tinta:teja);
        if(paso<5)for(const d of [-1,1])casa(d*(160+paso*68),144,1.45,d<0?'#266856':tinta);
        else {
          caja(-42,-130,84,159,'#fff6dd');caja(-47,-138,94,12,teja);
          circulo(0,-87,17,tinta);caja(-17,-44,34,72,'#654430',6);
          caja(-65,98,130,16,'#826952',7);caja(-10,52,20,50,'#9b7952');caja(-33,47,66,12,'#785744',6);
        }
      } else if(vista==='anden') bus(destino);
      else terminal(destino,rojo);
    }
  };
}
