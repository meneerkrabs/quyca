import {brisa,crear,mover,trazar,cruce,plaza} from './cometas.js';

// Capa independiente: el fondo y la cámara del paseo no se desplazan.
export function taller(ctx,panel,volver){
  const {t,drive,input}=ctx, red=plaza(ctx);
  const q=s=>panel.querySelector(s),nav=q('nav');
  const lienzo=document.createElement('canvas'),p=lienzo.getContext('2d');
  lienzo.className='cometas';panel.insertBefore(lienzo,q('header'));
  function ajustar(){
    const y=Math.ceil(q('header').getBoundingClientRect().bottom)+3;
    const h=Math.max(1,Math.floor(q('footer').getBoundingClientRect().top)-y-3);
    lienzo.style.cssText=`top:${y}px;height:${h}px;pointer-events:none`;
    lienzo.width=panel.clientWidth;lienzo.height=h;
  }
  const medidas=new ResizeObserver(ajustar);
  for(const el of [panel,q('header'),q('footer')])medidas.observe(el);
  const manos=new Map();
  const soltar=()=>manos.clear();
  addEventListener('blur',soltar);
  const desconectar=ctx.bus.on('net:msg',m=>{if(c)red.recibir(m);});
  let larga,tope,c,tiempo=0;
  function cerrar(){
    if(c)red.salir();
    desconectar();medidas.disconnect();lienzo.remove();soltar();
    removeEventListener('blur',soltar);drive.resetInput();
  }
  function boton(texto,accion){
    const b=document.createElement('button');b.textContent=texto;
    b.onclick=()=>{if(b.isConnected&&accion)accion();};nav.append(b);return b;
  }
  function opciones(valores,elegir){
    const grupo=valores.map(([texto,valor])=>boton(texto,()=>{
      elegir(valor);lanzar.disabled=!tope||larga===undefined;
      grupo.forEach((b,i)=>b.ariaPressed=String(valores[i][1]===valor));
    }));
  }
  function iniciar(){
    c=crear(larga,tope);drive.resetInput();nav.replaceChildren();
    q('small').textContent='Villa de Leyva · Plaza Mayor';
    for(const [texto,tecla] of [['←','izq'],['→','der'],[t('↑ Vieren','↑ Soltar'),'mas'],[t('↓ Inhalen','↓ Recoger'),'menos']]){
      const b=boton(texto);
      b.style.touchAction='none';b.style.userSelect='none';b.style.minWidth='44px';
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);manos.set(e.pointerId,tecla);};
      b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>manos.delete(e.pointerId);
    }
    boton(t('Verder lopen','Volver a pie'),volver).focus({preventScroll:true});
    actualizar(0);ajustar();
  }
  nav.replaceChildren();drive.resetInput();
  q('small').textContent='Villa de Leyva · Plaza Mayor';
  q('strong').textContent=t('Vliegerwerkplaats','Taller de cometas');
  q('output').textContent=t('Kies een staart en een klos','Elige la cola y el carrete');
  q('div').textContent=t('Een lange staart dempt zijwind.','La cola larga reduce la deriva.');
  opciones([[t('Korte staart','Cola corta'),false],[t('Lange staart','Cola larga'),true]],v=>larga=v);
  opciones([16,24].map(n=>[t(`Lijn van ${n} m`,`Hilo de ${n} m`),n]),v=>tope=v);
  const lanzar=boton(t('Oplaten','Lanzar'),iniciar);lanzar.disabled=true;
  boton(t('Verder lopen','Volver a pie'),volver);
  nav.firstChild.focus({preventScroll:true});ajustar();
  function actualizar(dt){
    drive.poll(dt);
    if(input.down)return volver();
    const w=lienzo.width,h=lienzo.height;
    p.clearRect(0,0,w,h);
    if(!c){
      const k=Math.min(h/250,w/300,1.4);
      vela(p,w/2,h*.33,k*56,larga,'#e84435',0);
      if(tope)carrete(p,w/2+74*k,h*.7,k,tope);
      return;
    }
    tiempo+=dt;
    const v=brisa(ctx.weather,tiempo), dedos=[...manos.values()];
    const eje=(a,b)=>Number(dedos.includes(a))-Number(dedos.includes(b));
    mover(c,v,eje('der','izq')||input.steer,eje('mas','menos')||input.throttle-input.brake,dt);
    red.tick(performance.now(),c);
    const hilos=trazar(ctx.net.id,c,red.otros);
    const cruzado=hilos.some((a,i)=>hilos.slice(i+1).some(b=>cruce(a,b)));
    const viento=v.fuerza<.1?t('Windstil','Calma'):v.rafaga?t('Windvlaag','Ráfaga'):t('Spelwind','Viento del juego');
    const lado=Math.abs(v.lado)<.1||v.fuerza<.1?'':v.lado<0?' ←':' →';
    const textos={strong:viento+lado+' · '+v.fuerza.toFixed(1)+' m/s',
      output:t('Lijn ','Hilo ')+c.hilo.toFixed(1)+' / '+tope+' m · '+t('Vliegers','Cometas')+' × '+hilos.length+(cruzado?t(' · Lijnen gekruist',' · Hilos cruzados'):''),
      div:t('Pijlen of stick · B om te stoppen','Flechas o palanca · B para salir')};
    for(const [s,valor] of Object.entries(textos))if(q(s).textContent!==valor)q(s).textContent=valor;
    const k=Math.min(w/390,h/340,1.25);
    manga(p,42*k,h*.55,k,v);
    for(const {pie,x,y,propia,larga} of hilos){
      const color=propia?'#d93032':'#0865a5',a=pie*w,b=h-26*k,u=x*w,z=b-y*(b-34*k);
      linea(p,a,b,u,z,'#fff6d8',4);linea(p,a,b,u,z,color,2);
      carrete(p,a,b,k,16);
      vela(p,u,z,Math.min(25*k,(h-z)/3.6),larga,color,v.lado*Math.min(1,v.fuerza/6));
    }
  }
  return {actualizar,cerrar,get cometa(){return c;}};
}

function linea(p,x,y,u,v,color,grosor){
  p.strokeStyle=color;p.lineWidth=grosor;p.beginPath();p.moveTo(x,y);p.lineTo(u,v);p.stroke();
}
function carrete(p,x,y,k,n){
  p.save();p.translate(x,y);p.scale(k,k);p.rotate(.28);
  p.fillStyle='#ffdc87';p.fillRect(-13,-12,26,24);
  for(let i=-10;i<=10;i+=n===24?3:5)linea(p,-13,i,13,i,'#b46431',1.5);
  for(const i of [-14,14])linea(p,i,-17,i,17,'#502f27',6);
  p.restore();
}
function manga(p,x,y,k,v){
  p.save();p.translate(x,y);p.scale(k,k);linea(p,0,0,0,80,'#3c3133',4);
  p.rotate(Math.PI/2-Math.atan(v.lado*v.fuerza));
  for(let i=0;i<5;i++){
    p.fillStyle=i%2?'#fff5db':'#cc392b';p.fillRect(7*i,i-9,7,18-i*2);
  }
  p.restore();
}
function vela(p,x,y,r,larga,color,viento){
  p.save();p.translate(x,y);p.scale(r,r);
  if(larga!==undefined){
    let a=0,b=1.2;
    for(let i=1;i<=(larga?6:3);i++){
      const u=Math.sin(i*1.35)*.19+viento*i*.2,v=b+.36;
      linea(p,a,b,u,v,'#253743',.05);linea(p,u-.16,v-.06,u+.16,v+.06,i%2?color:'#ffd45c',.14);
      a=u;b=v;
    }
  }
  const puntos=[[0,-1],[1,0],[0,1.2],[-1,0],[0,-1]];
  for(let i=0;i<4;i++){
    p.beginPath();p.moveTo(0,0);p.lineTo(...puntos[i]);p.lineTo(...puntos[i+1]);p.closePath();
    p.fillStyle=i%2?'#ffcd49':color;p.fill();p.lineWidth=.045;p.strokeStyle='#fff4d4';p.stroke();
  }
  p.restore();
}
