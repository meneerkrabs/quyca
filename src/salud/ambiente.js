import { campo } from '../noche.js';
import * as T from 'three';

// Un solo cartel transparente con prueba de profundidad, sin luces dinámicas.
function farol(scene) {
  const lienzo=document.createElement('canvas');
  lienzo.width=lienzo.height=256;
  const g=lienzo.getContext('2d'), mapa=new T.CanvasTexture(lienzo);
  mapa.colorSpace=T.SRGBColorSpace;
  mapa.generateMipmaps=false;
  mapa.minFilter=T.LinearFilter;
  const luz=new T.Sprite(new T.SpriteMaterial({map:mapa,depthWrite:false}));
  luz.scale.setScalar(2.8);
  luz.visible=false;
  scene.add(luz);
  const halo=g.createRadialGradient(128,128,3,128,128,125);
  halo.addColorStop(0,'#fff5be');
  halo.addColorStop(.25,'#ffbe4555');
  halo.addColorStop(1,'#ffb24300');
  let ultimo=-1;
  function pintar(t) {
    if (ultimo===Math.floor(t*12)) return;
    ultimo=Math.floor(t*12);
    g.clearRect(0,0,256,256);
    g.fillStyle=halo;
    g.fillRect(0,0,256,256);
    g.fillStyle='#243240';
    g.fillRect(110,110,36,6);
    g.fillRect(115,116,26,24);
    g.fillStyle='#fff6b5';
    g.fillRect(118,116,20,20);
    for(let i=0;i<28;i++) {
      const x=128+Math.cos(i*4+t*1.8)*(28+i*2.7), y=140+Math.sin(i*7+t*2.3)*(30+i*2);
      g.fillStyle='#ffecaa'; g.fillRect(x,y,4,2);
      g.fillStyle='#301e13'; g.fillRect(x+1,y+1,2,4);
    }
    mapa.needsUpdate=true;
  }
  return { luz,pintar, quitar(){luz.removeFromParent(); luz.material.dispose(); mapa.dispose();} };
}

function sonido() {
  let audio, tono;
  function iniciar() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    if(audio.state==='suspended') audio.resume().catch(()=>{});
  }
  function parar() { tono?.stop(); tono=null; }
  function zumbar(volumen,lado) {
    if (!volumen || audio?.state!=='running' || tono) return;
    const t=audio.currentTime, ganancia=audio.createGain(), pan=audio.createStereoPanner();
    const osc=tono=audio.createOscillator();
    osc.frequency.setValueAtTime(465,t).linearRampToValueAtTime(501,t+.6).linearRampToValueAtTime(459,t+1.5);
    pan.pan.setValueAtTime(lado*.8,t).linearRampToValueAtTime(lado*.32,t+1.5);
    ganancia.gain.setValueAtTime(0,t).linearRampToValueAtTime(volumen*.00032,t+.48).linearRampToValueAtTime(0,t+1.5);
    osc.connect(ganancia).connect(pan).connect(audio.destination);
    osc.onended=()=>{ osc.disconnect(); ganancia.disconnect(); pan.disconnect(); if(tono===osc) tono=null; };
    osc.start(); osc.stop(t+1.5);
  }
  return { iniciar, parar, zumbar, quitar(){parar(); audio?.close();} };
}

export function ambiente(ctx) {
  const { hud, player:p, t }=ctx;
  const quieto=matchMedia('(prefers-reduced-motion: reduce)');
  const audio=sonido();
  function iniciar() { if (activo && volumen) audio.iniciar(); }
  addEventListener('pointerdown',iniciar);
  addEventListener('keydown',iniciar);
  function capa(css) {
    const el=document.createElement('div');
    el.style.cssText='position:absolute;pointer-events:none;'+css;
    el.hidden=true; hud.prepend(el); return el;
  }
  const velo=capa('inset:0;background:radial-gradient(ellipse,transparent 38%,#da69345e);backdrop-filter:blur(.9px)'),
    red=capa('inset:0;background:repeating-linear-gradient(45deg,#caf8ff55 0 1px,transparent 1px 9px),repeating-linear-gradient(-45deg,#caf8ff55 0 1px,transparent 1px 9px);mask-image:radial-gradient(ellipse,transparent 37%,black 85%);box-shadow:inset 0 0 70px #b5eaf7'),
    aviso=capa('top:var(--acciones,90px);left:50%;transform:translateX(-50%);width:max-content;max-width:80%;padding:7px 12px;border-radius:12px;background:#112d3bea;color:#ffe6a6;font-size:14px;text-align:center'),
    insectos=Array.from({length:5},()=>capa(`width:15px;height:14px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 15'%3E%3Cpath fill='%23fff4c1' d='M8 8Q-4 3 3 2Q6 2 8 8Q12 0 15 3Q17 6 8 8'/%3E%3Cpath stroke='%2326170f' stroke-width='1.6' fill='none' d='M7 4L10 13M4 12L8 7L14 10'/%3E%3C/svg%3E") center/contain no-repeat`));
  let lampara, activo=false, volumen=0, tiempo=0, proximo=3, lado=1, texto='';
  function mostrar(dt,a,noche,febril,picadura,cubierto) {
    if(noche && !activo) { tiempo=0; proximo=3; lado=1; }
    activo=noche; volumen=a.volumen;
    velo.hidden=!febril || p.mode!=='voet' || ctx.paused;
    red.hidden=!cubierto;
    if(lampara) lampara.luz.visible=false;
    if(!activo || !volumen || cubierto) audio.parar();
    if(activo) {
      tiempo+=dt;
      if(tiempo>=proximo) {
        if(proximo>3) lado=-lado;
        proximo=tiempo+23;
        if(!cubierto) audio.zumbar(volumen,lado);
      }
      const puerta=ctx.lugares?.calle().find(l=>l.frente && l.d<15 && l.puerta);
      if(puerta) {
        const {x:cx,z:cz,yaw,ancho}=puerta.frente;
        const borde=ancho/2-.35;
        const x=cx+borde*Math.cos(yaw), z=cz-borde*Math.sin(yaw);
        lampara ??= farol(ctx.scene);
        lampara.luz.position.set(x-ctx.origen.x,ctx.world.space.ground(cx,cz)+2.55,z-ctx.origen.z);
        const pos=lampara.luz.position;
        lampara.luz.visible=!campo(ctx.clock).faroles.value.some(f=>f.w && (f.x-pos.x)**2+(f.z-pos.z)**2<16);
        lampara.pintar(quieto.matches?0:tiempo);
      }
    }
    const cerca=activo && !cubierto && (tiempo<5 || proximo-tiempo>19);
    const enjambre=cerca || (activo && !cubierto && tiempo%23<6);
    insectos.forEach((el,i)=>{
      el.hidden=!enjambre;
      if(!enjambre) return;
      const u=quieto.matches?0:tiempo;
      el.style.left=`${50+lado*(19+5*Math.sin(u*2+i*4)+i*2)}%`;
      el.style.top=`${31+i*4+6*Math.cos(u*2.5+i*7)}%`;
      el.style.transform=`rotate(${Math.cos(u+i)*42}deg) scale(${.52+i*.13})`;
    });
    const msg=ctx.paused?'':febril?t('Koorts · Menu › Muggen › Gezondheidspost','Fiebre · Menú › Zancudos › Puesto de salud'):
      cubierto?t('Onder de klamboe','Bajo el toldillo'):picadura?t('Muggenbeet','Picadura de zancudo'):
      cerca?t('Muggen','Zancudos')+(lado>0?' ↗':' ↖'):'';
    if(msg!==texto) { aviso.textContent=texto=msg; aviso.hidden=!msg; }
  }
  function quitar() {
    removeEventListener('pointerdown',iniciar); removeEventListener('keydown',iniciar);
    audio.quitar(); lampara?.quitar();
    for(const el of [velo,red,aviso,...insectos]) el.remove();
  }
  return {mostrar,quitar};
}
