import { group, shift } from './service.js';
import { menu, order, advance, settle, total, legacy, cancellable } from './mesa.js';
import { workshop } from './scene.js';

const money=n=>'$'+n.toLocaleString('es-CO');
const side=i=>i%2?1:-1;
const row=i=>-3-Math.floor(i/2);

export function comedor(ctx,hud,exit) {
  const {t,bus,peers}=ctx;
  const panel=document.createElement('section'), info=document.createElement('div'), keys=document.createElement('div');
  panel.className='mesa';
  info.setAttribute('role','status');
  info.setAttribute('aria-live','polite');
  info.setAttribute('aria-atomic','true');
  panel.hidden=true;
  panel.append(info,keys);
  hud.append(panel);
  const style=document.createElement('style');
  style.textContent=`
    #hud:has(.mesa:not([hidden])) :is(.drive-pad,.interiors-hud>button,.interiors-info,.game-toast){display:none!important}
    .mesa:not([hidden]){position:absolute;inset:10px 0 max(18px,env(safe-area-inset-bottom));display:flex;align-items:center;justify-content:space-between;flex-direction:column;gap:8px;font:600 14px/1.45 system-ui;color:white}
    .mesa div{background:#102e37f5;padding:10px 14px;border-radius:16px;box-sizing:border-box;overflow:auto;max-height:42%;max-width:min(94vw,620px);pointer-events:auto;white-space:pre-line;text-align:center}
    .mesa div:first-child{max-width:min(62vw,560px);border-bottom:3px solid #ffc459}
    .mesa div:last-child{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
    .mesa button{background:#146857;color:white;border:0;border-radius:10px;padding:8px 12px;min-height:44px;font:inherit}
    .mesa button.selected{background:#ffd264;color:#102637}
    .mesa button:focus-visible{outline:2px solid white;outline-offset:2px}
    @media(min-width:1000px){.mesa div:first-child{align-self:flex-start;margin-left:12px;max-width:31vw}}
    @media(max-width:550px){.mesa{font-size:12px!important}.mesa div:first-child{margin-top:52px;max-width:92vw}}
  `;
  hud.append(style);
  let room,job,tip,selection,last,plates,message;
  const seen=new Map();
  const newRoom=()=>group(ctx.inventory,()=>ctx.net.id);
  bus.on('net:msg',({from,type,data})=>{
    if (!room || type!=='mesa3' || !peers.has(from)) return;
    room.receive(from,data);
    seen.set(from,performance.now());
  });
  function open(scene) {
    room=newRoom();
    selection=0; last=-Infinity; tip=false; message='';
    panel.hidden=false;
    plates=Array.from({length:6},(_,i)=>menu.map((_,dish)=>{
      const plate=new ctx.THREE.Group(), {round,finish}=workshop(plate);
      const x=side(i)*.48,z=row(i);
      round(x,.89,z,.27,.12,.19,dish?'#d57f3d':'#fff0b2');
      for(const d of [-1,0,1]) round(x+.07*d,.89,z+.1,.08,.08,.09,d?'#72ae49':'#e04e35');
      scene.add(finish());
      return plate;
    }));
  }
  function close() {
    if (!room) return;
    ctx.net.send('mesa3',null);
    panel.hidden=true;
    room=job=plates=null;
    seen.clear(); keys.replaceChildren();
  }
  function update() {
    if (ctx.input.enter) {
      selection=(selection+1)%keys.childElementCount;
      keys.children[selection]?.scrollIntoView({block:'nearest'});
    } else if (ctx.input.action) keys.children[selection]?.click();
  }
  function draw(crowd) {
    const {inventory}=ctx, m=inventory.mesa, now=performance.now();
    for (const [id,time] of seen) if (!peers.has(id) || now-time>3000) {room.remove(id);seen.delete(id);}
    if (now-last>350 && peers.size) {ctx.net.send('mesa3',room.packet());last=now;}
    const rows=room.members();
    const lines=['La Olla Azul · '+money(inventory.cash)+' · '+t('Spelprijzen','Precios de juego')];
    const actions=[];
    const add=(id,label,fn)=>actions.push({id,label,fn});
    const fail=()=>{message=t('Niet opgeslagen. Controleer je saldo.','No se guardó. Revisa tu saldo.');};
    const change=fn=>inventory.change(fn,'La Olla Azul') || fail();
    if (job) {
      lines.push(t('Bediening','Turno de mesero')+' · $8.000');
      const labels={take:t('Bestelling opnemen','Tomar pedido'),deliver:t('Serveren','Servir'),bill:t('Afrekenen','Cerrar cuenta'),clean:t('Afruimen','Limpiar la mesa'),wage:t('Loon ontvangen','Recibir pago')};
      if (job.next==='take') lines.push('«'+menu[job.dish][0]+', por favor».');
      const step=k=>{
        if (!job.step(k,inventory.change)) message=k==='wage'?t('Opslaan mislukt','No se pudo guardar'):t('Probeer nog eens','Revisa la comanda');
        else if (!job.next) {job=null;message=t('Dienst klaar','Turno completo')+' · +$8.000';}
      };
      if (labels[job.next]) add(job.next,labels[job.next],()=>step(job.next));
      else menu.forEach(([dish],i)=>add('tray'+i,dish,()=>step(String(i))));
    } else if (!room.id) {
      add('create',t('Tafel vragen','Pedir mesa'),room.create);
      for (const [id,p] of room.peers) if (p.kind==='open') add('join'+id,t('Aanschuiven bij ','Unirme a ')+peers.get(id)?.name,()=>room.join(id)||fail());
      add('work',t('Bedienen','Trabajar de mesero'),()=>{job=shift();});
    } else if (!room.table) {
      if (room.host) lines.push(t('Wachten op de tafellijst','Esperando la lista de la mesa'));
      else {
        lines.push(t('Wachten op vrienden','Esperando a tus amigos')+' · '+room.waiting().seats.length+'/6');
        add('start',t('Gaan zitten','Sentarse'),()=>room.start()||fail());
      }
    } else {
      const n=m.seats.length, ordered=rows.filter(p=>p?.dish!=null), paid=ordered.filter(p=>p.phase==='pagado');
      const subtotal=ordered.reduce((v,p)=>v+total(p,false),0);
      lines.push(t('Tafel','Mesa')+' · '+ordered.length+'/'+n+' '+t('besteld','pedidos')+' · '+money(subtotal)+' · '+paid.length+'/'+n+' '+t('betaald','pagados'));
      const before=m.phase==='reserva' || m.phase==='firme';
      const pending=legacy(m) || (before && !room.ready(m));
      if (m.phase==='reserva' && n>1 && room.visible(m)) {
        lines.push(t('Gedeelde bakbanaan','Patacones para compartir')+' · $6.000 / '+n+' = '+money(6000/n));
        lines.push(t('Je aandeel blijft vast. Je betaalt alleen als je bestelt.','El reparto queda fijo. Solo pagas si pides.'));
        add('accept',t('Verdeling accepteren','Aceptar reparto')+' · '+money(6000/n),()=>room.accept()||fail());
      } else if (pending && m.phase==='firme') {
        lines.push(t('Verdeling geaccepteerd','Reparto aceptado')+' · '+m.accepted.length+'/'+n);
        lines.push(t('Wacht op de anderen of sla je portie kosteloos over.','Espera al grupo o deja tu porción sin costo.'));
      } else if (pending) {
        lines.push(t('Wachten op bevestiging. Geen kosten.','Esperando confirmación. Sin cobro.')+' '+rows.filter(Boolean).length+'/'+n);
        lines.push(legacy(m)?t('Oude rekening. Annuleer kosteloos.','Cuenta anterior. Cancela sin costo.'):
          t('Kom terug met je groep of annuleer.','Vuelve con tu grupo o cancela.'));
      } else {
        if (rows.some(p=>!p)) lines.push(t('Onvolledig overzicht. Vast aandeel.','Cuenta parcial. Tu parte no cambia.'));
        lines.push(t('Gedeelde bakbanaan','Patacones para compartir')+' · $6.000 / '+n+' = '+money(6000/n));
      }
      if (!pending && before) menu.forEach(([dish],i)=>add('dish'+i,t('Bestel','Pedir')+' · '+dish+' · '+money(total({...m,dish:i},false)),()=>change(s=>order(s,room,i))));
      else if (!pending) {
        lines.push(menu[m.dish][0]+' · '+money(menu[m.dish][1]));
        const label={pedido:t('Bord aannemen','Recibir plato'),servido:t('Eten','Comer'),comido:t('Rekening vragen','Pedir la cuenta')}[m.phase];
        if (label) add(m.phase,label,()=>change(s=>advance(s,m.id,m.phase)));
        else if (m.phase==='cuenta') {
          add('pay',t('Mijn deel betalen','Pagar mi parte')+' · '+money(total(m,tip)),()=>change(s=>settle(s,m.id,tip)));
          add('tip',t('Vrijwillige fooi','Propina voluntaria')+' · '+(tip?'+$1.000':t('Nee','No')),()=>{tip=!tip;});
        } else {
          lines.push(t('Betaald','Pagado')+' · '+money(total(m,m.tip))+' · '+t('Fooi','Propina')+' '+money(m.tip?1000:0));
          add('done',t('Opstaan','Levantarme'),()=>{if(change(s=>{s.mesa=null;return true;})) {room=newRoom();tip=false;}});
        }
      }
    }
    plates.forEach((variants,i)=>{
      const p=rows[i];
      if (p || (job && !i)) crowd?.add({id:'silla'+i,x:side(i)*1.08,y:0,z:row(i),yaw:-side(i)*Math.PI/2,clip:'sit',look:6+i});
      variants.forEach((obj,d)=>{obj.visible=job ? !i && job.dish===d && ['bill','clean'].includes(job.next) : p?.phase==='servido' && p.dish===d;});
    });
    if (cancellable(m)) add('cancel',t('Kosteloos annuleren','Cancelar sin cobro'),()=>{
      if (!room.cancel()) return fail();
      room=newRoom();tip=false;
      message=t('Geannuleerd zonder kosten','Reserva cancelada sin cobro');
    });
    add('exit',t('Naar buiten','Salir'),exit);
    if (m?.phase==='firme') add('decline',t('Portie overslaan · gratis','Dejar mi porción sin costo'),()=>{
      if (!room.decline()) return fail();
      room=newRoom();tip=false;
      message=t('Geen kosten. De verdeling blijft gelijk.','Sin cobro. El reparto no cambia.');
    });
    if (message) lines.push(message);
    if (!matchMedia('(pointer:coarse)').matches) lines.push(t('E/Y kiezen · F/X bevestigen','E/Y elegir · F/X confirmar'));
    if (m?.phase==='pedido') lines.push(t('Besteld. Neem je bord aan.','Pedido registrado. Recibe tu plato.'));
    const text=lines.join('\n');
    if (info.textContent!==text) info.textContent=text;
    if (selection>=actions.length) selection=0;
    const focus=keys.contains(document.activeElement) && document.activeElement.dataset.mesa;
    while (keys.childElementCount>actions.length) keys.lastChild.remove();
    actions.forEach(({id,label,fn},i)=>{
      let b=keys.children[i];
      if (!b || b.dataset.mesa!==id) {
        const next=document.createElement('button'); next.dataset.mesa=id;
        if (b) b.replaceWith(next); else keys.append(next);
        b=next;
      }
      b.classList.toggle('selected',selection===i);
      if (b.textContent!==label) b.textContent=label;
      b.onclick=e=>{
        if (ctx.paused || ctx.netOpen || !keys.contains(b) || (id==='pay' && e.detail>1)) return;
        selection=0;message='';last=-Infinity;
        fn();
        if (room) draw(null);
      };
    });
    if (focus && !keys.contains(document.activeElement)) {
      const target=[...keys.children].find(b=>b.dataset.mesa===focus) ?? keys.children[selection];
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest'});
    }
  }
  return {open,close,update,draw};
}
