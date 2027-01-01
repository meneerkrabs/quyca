import { nombres, paisaje } from './paisaje.js';
import { duracion } from './linea.js';

export function abrir(ctx,volver) {
  const {linea:l,t,player,drive,net,peers}=ctx;
  const panel=document.createElement('dialog');
  panel.className='cable'; panel.ariaLabel='TransMiCable';
  panel.innerHTML=`<style>
    dialog.cable{width:100%;height:100%;max-width:none;max-height:none;border:0;padding:0;background:#30515a;color:white;font:600 16px/1.35 system-ui;text-align:center}
    .cable canvas{position:absolute;inset:0;width:100%;height:100%}
    .cable header,.cable footer{position:absolute;left:50%;transform:translateX(-50%);width:min(94%,560px);box-sizing:border-box;padding:12px;background:#102e39f2;border-radius:18px}
    .cable header{top:calc(12px + env(safe-area-inset-top));font-size:21px}
    .cable small{display:block;color:#ffce72;font:700 13px/1.6 system-ui;letter-spacing:1px}
    .cable footer{bottom:calc(12px + env(safe-area-inset-bottom));max-height:40%;overflow:auto}
    .cable button{padding:10px 15px;min-height:44px;margin:4px;border:0;border-radius:12px;font:inherit;color:white;background:#236859;cursor:pointer}
    .cable button:first-of-type{background:#ffca66;color:#153643}
    .cable button:focus-visible{outline:3px solid white}
    .cable output{display:block;padding:3px;overflow-wrap:anywhere}
    .cable progress{accent-color:#ffc657;width:90%}
    @media(max-height:500px){.cable header{top:0;padding:2px;font-size:16px}.cable footer{bottom:0;padding:3px;font-size:14px}.cable button{padding:4px}}
  </style><canvas></canvas><header><small>Ciudad Bolívar · TransMiCable</small><span></span><progress max="${duracion}"></progress></header><footer><output></output><div></div></footer>`;
  const dibujar=paisaje(panel.querySelector('canvas')), titulo=panel.querySelector('span');
  const barra=panel.querySelector('progress'), texto=panel.querySelector('output'), botones=panel.querySelector('div');
  const quieto=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paseo=false,barrio=false,frase='',clave='',tiempo=0;
  const anterior=player.busy;
  function salir() {
    if(ctx.cable?.salir!==salir || !l.bajar()) return;
    panel.close(); panel.remove(); ctx.cable=null; player.busy=anterior;
    drive.resetInput(); volver();
  }
  function boton(label,fn) {
    const b=document.createElement('button'); b.textContent=label;
    b.accion=fn;
    b.onclick=()=>{fn(); if(panel.open) update(0);}; botones.append(b);
  }
  function update(dt) {
    const a=l.anden,v=l.viaje;
    tiempo+=dt;
    dibujar(a,quieto && v?.ms ? {...v,ms:1}:v,quieto?0:tiempo,barrio);
    barra.hidden=!v?.ms; barra.value=v?.ms||0;
    const nueva=[a,v?.cab,v?.ids.join(),!!v?.ms,l.pendiente,l.aviso,paseo,barrio,frase].join('|');
    if(clave===nueva) return;
    const accion=botones.contains(document.activeElement) && document.activeElement.accion;
    clave=nueva; botones.replaceChildren();
    titulo.textContent=v ? nombres[a]+' → '+nombres[v.b] : paseo ? nombres[a] : 'Portal Tunal';
    if(!paseo) {
      texto.textContent=t('Vanaf TransMilenio te voet naar het perron. De bus is nog niet speelbaar.', 'Pasaje peatonal desde TransMilenio. El bus aún no está disponible.');
      boton(t('Naar het perron','Caminar al andén'),()=>{paseo=true;});
    } else if(barrio) {
      texto.textContent=frase || t('Bij de buurtwinkel','Junto a la tienda del barrio');
      boton(t('Winkel','Tienda'),()=>{frase=t('Rosa: De broodjes zijn net uit de oven!','Rosa: ¡Acaba de salir el pan!');});
      boton(t('Veld','Cancha'),()=>{frase=t('Dani: Doe je mee aan de volgende wedstrijd?','Dani: ¿Te apuntas al próximo partido?');});
      boton(t('Terug naar perron','Volver al andén'),()=>{barrio=false;frase='';});
    } else if(v) {
      texto.textContent=v.ids.map(id=>id===net.id?t('Jij','Tú'):peers.get(id)?.name||t('Reiziger','Pasajero')).join(' + ')+' · '+v.ids.length+'/2';
      if(!v.ms) {
        if(v.ids[0]===net.id) boton(t('Vertrekken','Partir'),l.partir);
        else texto.textContent+=t(' · Wacht op vertrek',' · Esperando la salida');
        boton(t('Uitstappen','Bajar'),l.bajar);
      }
    } else if(l.pendiente) texto.textContent=t('Plaats aanvragen…','Solicitando cupo…');
    else {
      texto.textContent=l.aviso==='perdida'?t('Verbinding verbroken. Terug op het perron.','Se perdió la conexión. Volviste al andén.'):
        l.aviso==='llena'?t('Geen plek. Probeer straks opnieuw.','Sin cupo. Intenta de nuevo en un momento.'):
        t('Stap samen in en wacht op elkaar voor vertrek.','Suban juntos y espérense antes de partir.');
      if(a===3) boton(t('Buurt bezoeken','Visitar el barrio'),()=>{barrio=true;});
      for(const b of [a+1,a-1]) if(nombres[b]) boton(t('Instappen','Subir')+' · '+nombres[b],()=>l.subir(b));
    }
    if(!v && !barrio) boton(t('Terug naar het eiland','Volver a la isla'),salir);
    // Al cambiar la lista de pasajeros, Enter debe conservar su significado.
    const anterior=[...botones.children].find(b=>b.accion===accion);
    (anterior||botones.firstChild||panel).focus({preventScroll:true});
  }
  panel.oncancel=e=>{e.preventDefault();salir();};
  document.body.append(panel);
  try {
    ctx.cable={salir,update};player.busy='cable';player.speed=0;
    drive.resetInput();l.reiniciar();panel.showModal();update(0);
  } catch(error) {salir();throw error;}
}
