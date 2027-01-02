import * as T from 'three';

// Panel en coordenadas de diseño. El espejo usa la escena real, no una foto.
export function cabina(ctx) {
  const panel=document.createElement('canvas'), g=panel.getContext('2d');
  panel.className='drive-cabina';
  panel.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  ctx.hud.prepend(panel);
  const quieto=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ligero=ctx.quality==='laag' || ctx.gfx.level==='basico';
  const espejo=document.createElement('canvas'), retro=new T.PerspectiveCamera(32,4,.25,68);
  espejo.width=ligero?144:320; espejo.height=espejo.width/4;
  let tiempo=0, proximo=0, semilla=572;
  const azar=()=>((semilla=semilla*16807%2147483647)/2147483647);
  const gotas=Array.from({length:ligero?80:360},()=>[azar()*1280,azar()*530,.7+azar()**3*4,azar()]);
  const vista=new T.Vector4();
  function mirar(gl) {
    if (panel.hidden || tiempo<proximo || ctx.player.busy) return;
    proximo=tiempo+(ligero?.2:.09);
    const previo=gl.getRenderTarget(), pixel=gl.getPixelRatio();
    gl.getViewport(vista);
    const w=espejo.width,h=espejo.height;
    retro.position.copy(ctx.camera.position);
    retro.position.x+=Math.sin(ctx.drive.pose.yaw)*1.7;
    retro.position.z+=Math.cos(ctx.drive.pose.yaw)*1.7;
    retro.rotation.set(-.09,ctx.drive.pose.yaw+Math.PI,0,'YXZ');
    try {
      gl.setRenderTarget(null);
      gl.setViewport(0,0,w/pixel,h/pixel);
      gl.render(ctx.scene,retro);
      espejo.getContext('2d').drawImage(gl.domElement,0,gl.domElement.height-h,w,h,0,0,w,h);
    } finally {
      gl.setViewport(vista);
      gl.setRenderTarget(previo);
    }
  }
  ctx.retrovisor=mirar;
  function caja(x,y,w,h,r,color) {
    g.beginPath(); g.roundRect(x,y,w,h,r); g.fillStyle=color; g.fill();
  }
  function trazo(x,y,a,b,ancho,color) {
    g.beginPath(); g.moveTo(x,y); g.lineTo(a,b); g.strokeStyle=color; g.lineWidth=ancho; g.stroke();
  }
  function dial(x,y,r,valor,max) {
    g.save(); g.translate(x,y);
    caja(-r,-r,r*2,r*2,r,'#68685f');
    caja(2-r,2-r,r*2-4,r*2-4,r,'#101621');
    g.rotate(-2.25);
    for(let i=0;i<=40;i++) {
      trazo(0,5-r,0,(i%5?9:15)-r,i%5?1:3,i>34?'#fa6643':'#ffe4ac');
      g.rotate(.1125);
    }
    g.rotate(-4.6125+4.5*Math.min(1,valor/max));
    trazo(0,9,0,12-r,3,'#ff672f'); g.restore();
  }
  function vidrio(lluvia) {
    if (lluvia<.01) return;
    const fase=(tiempo*(.4+.48*lluvia))%1;
    const angulo=.22+2.38*(.5-.5*Math.cos(fase*Math.PI*2));
    for(const [x,y,r,k] of gotas) {
      if(k>lluvia) continue;
      const v=y+(quieto?0:Math.sin(tiempo*k)*r*1.7);
      const dx=x-(x<720?520:1060),dy=548-v;
      if (!quieto && dx*dx+dy*dy<440**2 && Math.abs(Math.atan2(dy,dx)-angulo)<.72) continue;
      caja(x,v,r*1.5,r*2,r,'#03122576');
      caja(x+.3,v+.4,r,r*.59,r,'#d1edff85');
    }
    if(!quieto) for(const x of [520,1060]) {
      const u=Math.cos(angulo),v=Math.sin(angulo);
      trazo(x,548,x+u*260,548-v*260,6,'#10151b');
      trazo(x+u*132,548-v*132,x+u*442,548-v*442,10,'#080c12');
    }
  }
  function reflejo(x,y,w,h,inicio,fin) {
    caja(x-8,y-8,w+16,h+16,15,'#080b10');
    g.save(); g.translate(x+w,y); g.scale(-1,1);
    g.drawImage(espejo,inicio*espejo.width,0,(fin-inicio)*espejo.width,espejo.height,0,0,w,h);
    g.restore();
  }
  return (dt,p,activo)=>{
    panel.hidden=!activo;
    if(!activo) { proximo=0; return; }
    tiempo+=dt;
    const w=Math.min(innerWidth,ligero?760:1600), h=Math.round(w/ctx.camera.aspect);
    if(panel.width!==w || panel.height!==h) {panel.width=w; panel.height=h;}
    g.setTransform(w/1280,0,0,h/720,0,0); g.clearRect(0,0,1280,720);
    vidrio(ctx.weather.rain);
    const cuero=g.createLinearGradient(0,514,0,720);
    cuero.addColorStop(0,'#464851'); cuero.addColorStop(.19,'#171b22'); cuero.addColorStop(1,'#07090f');
    caja(-10,510,1300,230,55,cuero);
    caja(-10,-60,1300,102,40,'#11151f');
    for(const lado of [-1,1]) {
      trazo(640+lado*478,0,640+lado*680,483,88,'#10151e');
      trazo(640+lado*439,0,640+lado*642,483,5,'#46484f');
    }
    trazo(872,0,872,92,16,'#141822');
    reflejo(745,66,262,66,.16,.84);
    reflejo(20,400,124,65,.76,1);
    const km=Math.round(Math.abs(p.speed)*3.6);
    // No deformar las esferas en pantallas verticales.
    const sy=Math.min(h/720,w/940);
    g.setTransform(w/1280,0,0,sy,0,h*.82-sy*590);
    caja(302,476,375,170,75,'#080b10');
    dial(399,562,63,km,160); dial(568,562,63,780+km*41,7000);
    caja(783,540,247,105,12,'#070a0e'); caja(791,548,231,89,6,'#14273b');
    g.textAlign='center'; g.fillStyle='#f8dba0'; g.font='bold 29px monospace';
    g.fillText(km+' km/h',905,584); g.font='17px monospace'; g.fillStyle='#b1d4ed';
    g.fillText('QUYCA   '+[Math.floor(ctx.clock.hours),Math.floor(ctx.clock.hours%1*60)].map(v=>String(v).padStart(2,'0')).join(':'),905,618);
    if(p.passenger) return;
    g.save(); g.translate(484,678); g.rotate(-p.steer*2.4);
    for(const [r,color] of [[38,'#090c11'],[28,'#21232b'],[19,'#10131a']]) {
      g.beginPath(); g.arc(0,0,184,0,Math.PI*2); g.lineWidth=r; g.strokeStyle=color; g.stroke();
    }
    trazo(-171,-20,0,8,35,'#222832'); trazo(171,-20,0,8,35,'#222832');
    caja(-80,-43,160,104,38,'#10151c'); g.fillStyle='#878c92'; g.fillText('Q',0,6); g.restore();
  };
}
