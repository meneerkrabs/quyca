import { activa, fecha } from './calendario.js';
import { cerca, largo, pedalear, puestos, trabajo, trafico } from './tramo.js';
import { paisaje } from './paisaje.js';

export function ciclovia(ctx,panel,volver) {
  const {input,inventory,t}=ctx;
  // La isla sigue en pausa. Solo su día identifica los recibos persistentes.
  const clock={...ctx.clock}, diaIsla=clock.day;
  const p={m:0,v:0,bici:false}, red=trafico(true,activa(clock));
  const habilitada=()=>activa(clock) && !red.evacuando;
  const dialog=document.createElement('dialog');
  dialog.className='ciclo';
  dialog.innerHTML=`<style>
    .plaza-hud .ciclo[open]{margin:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;display:grid;grid-template-rows:auto minmax(140px,1fr) auto;background:#102f39;border-radius:0;pointer-events:auto;color:white;user-select:none;touch-action:manipulation}
    .ciclo div,.ciclo nav{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;padding:10px}
    .ciclo div{justify-content:space-between;padding-top:max(12px,env(safe-area-inset-top))}
    .ciclo nav{padding-bottom:max(12px,env(safe-area-inset-bottom))}
    .ciclo strong{font-size:18px;color:#ffda76}
    .ciclo canvas{display:block;width:100%;height:100%;min-width:0;min-height:0}
    .ciclo button{border:0;border-radius:12px;padding:8px 14px;color:white;font:inherit;touch-action:none}
    .ciclo button:focus-visible{outline:3px solid white}
    .ciclo button:disabled{opacity:.6}
    .ciclo .ciclo-bici,.ciclo .ciclo-trabajo{background:#ffcf61;color:#18323a}
    .ciclo .ciclo-frena{background:#9e3941}
    .ciclo output{text-align:center;width:100%;min-height:22px}
    .ciclo small{font-size:13px}
    @media(max-width:540px){.ciclo button{padding:7px 10px}.ciclo div{font-size:12px}.ciclo nav{gap:6px}}
  </style><div><span><strong>Ciclovía · Carrera 7.ª</strong><br>Calle 26 → Parque Nacional</span>
    <button class="ciclo-volver">${t('Terug','Volver')} · E</button>
    <small></small></div><canvas></canvas><nav><output></output>
    <button class="ciclo-frena"></button><button class="ciclo-bici"></button>
    <button class="ciclo-avanza"></button><button class="ciclo-trabajo" hidden></button></nav>`;
  panel.append(dialog);
  const el=s=>dialog.querySelector(s);
  const [salir,freno,bici,avanza,puesto]=dialog.querySelectorAll('button');
  const canvas=el('canvas'), estado=el('small'), aviso=el('output');
  const fechaLocal=new Intl.DateTimeFormat(t('nl-NL','es-CO'),{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  const texto=(n,s)=>{if(n.textContent!==s) n.textContent=s;};
  let gas=false, parar=false, pendiente=null, mensaje='', restante=0;
  const soltar=()=>{gas=parar=false;};
  for(const b of [avanza,freno]) {
    b.onpointerdown=e=>{
      b.setPointerCapture(e.pointerId);
      if(b===avanza) gas=true; else parar=true;
    };
    b.onlostpointercapture=()=>{if(b===avanza) gas=false; else parar=false;};
  }
  addEventListener('blur',soltar);
  function indicar(s) { mensaje=s; restante=3; }
  function usar() {
    const q=cerca(p);
    if(!dialog.open || !habilitada() || p.bici || !q) return;
    if(pendiente!==q) { pendiente=q; restante=0; return; }
    let repetido=false;
    const ok=inventory.change(s=>{
      repetido=s.ledger.includes(`ciclovia:${diaIsla}:${q.id}`);
      return trabajo(s,p,clock,diaIsla);
    },'Ciclovía');
    if(ok || repetido) pendiente=null;
    indicar(ok ? `+$${q.precio} · ${t('Saldo','Saldo')} $${inventory.cash}` : repetido ?
      t('Vandaag al betaald','Ya cobraste hoy') : t('Opslaan mislukt','No se pudo guardar'));
  }
  puesto.onclick=()=>{usar(); actualizar(0,false);};
  bici.onclick=()=>{if(dialog.open) {pedalear(p,{action:true},0,habilitada()); actualizar(0,false);}};
  salir.onclick=()=>{if(dialog.open) volver();};
  dialog.oncancel=e=>e.preventDefault();
  function actualizar(dt,leer=true) {
    clock.hours+=dt*clock.rate/3600;
    clock.day+=Math.floor(clock.hours/24);
    clock.hours%=24;
    const horario=activa(clock);
    red.paso(dt,horario);
    const abierta=horario && !red.evacuando;
    if(!abierta && !avanza.disabled) {
      soltar();
      if([bici,freno,avanza,puesto].includes(document.activeElement)) salir.focus({preventScroll:true});
    }
    if(leer) pedalear(p,{throttle:gas?1:input.throttle,brake:parar?1:input.brake,action:input.action},dt,abierta);
    const q=abierta && !p.bici && cerca(p);
    if(!q) pendiente=null;
    bici.disabled=!abierta || p.v>0;
    freno.disabled=avanza.disabled=!abierta;
    texto(bici,(p.bici?t('Afstappen','Bajar'):t('Opstappen','Montar'))+' · F');
    texto(avanza,(p.bici?t('Trappen','Pedalear'):t('Lopen','Caminar'))+' · W');
    texto(freno,(p.bici?t('Remmen','Frenar'):t('Terug','Atrás'))+' · S');
    puesto.hidden=!q;
    if(q) texto(puesto,q.id==='taller' ? (pendiente?t('Oppompen','Inflar la llanta'):t('Band plakken','Parchar la llanta')) :
      (pendiente?t('Sap verkopen','Vender jugo'):t('Persen','Exprimir naranjas')));
    const hh=n=>String(Math.floor(n)).padStart(2,'0');
    const date=fecha(clock.day);
    texto(estado,`${Number.isFinite(date)?fechaLocal.format(date):clock.day} · ${hh(clock.hours)}:${hh(clock.hours*60%60)} · ${Math.round(p.m)} / ${Math.round(largo)} m · ${Math.round(p.v*3.6)} km/h`);
    restante-=dt;
    const proximo=puestos.find(a=>a.m>p.m+7);
    const guia=cerca(p) ? (p.bici ? t('Rem en stap af','Frena y bájate') : t('Kies een klus','Atiende el puesto')) :
      proximo ? `${proximo.id==='jugos'?'Jugos':'Taller'} · ${Math.round(proximo.m-p.m)} m` : 'Parque Nacional';
    texto(aviso,!horario?t('Gesloten · zondag en feestdagen 07:00 a 14:00','Cerrada · domingos y festivos de 07:00 a 14:00'):
      !abierta?t('Wacht tot de weg vrij is','Espera a que se despeje la vía'):
      restante>0 ? mensaje : guia);
  }
  ctx.drive.resetInput();
  dialog.showModal();
  actualizar(0);
  (bici.disabled?salir:bici).focus();
  return {actualizar,dibujar:()=>paisaje(canvas,p,red.autos,habilitada()),quitar(){
    removeEventListener('blur',soltar);
    dialog.close(); dialog.remove();
  }};
}
