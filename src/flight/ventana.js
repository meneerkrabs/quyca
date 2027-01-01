// Ilustración propia en coordenadas de la ventanilla. Un único lienzo, sin texturas.
export function ventana(canvas) {
  const g = canvas.getContext('2d');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let imagen;
  function forma(color,...p) {
    g.fillStyle=color;
    g.beginPath();
    for (let i=0;i<p.length;i+=2) g.lineTo(p[i],p[i+1]);
    g.fill();
  }
  function ovalo(color,x,y,w,h) {
    g.fillStyle=color;
    g.beginPath(); g.ellipse(x,y,w,h,0,0,Math.PI*2); g.fill();
  }
  function fondo(y,h,a,b) {
    const luz = g.createLinearGradient(0,y,0,y+h);
    luz.addColorStop(0,a); luz.addColorStop(1,b);
    g.fillStyle=luz; g.fillRect(-240,y,1000,h);
  }
  function ala() {
    forma('#8cabbf',-5,320,421,232,433,247,153,419,-5,449);
    forma('#f6f7ed',-5,303,420,229,430,239,135,391,-5,415);
    forma('#c5d6df',-5,336,426,236,135,391,-5,415);
    forma('#839baa',58,390,410,242,62,392);
    forma('#93aebc',151,337,199,355,194,356);
    forma('#93aebc',285,288,306,298,303,299);
    forma('#056079',418,231,453,168,470,166,430,240);
    forma('#ffb639',444,184,453,168,470,166,458,186);
  }
  return (fase,u,reloj)=>{
    const ciudad = fase==='aterrizaje';
    const aire = fase==='espera'||fase==='nubes';
    if (quieto) {
      // No repintar bordes semitransparentes sobre la misma imagen.
      if (imagen===fase) return;
      imagen=fase;
      reloj=0;
      u=.55;
    }
    g.clearRect(0,0,500,600);
    const altura = aire ? 1 : ciudad ? Math.max(0,1-u*1.35) : fase==='despegue' ? Math.max(0,(u-.2)*1.25) : 0;
    const giro = quieto ? 0 : fase==='espera' ? Math.sin(u*2*Math.PI)*.17 : (ciudad?1:-1)*.09*Math.sin(altura*Math.PI);
    g.save(); g.translate(250,300); g.rotate(giro); g.translate(-250,-300);
    const y = 247+altura*180;
    fondo(-110,y+110,'#176baa','#ffeecf');
    ovalo('#fff8d6',133,146,34,34);
    if (ciudad) {
      for (let i=0;i<3;i++) {
        const h=y-145+i*46;
        forma(['#8baeb4','#628a92','#496c76'][i],-200,y,-200,h,45,h-22,140,h+18,238,h-16,299,h,413,h-45,540,h-6,730,h-20,730,y);
      }
      fondo(y,500,'#859757','#425f3c');
      for(let i=0;i<34;i++) {
        const x=(i*23+reloj*30)%782-130, alto=12+i*19%42;
        g.fillStyle=['#bc7656','#ecd4a3','#885e50'][i%3];
        g.fillRect(x,y-alto,23,alto+4);
        g.fillStyle='#374d61';
        for (let j=6;j<alto;j+=9) {
          g.fillRect(x+4,y-j,5,4);
          g.fillRect(x+14,y-j,5,4);
        }
      }
    } else {
      fondo(y,500,'#157dae','#49e2c7');
      ovalo('#ffe6b4',153,y+42,292,35);
      ovalo('#368667',146,y+36,278,31);
      for(let i=0;i<22;i++) ovalo('#24654f',i*19,y+26,15,12+i*11%21);
    }
    const pista=y+100+altura*570;
    fondo(pista,340,'#67717b','#374553');
    g.fillStyle='#ffcb53'; g.fillRect(-200,pista+16,900,5);
    g.fillStyle='#f9f8ee';
    for(let i=-1;i<6;i++) g.fillRect(i*180-reloj*235%180,pista+108,88,14);
    if (altura>.1) {
      g.globalAlpha=Math.min(1,(altura-.1)*2);
      for(let i=0;i<26;i++) {
        const x=(i*277+reloj*(27+i))%1020-260, h=y-108+(i*83%365);
        ovalo('#d7e7ef',x,h,148,49);
        ovalo('#f7fbff',x-24,h-18,119,42);
        ovalo('#fffdf6',x+6,h-47,62,41);
      }
      g.globalAlpha=1;
    }
    g.restore();
    ala();
    const borde=g.createRadialGradient(250,285,170,250,300,378);
    borde.addColorStop(0,'#274c6200'); borde.addColorStop(1,'#15344485');
    g.fillStyle=borde; g.fillRect(0,0,500,600);
  };
}
