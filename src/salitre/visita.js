import {rutas,siguiente,operar} from './tiquete.js';
import {grupo} from './grupo.js';
import {verificar} from './acta.js';
import {paisaje} from './paisaje.js';
import {taller} from './taller.js';

const hora=m=>[Math.floor(m/60)%24,m%60].map(n=>String(n).padStart(2,'0')).join(':');
const pesos=n=>'$'+n.toLocaleString('es-CO');
export function abrir(ctx,volver,estado) {
  const {t,player,inventory,drive}=ctx, anterior=player.busy;
  const panel=document.createElement('dialog');
  panel.className='salitre';panel.ariaLabel='Salitre';
  panel.innerHTML=`<style>
    dialog.salitre{width:100%;height:100%;max-width:none;max-height:none;background:#173943;color:#fff4dc;border:none;padding:0;text-align:center;font:600 16px/1.45 system-ui}
    .salitre canvas{position:absolute;inset:0;width:100%;height:100%}
    .salitre header,.salitre footer{position:absolute;left:50%;transform:translateX(-50%);width:min(94%,610px);box-sizing:border-box;padding:14px;border-radius:16px;background:#102e39f5}
    .salitre header{top:calc(12px + env(safe-area-inset-top));font-size:21px}
    .salitre footer{bottom:calc(12px + env(safe-area-inset-bottom));max-height:42%;overflow:auto}
    .salitre small,.salitre output{display:block;color:#ffcf77;font-size:14px;letter-spacing:.3px}
    .salitre button{font:inherit;border:none;border-radius:10px;padding:9px 13px;margin:6px 3px 0;min-height:44px;background:#24665e;color:white;cursor:pointer}
    .salitre button:first-of-type{background:#ffcb67;color:#163943}
    .salitre:has(.cometas) button{padding:8px;font-size:15px;background:#24665e;color:white}
    .salitre:has(.cometas) button[aria-pressed=true]{background:#ffcb67;color:#163943}
    .salitre button:disabled{opacity:.55}
    .salitre button:focus-visible{outline:2px solid white}
    @media(max-height:520px){.salitre header,.salitre footer{padding:4px;font-size:14px}.salitre header{top:2px}.salitre footer{bottom:2px}}
  </style><canvas></canvas><header><small></small><strong></strong><output></output></header><footer><div></div><nav></nav></footer>`;
  const q=s=>panel.querySelector(s), botones=q('nav'), dibujo=paisaje(q('canvas'));
  const quieto=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let anden=false,paso=-1,g,error='',clave='',ultimo=performance.now();
  let actividad;
  function caminar(){
    actividad.cerrar();actividad=null;clave='';update();
  }
  let consulta=0, preparando=false, revisando=false;
  let verificada=null,renuncia=null,reembolso=0;
  const inicial=estado().pasaje;
  if(inicial?.estado==='confirmado'){
    verificar(inicial.prueba,inicial.prueba.acta).then(ok=>{
      if(ok)verificada=inicial;
      else error=t('Ongeldig aankomstbewijs','Acta de llegada no válida');
    });
  }
  const pendiente=()=> (!g||g.pausa)&&estado().pasaje?.estado==='abordo'&&estado().pasaje.prueba;
  const desconectar=ctx.bus.on('net:msg',async m=>{
    if(m.type!=='salitre:acta')return g?.recibir(m);
    const p=pendiente();
    if(!p||revisando||!ctx.peers.has(m.from)||m.data?.marca!==p.grupo[0])return;
    revisando=true;
    try{
      const {acta}=m.data;
      if(await verificar(p,acta)&&panel.open&&pendiente()===p){
        if(inventory.change(s=>s.pasaje?.prueba===p&&operar(s,'confirmar',{...p,acta}),'Llegada')){
          g=null;verificada=estado().pasaje;renuncia=null;error='';
        }else error=t('Opslaan mislukt','No se pudo guardar');
      }
    } finally {revisando=false;}
  });
  function salir(){
    if(ctx.salitre?.salir!==salir)return;
    if(actividad)return caminar();
    g?.salir();desconectar();panel.close();panel.remove();ctx.salitre=null;
    player.busy=anterior;drive.resetInput();volver();
  }
  function accion(a){
    if(!inventory.change(s=>operar(s,a),'Pasaje')) {
      error=a==='comprar'&&inventory.cash<rutas[estado().terminal].cop ? t('Onvoldoende saldo','Saldo insuficiente') : t('Opslaan mislukt','No se pudo guardar');
      return;
    }
    anden=false;
    if(a==='subir')reunir();
    if(a==='llegar')g=null;
  }
  function devolver(p){
    // La verificación puede haber terminado mientras se mostraba la pregunta.
    if(renuncia!==p||pendiente()!==p.prueba)return;
    if(!inventory.change(s=>s.pasaje===p&&operar(s,'renunciar',p.id),t('Teruggave','Reembolso'))){
      error=t('Opslaan mislukt','No se pudo guardar');return;
    }
    g=null;renuncia=null;reembolso=p.pagado;consulta=0;
  }
  async function reunir(){
    if(preparando)return;
    const {terminal,pasaje}=estado();
    if(pasaje?.estado!=='abordo'||pasaje.prueba)return;
    preparando=true;
    try{
      const nuevo=await grupo(ctx,terminal+':'+pasaje.salida,rutas[terminal].minutos,prueba=>
        inventory.change(s=>s.pasaje?.id===pasaje.id&&operar(s,'confirmar',prueba),'Llegada'));
      if(!panel.open||estado().pasaje!==pasaje)return;
      g=nuevo;ultimo=performance.now();consulta=0;
    }finally{preparando=false;}
  }
  function boton(label,fn){
    const b=document.createElement('button');b.textContent=label;
    b.onclick=()=>{
      if(!panel.open||!b.isConnected)return;
      error='';fn();if(panel.open)update();
    };
    botones.append(b);
  }
  function update(dt=0){
    const now=performance.now();g?.tick((now-ultimo)/1000);ultimo=now;
    const solicitud=pendiente();
    if(solicitud&&now>=consulta&&ctx.peers.size){
      consulta=now+1200;ctx.net.send('salitre:consulta',solicitud.grupo[0]);
    }
    const {terminal,pasaje:p,minutoBus,cash}=estado();
    const r=rutas[terminal], destino=rutas[r.destino].nombre, salida=p?.salida??siguiente(terminal,minutoBus);
    const llegada=g?.fin||(!g&&p?.estado==='confirmado'&&verificada===p);
    const buscando=!!solicitud;
    const vista=paso>=0?'pie':g||llegada?'viaje':anden?'anden':'sala';
    dibujo(vista,destino,terminal==='salitre',paso,quieto?0:g?.avance||0);
    if(actividad)return actividad.actualizar(dt);
    const minutos=llegada?r.minutos:Math.floor(g?.avance||0);
    const tramo=Math.min(4,Math.floor(minutos*5/r.minutos));
    const actual=[vista,terminal,p?.estado,salida,paso,error,buscando,renuncia?.id,reembolso,g?.pausa,g?.fin,g?.fallo,g?.puedePartir,g?.ids.length,!!g?.avance,g?.votos,g?.vote,g?.listos,tramo].join('|');
    const resumen=g||llegada?`${hora(salida+minutos)} · ${minutos}/${r.minutos} min`:
      paso>=0?`${paso}/5`: `${t('Vertrek','Salida')} ${hora(salida)} · ≈ ${r.minutos} min · ${pesos(p?.pagado??r.cop)} COP`;
    if(q('output').textContent!==resumen)q('output').textContent=resumen;
    if(actual===clave)return;
    clave=actual;
    q('small').textContent=t('Simulatie · werkdag ','Simulación · día hábil ')+(1+Math.floor((paso>=0?minutoBus:salida)/1440))+' / Loma de Niebla';
    const foco=botones.contains(document.activeElement)?document.activeElement.textContent:'';
    botones.replaceChildren();
    q('strong').textContent=paso>=0?'Villa de Leyva · Plaza Mayor':r.nombre+' → '+destino;
    let frase='';
    if(paso>=0){
      frase=paso===5?'Plaza Mayor':t('Te voet over de keien','A pie por el empedrado');
      if(paso<5)boton(t('Verder','Avanzar'),()=>paso++);
      if(paso===5&&terminal==='villa'&&!p&&!g)boton(t('Vliegerwerkplaats','Taller de cometas'),()=>actividad=taller(ctx,panel,caminar));
      boton(t('Terug naar terminal','Volver a la terminal'),()=>paso=-1);
    } else if(llegada){
      frase=t('Aangekomen','Llegamos')+' · '+destino;
      boton(t('Uitstappen','Bajar'),()=>accion('llegar'));
    } else if(reembolso){
      frase=t('Ticket geannuleerd. Teruggekregen: ','Tiquete anulado. Recibiste ')+pesos(reembolso)+' COP · Saldo '+pesos(cash);
      boton(t('Naar het loket','Ir a la taquilla'),()=>{reembolso=0;});
    } else if(buscando&&renuncia===p){
      frase=t(`Ticket definitief annuleren? Je blijft in ${r.nombre} en krijgt ${pesos(p.pagado)} COP terug.`,
        `¿Anular el tiquete definitivamente? Te quedas en ${r.nombre} y recuperas ${pesos(p.pagado)} COP.`);
      boton(t('Annulering bevestigen','Confirmar renuncia'),()=>devolver(p));
      // Separar la confirmación del toque inicial y dejar el foco en la opción segura.
      botones.append(document.createElement('br'));
      boton(t('Blijven wachten','Seguir esperando'),()=>{renuncia=null;});
      botones.append(document.createElement('br'));
    } else if(buscando){
      frase=t('Ticket bewaard. Wacht op bevestiging van de groep.','Tiquete guardado. Esperando la confirmación del grupo.');
      // Repetir la consulta no cancela una verificación en curso ni abre otro bus.
      boton(t('Opnieuw zoeken','Buscar de nuevo'),()=>{consulta=0;});
      boton(t('Reis annuleren','Renunciar al viaje'),()=>{renuncia=p;});
    } else if(!g&&p?.estado==='confirmado'){
      frase=t('Groepsbesluit controleren…','Comprobando la llegada del grupo…');
    } else if(g){
      if(g.pausa){
        frase=t('Groep gewijzigd. Rit gepauzeerd, ticket bewaard.','Grupo interrumpido. Viaje en pausa, tiquete guardado.');
        boton(t('Opnieuw verzamelen','Reunir de nuevo'),reunir);
      } else if(g.fallo){
        frase=t('Aankomst niet opgeslagen','No se pudo guardar la llegada');
        boton(t('Opnieuw proberen','Reintentar'),g.reintentar);
      } else if(!g.avance){
        frase=t('Wacht op je reisgenoten. Ingestapt: ','Espera a tus compañeros. A bordo: ')+`${g.listos}/${g.ids.length}`;
        if(g.puedePartir)boton(t('Vertrekken','Partir'),g.partir);
      } else {
        const escenas=[t('File','Trancón'),t('Tolhuis','Peaje'),'¡Almojábanas, tintico!',t('Eetpauze','Parada para comer'),t('Kou op de hoogvlakte','Frío del altiplano')];
        frase=escenas[tramo]+' · '+t('Slapen','Dormir')+` ${g.votos}/${g.ids.length}`;
        if(!g.vote)boton(t('Slapen','Dormir'),g.votar);
      }
    } else if(p?.estado==='abordo'){
      frase=t('Ticket bewaard. Herstart de rit zonder bijbetaling.','Tiquete guardado. Reinicia el trayecto sin pagar de nuevo.');
      boton(t('Hervatten','Retomar viaje'),reunir);
    } else if(!p){
      frase=`Saldo ${pesos(cash)} · ${r.via?'Vía '+r.via:'Taquilla'} · `+t('Spelprijs','Precio de juego');
      boton(t('Ticket kopen','Comprar tiquete'),()=>accion('comprar'));
      if(terminal==='villa')boton(t('Naar het plein lopen','Caminar a la plaza'),()=>paso=0);
    } else if(p.estado==='perdido'){
      const proxima=siguiente(terminal,salida+1);
      frase=t('Bus gemist. Volgend vertrek op werkdag ','Perdiste el bus. Próxima salida el día hábil ')+
        (1+Math.floor(proxima/1440))+' · '+hora(proxima);
      boton(t('Gratis omboeken','Cambiar sin costo'),()=>accion('cambiar'));
    } else if(anden){
      frase=t('Alcoholcontrole chauffeur in orde. Instappen!','Conductor: prueba de alcoholemia aprobada. ¡A bordo!');
      boton(t('Instappen','Abordar'),()=>accion('subir'));
    } else {
      frase=t('Wachtzaal · ticket','Sala de espera · tiquete')+' '+p.id.slice(0,6)+' · '+destino;
      boton(t('Bus zoeken','Buscar el bus'),()=>anden=true);
      boton(t('Bus laten gaan','Dejar pasar el bus'),()=>accion('perder'));
    }
    q('div').textContent=error&&renuncia?error+'. '+frase:error||frase;
    boton(t('Terug naar het eiland','Volver a la isla'),salir);
    // Al votar, otro Enter no debe sacar al pasajero del bus.
    const espera=buscando||(!g&&!llegada&&p?.estado==='confirmado')||(g&&!g.fin&&!g.pausa&&!g.fallo&&(g.vote||(!g.avance&&!g.puedePartir)));
    q('div').tabIndex=-1;
    const previo=[...botones.children].find(b=>b.textContent===foco);
    (renuncia?q('nav button:nth-of-type(2)'):previo||(espera?q('div'):botones.firstChild)).focus({preventScroll:true});
  }
  panel.oncancel=e=>{e.preventDefault();salir();};
  document.body.append(panel);
  ctx.salitre={salir,update,get viaje(){return g;},get cometa(){return actividad?.cometa;}};
  try{player.busy='salitre';player.speed=0;drive.resetInput();panel.showModal();update();}
  catch(e){salir();throw e;}
}
