import { mando } from '../inicio/panel.js';
import { fichas, cupo, venta, GAL } from './tanque.js';
import { motor } from './motor.js';
import { cercana } from './red.js';
import { surtidor } from './surtidor.js';

export function tanqueo(ctx,estado,guardar,marcar,isla=false) {
  const {t,player:p}=ctx, dibujar=surtidor(ctx);
  const m=ctx.motor=motor(p,estado);
  const cerca=()=>cercana(p,isla);
  const nombre=t('Dichtstbijzijnde benzinestation','Gasolinera más cercana');
  const ruta=()=>marcar(cerca());
  const crear=(padre,tipo,texto='')=>{
    const e=document.createElement(tipo); e.textContent=texto; padre.append(e); return e;
  };
  const barra=crear(ctx.hud,'div'); barra.id='tanque';
  crear(barra,'style',`
    #tanque,#islero{color:white;background:#092838ec;border:0;border-radius:14px;padding:8px 12px;font:600 14px system-ui;pointer-events:auto}
    #tanque{position:absolute;left:12px;top:var(--acciones,95px);max-width:min(305px,75vw);font-size:12px}
    @media (pointer:coarse),(max-width:900px){#tanque{top:auto;bottom:185px}}
    #tanque button,#islero button{color:white;background:#0f6662;padding:10px;border:none;border-radius:10px;font:inherit;cursor:pointer;margin:3px}
    #tanque button:focus-visible,#islero :focus-visible{outline:3px solid #ffda75}
    #tanque{pointer-events:none} #tanque button{pointer-events:auto}
    #hud:has(.interiors-dorm:not([hidden]),.game-panel:not([hidden]),.co-panel:not([hidden])) #tanque{display:none}
    #tanque meter{accent-color:#6ce5bc;width:64px;margin-right:8px}
    #islero{width:min(360px,82vw);padding:22px;line-height:1.55}
    #islero::backdrop{background:#06122066} #islero button[aria-pressed=true]{color:#142d34;background:#ffcc65}
    #islero output{display:block;font-size:20px;font-variant-numeric:tabular-nums;margin:14px 0}
  `);
  const nivel=crear(barra,'meter'), lectura=crear(barra,'span');
  const aviso=crear(barra,'button'), accion=crear(barra,'button');
  aviso.onclick=ruta;
  const dialogo=crear(document.body,'dialog'); dialogo.id='islero';
  let turno, anterior, tiempo=0, persistir=0, error='';
  function cerrar(cobrar) {
    const ventaActual=turno;
    turno=null;
    if (cobrar && ventaActual && ventaActual.pesos>0) {
      const {v,precio,pesos,id}=ventaActual;
      if (venta(estado(),v,precio,pesos,id,guardar)===false)
        error=t('Niet opgeslagen. Niets afgeschreven.','No se guardó. Sin cobro.');
    }
    dialogo.close(); m.apagado=false; ctx.drive.resetInput();
  }
  dialogo.oncancel=e=>{e.preventDefault();cerrar(true);};
  const boton=(texto,fn)=>{const b=crear(dialogo,'button',texto); b.onclick=fn; return b;};
  const distancia=l=>Math.hypot(l.x-p.x,l.z-p.z);
  const disponible=()=>m.propio(ctx.drive.source) && !ctx.lent && !ctx.paused;
  function abrir() {
    if (dialogo.open || !disponible() || Math.abs(p.speed)>.15) return;
    const l=cerca(),v=p.vehicle,s=estado(), f=fichas[v], auxilio=distancia(l)>5;
    if (auxilio && s.tanques[v]>0) return;
    ctx.drive.auto?.park(); ctx.drive.resetInput(); m.apagado=true; error='';
    const id='tanque:'+crypto.randomUUID();
    p.speed=0;
    dialogo.replaceChildren();
    crear(dialogo,'h2',auxilio?t('Pechhulp','Auxilio vial'):l.nombre);
    const {tarifa}=l;
    crear(dialogo,'p',auxilio?t('Tot één gallon bezorgd','Hasta un galón a domicilio'):'Islero: ¿Cuánto le echo?');
    crear(dialogo,'small',`COP/gal · ${tarifa.referencia} · 01/01/2027 · ${tarifa.estimado?'Estimado':'Ref. CREG'}`);
    crear(dialogo,'br');
    let tipo=f.diesel?'acpm':'corriente';
    const productos=[];
    for (const k of f.diesel?['acpm']:auxilio?['corriente']:['corriente','extra']) {
      const b=boton(`${k==='acpm'?'ACPM':k==='extra'?'Extra (est.)':'Corriente'} $${tarifa[k]}`,()=>{
        tipo=k; for (const a of productos) a.ariaPressed=String(a===b);
      });
      b.ariaPressed=String(tipo===k); productos.push(b);
    }
    const contador=crear(dialogo,'output',`$${s.cash} · ${s.tanques[v].toFixed(2)} / ${f.litros} L`);
    const parar=boton(t('Annuleren','Cancelar'),()=>cerrar(true));
    function iniciar(valor) {
      if (turno || !dialogo.open || p.vehicle!==v || !disponible()) return;
      const precio=tarifa[tipo];
      if (!s.cash && !s.tanques[v]) {
        if (venta(s,v,precio,0,id,guardar,true)===false) error=t('Opslaan mislukt','No se guardó');
        cerrar(false); return;
      }
      const total=Math.min(valor,cupo(s,v,precio));
      if (!total) {contador.textContent=t('Geen saldo of tank vol','Sin saldo o tanque lleno');return;}
      turno={precio,total,id,v,pesos:0,inicio:performance.now()};
      for (const b of dialogo.querySelectorAll('button')) if (b!==parar) b.disabled=true;
      parar.textContent=t('Stop en betaal','Cortar y pagar'); parar.focus();
      function contar(ahora) {
        if (turno?.id!==id) return;
        if (!disponible() || p.vehicle!==v || Math.abs(p.speed)>.15 || (!auxilio && distancia(l)>5)) return cerrar(false);
        const pesos=turno.pesos=Math.max(0,Math.min(total,Math.floor((ahora-turno.inicio)*precio*.00025)));
        contador.textContent=`$${pesos} · ${(pesos/precio).toFixed(3)} gal · ${(pesos/precio*GAL).toFixed(2)} L`;
        if (pesos===total) cerrar(true); else requestAnimationFrame(contar);
      }
      requestAnimationFrame(contar);
    }
    if (!s.cash && !s.tanques[v]) boton(t('Gratis noodhulp · 0,25 L','Auxilio gratis · 0,25 L'),()=>iniciar(0));
    else if (auxilio) boton(t('Bestellen','Pedir'),()=>iniciar(tarifa[tipo]));
    else for (const n of [5000,10000,20000,50000,Infinity])
      boton(n===Infinity?t('Vol','Lleno'):'$'+n,()=>iniciar(n)).dataset.valor=n;
    dialogo.showModal();
  }
  accion.onclick=abrir;
  addEventListener('keydown',e=>{
    if (!dialogo.open) {
      if (e.code==='KeyG' && !e.repeat && !barra.hidden && !accion.hidden && e.target.tagName!=='INPUT') abrir();
      return;
    }
    e.stopImmediatePropagation();
    if (e.code==='Escape') { e.preventDefault(); cerrar(true); }
  },true);
  addEventListener('pagehide',()=>{if (dialogo.open) cerrar(false);});
  mando(pulso=>{
    if (!dialogo.open) {
      if (!barra.hidden && !accion.hidden && pulso(13)) abrir();
      else if (!barra.hidden && !aviso.hidden && pulso(12)) ruta();
      return;
    }
    const lista=[...dialogo.querySelectorAll('button:enabled')],i=lista.indexOf(document.activeElement);
    if (pulso(1)) cerrar(true);
    else if (pulso(0)) lista[i]?.click();
    else if (pulso(12)||pulso(13)||pulso(14)||pulso(15))
      lista[(i+lista.length+(pulso(12)||pulso(14)?-1:1))%lista.length].focus();
  });
  function actualizar(dt) {
    tiempo-=dt;
    const cambio=!anterior || Math.hypot(p.x-anterior.x,p.z-anterior.z)>8;
    if (tiempo>0 && !cambio) return;
    tiempo=.2;
    const l=cerca(),d=distancia(l);
    anterior={x:p.x,z:p.z};
    dibujar(d<140 ? l : null);
    barra.hidden=!disponible();
    if (dialogo.open && (barra.hidden || Math.abs(p.speed)>.15)) cerrar(false);
    if (barra.hidden) return;
    const f=fichas[p.vehicle], litros=estado().tanques[p.vehicle];
    nivel.value=litros/f.litros;
    m.vacio=litros===0;
    lectura.textContent=`${litros.toFixed(2)} L · ≈${Math.floor(litros*90/f.consumo)} km ${error}`;
    aviso.hidden=litros>f.litros*.15;
    if (!aviso.hidden) {
      const a=Math.atan2(l.x-p.x,p.z-l.z)+p.yaw;
      aviso.textContent=`${litros?t('Reserve','Reserva'):t('Leeg','Vacío')} · ${l.nombre} ${'↑↗→↘↓↙←↖'[(Math.round(a*4/Math.PI)+8)%8]} ${Math.round(d)} m`;
    }
    accion.hidden=Math.abs(p.speed)>.15 || (d>5 && litros>0);
    accion.textContent='G · '+(d<=5?t('Motor uit en tanken','Apagar y tanquear'):t('Pechhulp','Auxilio vial'));
    if (!isla && (persistir+=.2)>15) {persistir=0;guardar(true);}
  }
  return ctx.tanqueo={actualizar,cerca,nombre,ruta,get abierto(){return dialogo.open;}};
}