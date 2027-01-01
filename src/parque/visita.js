import { conPlazo, enRed } from '../bogota/acceso.js';
import { maqueta } from './modelos.js';
import { centros, cerca, formas, inicio, paso } from './suelo.js';

// La visita ocupa el mismo turno local que la Plaza. La isla queda aparcada.
export function preparar(ctx,plaza,puedeCable) {
  const {t,renderer,player,drive}=ctx;
  const {scene,camera,enfocar}=maqueta();
  return function entrar(volver) {
    const p=inicio(), dibujo=ctx.draw, anterior=player.busy;
    const panel=document.createElement('section');
    panel.className='parque';
    panel.innerHTML=`<style>
      #hud:has(.parque)>:not(.drive-pad,.parque),#hud:has(.parque) .drive-extra{display:none!important}
      .parque{position:absolute;inset:calc(10px + env(safe-area-inset-top)) 10px auto;text-align:center;color:white;font:600 14px/1.35 system-ui}
      .parque header,.parque output,.parque dialog{background:#12333bf5;color:white;border:0;border-radius:15px;padding:8px 14px}
      .parque header{display:inline-block;font-size:17px}
      .parque a{display:block;color:white;font:12px system-ui;pointer-events:auto}
      .parque button{min-height:44px;background:#154f45;color:white;font:inherit;border:0;border-radius:12px;padding:6px 12px;margin:3px;cursor:pointer}
      .parque button:focus-visible{outline:3px solid white;box-shadow:0 0 0 5px #16343f}
      .parque button:first-child{background:#ffcb60;color:#18323a}
      .parque button:disabled{background:#455762;color:#eee;cursor:default}
      .parque output{display:block;margin:auto;width:fit-content}
      .parque dialog{pointer-events:auto;width:min(330px,84vw);max-height:80vh;font:inherit}
      .parque dialog::backdrop{background:#10232b99}
      .parque dialog button{display:block;width:100%;margin:7px auto}
      .parque dialog h2{margin:8px}
      @media(max-height:500px){.parque{inset:4px 4px auto;display:flex;justify-content:center;align-items:start;gap:4px}.parque header{font-size:13px}.parque output{margin:0}}
    </style><header>Parque Jaime Duque<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · ODbL</a></header>
    <nav><button>${t('Bestemmingen','Destinos')} · F</button><button>${t('Rondkijken','Recorrer')}</button><button>${t('Terug','Volver')}</button></nav>
    <output></output><dialog aria-labelledby="parque-titulo"><h2 id="parque-titulo"></h2><div></div><p role="status"></p><button>${t('Sluiten','Cerrar')}</button></dialog>`;
    const [viajar,ver,salir]=panel.querySelectorAll('nav button');
    const dialog=panel.querySelector('dialog'), lista=dialog.querySelector('div'), aviso=dialog.querySelector('p');
    const voz=panel.querySelector('output');
    const visita={p,camera,update,salir:atras};
    let turno=0,cargando=false,origen=viajar;
    const activo=()=>ctx.plaza===visita;
    function montar() {
      ctx.hud.append(panel);ctx.plaza=visita;player.busy='parque';
      ctx.draw=()=>{renderer.info.reset();renderer.render(scene,camera);};
      drive.resetInput();viajar.focus({preventScroll:true});update(0);
    }
    function quitar() {
      turno++;dialog.close();panel.remove();ctx.plaza=null;player.busy=anterior;ctx.draw=dibujo;
      drive.resetInput();
    }
    function fin() { if(activo()) {quitar();volver();} }
    function atras() {
      if(!activo()) return;
      if(!dialog.open) return fin();
      turno++;cargando=false;dialog.close();drive.resetInput();origen.focus({preventScroll:true});
    }
    function boton(nombre,fn) {
      const b=document.createElement('button');b.textContent=nombre;lista.append(b);
      b.onclick=()=>{if(activo() && dialog.open && lista.contains(b) && !cargando) return fn(b);};
      return b;
    }
    const disponible=cable=>plaza.disponible(null,visita) && (!cable || puedeCable(visita));
    async function ir(b,cable) {
      if(!disponible(cable)) return;
      let ticket=++turno;
      cargando=true;aviso.textContent=t('Laden…','Cargando…');
      try {
        const abrir=cable ? (await conPlazo(import('../cable/visita.js'))).abrir : await plaza.preparar();
        if(ticket!==turno || !activo()) return;
        if(!disponible(cable)) throw Error('Destino no disponible');
        quitar();
        try {
          if(cable) abrir(ctx,volver); else abrir(volver);
        } catch(error) {
          ticket=turno;montar();dialog.showModal();throw error;
        }
      } catch(error) {
        if(ticket!==turno || !activo() || !dialog.open || !lista.contains(b)) return;
        console.warn(error);aviso.textContent=t('Reis mislukt. Probeer opnieuw.','No se pudo viajar. Intenta de nuevo.');
        b.focus();
      } finally { if(ticket===turno) cargando=false; }
    }
    function abrirLista(control) {
      if(!activo() || dialog.open) return;
      origen=control;lista.replaceChildren();aviso.textContent='';
      dialog.querySelector('h2').textContent=control===viajar?t('Bestemmingen','Destinos'):t('Park verkennen','Recorrer el parque');
      if(control===viajar) {
        const isla=()=>boton('San Andrés',fin);
        if(cerca(p)==='San Andrés') isla();
        boton('Bogotá · Plaza de Bolívar',b=>ir(b,false)).disabled=!disponible(false);
        const cable=boton('Bogotá · TransMiCable',b=>ir(b,true));
        cable.disabled=!disponible(true);
        if(cable.disabled) aviso.textContent=t('TransMiCable: stap eerst uit op het eiland.','TransMiCable: baja primero del vehículo en la isla.');
        if(cerca(p)!=='San Andrés') isla();
      } else {
        const mirar=(nombre,x,z)=>boton(nombre,()=>{Object.assign(p,{x,z,yaw:Math.PI});atras();update(0);});
        mirar('Gran Mapa de Colombia',inicio().x,inicio().z);
        mirar('Taj Mahal',centros.taj[0],centros.taj[1]+22);
        mirar('Castillo Medieval',centros.castillo[0],9);
        mirar(t('Monorail · model','Monorriel · maqueta'),(formas.riel[8][0]+formas.riel[9][0])/2,-23);
      }
      drive.resetInput();dialog.showModal();
    }
    function update(dt) {
      if(enRed(ctx)) return fin();
      if(ctx.input.enter) return atras();
      if(!dialog.open && ctx.input.action) return abrirLista(viajar);
      const {x,z}=p;
      if(!dialog.open) paso(p,ctx.input,dt);
      enfocar(p,ctx.camera.aspect,Math.hypot(p.x-x,p.z-z));
      const punto=cerca(p);
      const msg=punto ? punto+' · '+t('Bestemmingen','Destinos')+' · F' :
        Math.abs(p.x)<11 && Math.abs(p.z)<8 ? t('Loop naar een stip · WASD / pijlen','Camina hasta un punto · WASD / flechas') :
        t('Terug naar de kaart via Park verkennen','Vuelve al mapa con Recorrer');
      if(voz.textContent!==msg) voz.textContent=msg;
    }
    viajar.onclick=()=>abrirLista(viajar);ver.onclick=()=>abrirLista(ver);salir.onclick=fin;
    dialog.querySelector('button').onclick=atras;dialog.oncancel=e=>e.preventDefault();
    try {montar();} catch(error) {fin();throw error;}
  };
}
