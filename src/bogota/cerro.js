import { avanzar, guardarPostal } from './monserrate.js';
import { paisaje } from './paisaje.js';

// La visita sigue siendo dueña de la pausa y de la salida a la isla.
export function excursion(ctx,panel,volver) {
  const {t,input,drive}=ctx;
  const reducido=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.createElement('section');
  root.className='cerro';
  root.innerHTML=`<style>
    .plaza-hud:has(.cerro)>:not(.cerro),#hud:has(.cerro) .drive-pad{display:none!important}
    .plaza-hud .cerro{position:fixed;inset:0;padding:0;border-radius:0;pointer-events:auto;background:#173a42}
    .cerro canvas{display:block;width:100%;height:100%}
    .cerro header,.cerro nav{position:absolute;left:50%;transform:translateX(-50%);background:#102e38ed;border-radius:14px;padding:10px;width:max-content;max-width:94%;text-align:center}
    .cerro header{top:max(12px,env(safe-area-inset-top));padding:10px 18px}
    .cerro small{color:#ffda8b;font-size:12px;letter-spacing:1px}
    .cerro nav{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;bottom:max(36px,env(safe-area-inset-bottom));width:min(94%,560px);max-height:34%;overflow:auto}
    .cerro button{padding:8px 11px;border:0;border-radius:9px;color:white;font:inherit;touch-action:manipulation}
    .cerro button[data-id=plaza]{background:#364d5d;color:white}
    .cerro button:focus{outline:2px solid #ffda8b;outline-offset:1px}
    @media(max-height:500px){.cerro nav{bottom:22px;padding:4px}.cerro header{padding:2px 8px;top:3px}}
  </style><canvas></canvas><header><small></small><div role="status" aria-live="polite" aria-atomic="true"></div><div class="avance"></div></header><nav></nav>`;
  const canvas=root.querySelector('canvas'), titulo=root.querySelector('div'), nav=root.querySelector('nav');
  const avance=root.querySelector('.avance');
  root.querySelector('small').textContent='MONSERRATE · '+t('MAQUETTE','MAQUETA');
  const rutas={cable:t('Kabelbaan','Teleférico'),riel:t('Kabeltrein','Funicular'),pie:t('Wandelpad','Sendero a pie')};
  const estado={vista:'base',ruta:null,x:0,sentido:1,noche:0};
  let marcha=false, giro=false, sucio=true;
  function boton(id,texto,fn) {
    const b=document.createElement('button');
    b.dataset.id=id;
    b.textContent=texto;
    b.onclick=()=>{
      if (!b.isConnected) return;
      fn(b);
      sucio=true;
    };
    nav.append(b);
  }
  function pantalla(vista) {
    drive.resetInput();
    marcha=false;
    estado.vista=vista;
    estado.noche=0;
    sucio=true;
    nav.replaceChildren();
    avance.textContent='';
    if (vista==='vista') {
      boton('noche',t('Stadslichten','Encender luces'),()=>estado.noche=1);
      boton('ocaso',t('Zonsondergang','Atardecer'),()=>estado.noche=0);
      boton('cumbre',t('Terug naar de top','Volver a la cumbre'),()=>pantalla('cumbre'));
    } else if (vista==='viaje') {
      // Solo los hitos se anuncian. El porcentaje sigue disponible para lectura manual.
      titulo.textContent='';
      const pie=estado.ruta==='pie';
      const etiqueta=()=>pie?(marcha?t('Rusten','Descansar'):t('Lopen','Caminar')):
        (marcha?t('Pauzeren','Pausar'):t('Doorgaan','Continuar'));
      marcha=!pie;
      boton('paso',etiqueta(),b=>{ marcha=!marcha; b.textContent=etiqueta(); });
      boton('regreso',t('Omkeren','Cambiar de sentido'),()=>{
        // Al invertir en el punto de partida no habrá un paso que active la llegada.
        if (estado.x===0 || estado.x===1) return pantalla(estado.x?'cumbre':'base');
        estado.sentido*=-1;
      });
    } else {
      const arriba=vista==='cumbre';
      estado.ruta=null;
      estado.x=arriba?1:0;
      titulo.textContent=arriba?t('Top · Heiligdom','Cumbre · Santuario'):t('Bergvoet · Kies je route','Pie del cerro · Elige cómo subir');
      if (arriba) {
        boton('vista',t('Uitzicht west','Mirador occidental'),()=>pantalla('vista'));
        boton('comida',t('Proeven','Probar la merienda'),()=>{
          estado.comida=true;
          titulo.textContent=t('Warme chocolademelk met kaasbrood','Chocolate con almojábana');
        });
        boton('postal',t('Ansichtkaart','Postal'),()=>{
          estado.postal=guardarPostal(ctx.inventory);
          titulo.textContent=estado.postal?t('Kaart in je album','Postal en tu álbum'):t('Opslaan mislukt','No se pudo guardar');
        });
      }
      for (const [ruta,nombre] of Object.entries(rutas)) boton(ruta,(arriba?'↓ ':'↑ ')+nombre,()=>{
        estado.ruta=ruta;
        estado.sentido=arriba?-1:1;
        pantalla('viaje');
      });
    }
    boton('plaza','← Plaza de Bolívar',volver);
    nav.firstElementChild.focus({preventScroll:true});
    actualizar(0);
  }
  function actualizar(dt) {
    if (Math.abs(input.steer)>.5 && !giro) {
      const opciones=[...nav.children], i=opciones.indexOf(document.activeElement);
      opciones[(i+Math.sign(input.steer)+opciones.length)%opciones.length].focus();
    }
    giro=Math.abs(input.steer)>.5;
    if (input.action && nav.contains(document.activeElement)) return document.activeElement.click();
    const {ruta,vista,sentido}=estado;
    if (vista==='viaje') {
      const pie=ruta==='pie', anterior=estado.x;
      const paso=input.throttle-input.brake || Number(marcha);
      if (pie || marcha) avanzar(estado,reducido.matches && !pie && dt>0?13:dt,paso);
      if ((estado.x===1 || estado.x===0) && anterior!==estado.x) return pantalla(estado.x?'cumbre':'base');
      sucio ||= anterior!==estado.x && !reducido.matches;
      const progreso=sentido>0?estado.x:1-estado.x;
      const descanso=pie && [1/3,2/3].some(u=>Math.abs(u-estado.x)<1/30);
      const texto=`${sentido>0?'↑':'↓'} ${rutas[ruta]} · ${Math.floor(progreso*100)} %`+
        (descanso?t(' · Rustpunt',' · Descanso'):pie?' · W / S':'');
      if (avance.textContent!==texto) avance.textContent=texto;
    } else if (vista==='vista') {
      if (!reducido.matches && estado.noche<1) {
        estado.noche=Math.min(1,estado.noche+dt/12);
        sucio=true;
      }
      const texto=t('Bogotá · West · ','Bogotá · Occidente · ')+(estado.noche===1?t('Nacht','Noche'):t('Zonsondergang','Atardecer'));
      if (titulo.textContent!==texto) titulo.textContent=texto;
    }
  }
  // Varias actualizaciones pueden compartir un solo cuadro de la pantalla.
  function dibujar() {
    if (sucio || canvas.width!==canvas.clientWidth || canvas.height!==canvas.clientHeight) {
      paisaje(canvas,estado);
      sucio=false;
    }
  }
  panel.append(root);
  pantalla('base');
  return {actualizar,dibujar,quitar:()=>root.remove()};
}
