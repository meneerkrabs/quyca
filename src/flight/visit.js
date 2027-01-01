import { avance, duracion } from './ruta.js';
import { ventana } from './ventana.js';
import { aparcar } from '../bogota/acceso.js';

export function abordar(ctx, plaza, guardar, volver, reanudar) {
  const {player,hud,t,drive,draw} = ctx;
  const anterior = player.busy;
  const panel = document.createElement('section');
  panel.className = 'vuelo';
  panel.innerHTML = `<style>
    #hud:has(.vuelo)>:not(.vuelo){display:none!important}
    .vuelo{position:fixed;inset:0;pointer-events:auto;background:radial-gradient(ellipse at 50% 32%,#fff5df,#adbac1 58%,#344b60 100%);display:flex;flex-direction:column;align-items:center;justify-content:space-evenly;gap:14px;padding:calc(10px + env(safe-area-inset-top)) 8px calc(38px + env(safe-area-inset-bottom));text-align:center}
    .vuelo header{color:#102d41;letter-spacing:.08em;font-weight:800}
    .vuelo canvas{width:min(79vw,51dvh,500px);min-height:0;border-radius:46% / 34%;box-shadow:0 0 0 5px #213549,0 0 0 9px #72808a,0 1px 0 14px #f4eddd,0 13px 22px 10px #304259a6;margin:13px 0}
    .vuelo footer{background:#102d41;color:white;padding:10px;border-radius:18px;max-width:100%;font-weight:600}
    .vuelo output{display:block;max-width:420px;padding:0 4px 8px}
    .vuelo button{font:inherit;border:0;border-radius:12px;padding:8px;min-height:44px;background:#ffcd62;color:#152f41;cursor:pointer}
    .vuelo button+button{background:#2b5165;color:white;margin-left:5px}
    .vuelo button:focus-visible{outline:2px solid white;outline-offset:2px}
  </style><header>ADZ → BOG · 12A</header><canvas width="500" height="600"></canvas><footer><output></output><button></button><button></button></footer>`;
  const pintar = ventana(panel.querySelector('canvas'));
  const [accion,regreso] = panel.querySelectorAll('button');
  if (ctx.menuViaje) {
    const menu=document.createElement('button');
    menu.textContent=t('Menu','Menú');
    menu.onclick=()=>ctx.menuViaje();
    panel.querySelector('footer').append(menu);
  }
  const voz = panel.querySelector('output');
  const textos = {
    abordaje:t('Welkom aan boord. Maak je gordel vast.','¡Bienvenidos a bordo! Abróchense el cinturón.'),
    despegue:t('We stijgen op in San Andrés.','Despegamos de San Andrés.'),
    nubes:t('We vliegen door de wolken.','Estamos atravesando las nubes.'),
    espera:t('We vliegen een wachtlus voor de landing.','Damos otra vuelta mientras nos autorizan a aterrizar.'),
    aterrizaje:t('Landing in Bogotá. Daarna naar de maquette van de Plaza de Bolívar.','Aterrizamos en Bogotá. Luego iremos a la maqueta de la Plaza de Bolívar.'),
  };
  let fase, tiempo, reloj=0, abrir, reintento;
  const vuelo = {update,salir,get fase(){return fase;},get listo(){return !!abrir;}};
  function montar() {
    ctx.vuelo=vuelo;
    player.busy='vuelo';
    ctx.draw=()=>ctx.renderer.info.reset();
    hud.append(panel);
    drive.resetInput();
    accion.focus({preventScroll:true});
  }
  function desmontar() {
    panel.remove();
    ctx.draw=draw;
    player.busy=anterior;
    ctx.vuelo=null;
    drive.resetInput();
  }
  function salir() {
    if (ctx.vuelo!==vuelo) return;
    if (!guardar('')) {
      fallo(t('Annuleren niet opgeslagen. Maak ruimte vrij en probeer opnieuw.',
        'No se pudo guardar la cancelación. Libera espacio y vuelve a intentarlo.'),salir);
      return;
    }
    desmontar();
    volver();
  }
  function fallo(mensaje, fn) {
    voz.textContent=mensaje;
    accion.textContent=t('Opnieuw','Reintentar');
    reintento=fn;
  }
  async function cargar() {
    try {
      const destino=await plaza.preparar();
      if (ctx.vuelo===vuelo && reintento!==salir) abrir=destino;
    } catch {
      if (ctx.vuelo===vuelo && reintento!==salir)
        fallo(t('Bogotá laden mislukt.','No se pudo cargar Bogotá.'),()=>iniciar('nubes'));
    }
  }
  function llegar() {
    if (!plaza.disponible(vuelo)) return salir();
    desmontar();
    let confirmado=false;
    try {
      abrir(()=>{ if (confirmado) volver(); });
    } catch {
      montar();
      fallo(t('De maquette opent niet.','No se pudo abrir la maqueta.'),llegar);
      return;
    }
    // La primera actualización de la plaza ya funcionó. Si falla el guardado,
    // volver al asiento antes de dibujar o entregar el control al jugador.
    confirmado=guardar('bogota');
    if (!confirmado) {
      ctx.plaza.salir();
      montar();
      fallo(t('Opslaan mislukt.','No se pudo guardar la llegada.'),llegar);
    }
  }
  function iniciar(nombre) {
    fase=nombre;
    tiempo=0;
    voz.textContent=textos[fase];
    accion.textContent=t('Overslaan','Saltar');
    pintar(fase,0,reloj);
    if (fase==='nubes') cargar();
  }
  function avanzar() {
    const siguiente=avance(fase,tiempo,!!abrir);
    if (siguiente==='llegada') return llegar();
    if (siguiente!==fase || tiempo>=duracion[fase]) iniciar(siguiente);
    else pintar(fase,tiempo/duracion[fase],reloj);
  }
  function pulsar() {
    if (ctx.vuelo!==vuelo || !plaza.disponible(vuelo)) return salir();
    if (reintento) {
      const fn=reintento;
      reintento=null;
      return fn();
    }
    tiempo=duracion[fase];
    avanzar();
  }
  function update(dt) {
    if (ctx.input.enter || (reintento!==salir && !plaza.disponible(vuelo))) return salir();
    if (ctx.input.action) return pulsar();
    if (reintento) return;
    tiempo+=dt;
    if (fase!=='abordaje') reloj+=dt;
    avanzar();
  }
  accion.onclick=pulsar;
  regreso.textContent=t('Terug naar San Andrés','Volver a San Andrés');
  regreso.onclick=salir;
  aparcar(ctx);
  montar();
  iniciar(reanudar?'nubes':'abordaje');
}
