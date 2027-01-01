import { dorm, validStay } from './stay.js';
import { duration, hasBreakfast, nextSeed, settle, decide } from './dormitory.js';
import { shared } from './shared.js';
import { terrace } from './terrace.js';
import { dispose } from './scene.js';
import { sounds } from './sounds.js';
import { caption, breakfast } from './dialogue.js';

// Desplazar el centro óptico sin inclinar las literas ni mover al oyente.
export function frameDorm(camera,aspect,mode) {
  if(camera.aspect===aspect && camera.userData.dormView===mode) return;
  camera.userData.dormView=mode;
  camera.aspect=aspect;
  const portrait=aspect<1;
  camera.fov=portrait?104:73;
  if(mode==='beds') {
    // Las cuatro literas ocupan 6,1 m a unos 2,7 m de la cámara.
    camera.fov=Math.max(camera.fov,2*Math.atan(1.16/aspect)*180/Math.PI);
    camera.setViewOffset(aspect,1,0,portrait?.18:.23,aspect,1);
  } else if(mode==='breakfast' && !portrait) camera.setViewOffset(aspect,1,0,-.16,aspect,1);
  else camera.clearViewOffset();
}

export function bedroom(ctx,hud,propose) {
  const {t,bus,clock,peers}=ctx;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const solo=()=>ctx.net.id==='ik' && ctx.net.host && !peers.size && !ctx.net.direct;
  const panel=document.createElement('section'), title=document.createElement('strong');
  const story=document.createElement('div'), actions=document.createElement('div');
  const style=document.createElement('style');
  style.textContent=`
    #hud:has(.interiors-dorm:not([hidden])) :is(.drive-pad,.interiors-hud>button,.interiors-info,.game-toast){display:none!important}
    .interiors-dorm{position:absolute;inset:10px 0 max(28px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:6px;color:#fff;font:600 14px/1.45 system-ui}
    .interiors-dorm[hidden]{display:none}
    .interiors-dorm strong,.interiors-dorm div{background:#0b283ef2;border-radius:16px;padding:10px 14px;max-width:min(90vw,640px);box-sizing:border-box;white-space:pre-line;pointer-events:auto;overflow:auto}
    .interiors-dorm strong{letter-spacing:.04em;color:#ffdc81;flex:none;max-width:62vw;text-align:center}
    .interiors-dorm div:first-of-type{margin-top:auto;border-left:4px solid #ffc965}
    .interiors-dorm div:last-child{display:flex;justify-content:center;flex-wrap:wrap;gap:6px;max-height:42%;flex-shrink:0}
    .interiors-dorm button{font:inherit;border:0;border-radius:11px;background:#215b69;color:white;padding:8px 12px;min-height:44px}
    .interiors-dorm button:first-child,.interiors-dorm button[aria-pressed=true]{background:#ffd264;color:#102637}
    .interiors-dorm button:focus{outline:2px solid white;outline-offset:1px}
    @media(max-width:600px),(max-height:500px){.interiors-dorm{font-size:12px}.interiors-dorm button{padding:5px 8px}}
    @media(max-width:600px){.interiors-dorm strong{align-self:flex-start;margin-left:10px;max-width:calc(100vw - 130px)}}
    @media(max-height:500px){.interiors-dorm strong{display:none}}
  `;
  panel.hidden=true; panel.className='interiors-dorm'; story.setAttribute('aria-live','polite');
  panel.append(title,story,actions); hud.append(style,panel);
  let visit,room,r,audio,phase='',last='',held=0,humor=false;
  bus.on('net:msg',m=>room?.receive(m));
  const admitted=()=>visit?.privateRoom && validStay(ctx.inventory.stay,dorm,clock) && ctx.inventory.stay.id===r.key;
  function link() { room=shared(ctx,admitted); }
  function silence() { audio?.close(); audio=null; room?.close(); room=null; }
  function outside(mode) {
    if(r.outside===mode) return;
    if(r.set) dispose(r.set);
    r.outside=mode;
    r.set=mode?terrace(mode==='breakfast'):null;
    if(r.set) visit.scene.add(r.set);
  }
  function close(restoreFocus=true) {
    if(!phase) return;
    silence();
    if(visit) {
      visit.light.intensity=1.65; visit.sky.intensity=1.95;
      outside(null);
      frameDorm(visit.camera,ctx.camera.aspect,'normal');
      Object.assign(visit,r.pose);
    }
    phase=''; last=''; panel.hidden=true; visit=null; r=null; held=0;
    story.textContent='';
    actions.replaceChildren();
    if(restoreFocus) hud.querySelector('.interiors-act')?.focus({preventScroll:true});
  }
  function open(v) {
    if(phase) return;
    const {stay,dorm:d}=ctx.inventory;
    visit=v;
    const {x,z,yaw,pitch}=v;
    r={key:stay?.id,pose:{x,z,yaw,pitch},seed:nextSeed(crypto.getRandomValues(new Uint32Array(1))[0],d),
      effect:d?.next || '',subtitle:'',response:''};
    panel.hidden=false;
    if(hasBreakfast(d,stay,clock)) phase='breakfast';
    else { phase='ready'; link(); }
    update(false);
  }
  function unlock() {
    if(audio || !ctx.inventory.audible || !globalThis.AudioContext) return;
    try {
      const ac=new AudioContext();
      audio=sounds(ac,ctx.test?signal=>bus.emit('interiors:audio',signal):undefined);
      ac.resume().catch(()=>{});
    } catch { audio=null; }
  }
  function finish(skip) {
    if(!admitted()) return close();
    silence();
    r.skip=skip;
    if(ctx.inventory.change(s=>settle(s,clock,r),'Descanso')) phase='breakfast';
    else phase='retry';
  }
  function act(id) {
    if(!phase || ctx.paused || ctx.netOpen) return;
    r.error='';
    if(id==='close') return close();
    if(id==='morning') { if(solo()) { close(); propose(); } return; }
    if(phase==='breakfast') {
      const key=ctx.inventory.dorm.key;
      if(!ctx.inventory.change(s=>decide(s,key,id),'Desayuno')) r.error=t('Opslaan mislukt','No se pudo guardar');
    } else if(id==='skip' || id==='retry') finish(id==='skip' || r.skip);
    else if(id==='humor') { humor=!humor; audio?.stop(); r.subtitle=''; }
    else if(id==='start') { unlock(); room.start(r.seed,r.effect); }
    else if(id==='cancel') { silence(); link(); }
    else if(id.startsWith('invite:')) room.invite(id.slice(7));
    else if(id.startsWith('join:')) { unlock(); room.join(id.slice(5)); }
    else {
      r[id]=['plugs','pillow','terrace'].includes(id)?!r[id]:true;
      r.response={quiet:t('«Ssst!» «Sorry.»','«¡Chist!» «Qué pena». '),
        move:t('Je schuift je lege bed van de muur.','Alejas tu litera vacía de la pared.'),
        desk:t('De receptie vraagt om stilte.','Recepción pide silencio.'),
        swap:t('Je wisselt van bed.','Te cambias de cama.'),
        terrace:r.terrace?t('Zeebries op het terras.','Brisa del mar en la terraza.'):'',
        noisy:t('Luz: «Hé, we proberen te slapen!»','Luz: «¡Oye, estamos tratando de dormir!»')}[id] || '';
      if(id==='noisy' && !r.banged) {
        r.banged=true;
        audio?.play({source:[0,1,-3],kind:'noise'},visit.camera,false);
      }
    }
    update(false);
  }
  function draw(label,text,buttons) {
    if(title.textContent!==label) title.textContent=label;
    const message=[text,r.error].filter(Boolean).join('\n');
    if(story.textContent!==message) story.textContent=message;
    const signature=JSON.stringify(buttons);
    if(last===signature) return;
    last=signature;
    const focus=document.activeElement?.dataset.dorm;
    actions.replaceChildren();
    for(const [id,name,on] of buttons) {
      const b=document.createElement('button'); b.dataset.dorm=id; b.textContent=name;
      if(on!==undefined) b.setAttribute('aria-pressed',String(!!on));
      b.onclick=e=>{if(e.detail<=1 && actions.contains(b)) act(id);};
      actions.append(b);
    }
    const chosen=[...actions.children].find(b=>b.dataset.dorm===focus);
    (chosen || actions.firstChild)?.focus({preventScroll:true});
  }
  function controls() {
    const pad=navigator.getGamepads?.()[0]?.buttons;
    const back=!!pad?.[1]?.pressed;
    if(back && !r.back) return close();
    r.back=back;
    const dir=ctx.input.throttle>.5 || pad?.[12]?.pressed?-1:ctx.input.brake>.5 || pad?.[13]?.pressed?1:0;
    const list=[...actions.children], index=list.indexOf(document.activeElement);
    if(dir && dir!==held) list[(index+dir+list.length)%list.length]?.focus();
    held=dir;
    if(ctx.input.action) (list[index] || list[0])?.click();
  }
  function update(input=true) {
    if(!phase) return;
    const d=ctx.inventory.dorm;
    if(phase==='breakfast' ? !d : !admitted()) return close();
    room?.update();
    if(phase==='ready' && room.closed) link();
    if(room?.run && phase==='ready') {
      phase='playing'; Object.assign(r,room.run);
    }
    const exit=['close',t('Terug','Volver')];
    if(phase==='playing') {
      if(room.finished()) {finish(false); return update(false);}
      outside(r.terrace?'terrace':null);
      Object.assign(visit,{x:r.terrace?0:r.swap?1.35:r.move?-.65:0,z:r.terrace?.8:-.46,yaw:r.terrace?Math.PI:0,pitch:-.08});
      visit.camera.position.set(visit.x,1.58,visit.z);
      visit.camera.rotation.set(visit.pitch,visit.yaw,0,'YXZ');
      visit.light.intensity=.48; visit.sky.intensity=.78;
      audio?.listen(visit.camera);
      audio?.adjust(r,ctx.inventory.audible && !ctx.paused && !ctx.netOpen);
      const e=room.due();
      if(e) {
        if(e.kind==='bags' && !ctx.paused && !ctx.netOpen) r.clue=true;
        if(e.kind==='keys') r.lightUntil=performance.now()+2000;
        r.subtitle=caption(e,t,humor,r.seed);
        audio?.play(e,visit.camera,humor);
      }
      if(!reduced.matches && performance.now()<r.lightUntil) visit.light.intensity=2.5;
    }
    if(phase==='breakfast') {
      visit.light.intensity=1.65; visit.sky.intensity=1.95;
      outside('breakfast');
      Object.assign(visit,{x:0,z:.63,yaw:Math.PI,pitch:-.45});
      const buttons=d.choice?[exit]:[
        ['talk',t('Privé praten','Hablar en privado')],['joke',t('Grapje maken','Hacer un chiste')],
        ['gossip',t('Roddelen','Contar el chisme')],['quiet',t('Zwijgen','Callar')],exit];
      if(d.choice && solo()) buttons.push(['morning',t('Naar 07:00','Pasar a las 07:00')]);
      if(['gossip','joke'].includes(d.choice)) buttons.unshift(['sorry',t('Excuses aanbieden','Pedir disculpas')]);
      draw(t('Ontbijt','Desayuno')+' · La Segunda Almohada',breakfast(d,t),buttons);
    } else if(phase==='retry') {
      draw(dorm.nombre,t('Opslaan mislukt','No se pudo guardar'),[['retry',t('Opnieuw','Reintentar')],exit]);
    } else {
      const ready=phase==='ready';
      const buttons=ready?(room.host?[]:[['start',t('Nacht starten','Iniciar noche')]]):[
        ['plugs',t('Oordoppen','Tapones'),!!r.plugs],['pillow',t('Kussen over hoofd','Cubrirse con la almohada'),!!r.pillow],
        ['quiet',t('Stilte vragen','Pedir silencio'),!!r.quiet],['move',t('Bed verschuiven','Mover la litera'),!!r.move],
        ['desk',t('Receptie bellen','Avisar en recepción'),!!r.desk],['swap',t('Ander bed','Cambiar de cama'),!!r.swap],
        ['terrace',r.terrace?t('Terug naar bed','Volver a la cama'):t('Naar terras','Salir a la terraza'),!!r.terrace],
        ['noisy',t('Lawaai maken','Hacer ruido'),!!r.noisy]];
      buttons.push(['humor',t('Seksuele humor','Humor sexual')+': '+(humor?t('aan','sí'):t('uit','no')),humor],['skip',t('Overslaan','Saltar')]);
      buttons.push(exit);
      if(ready && (room.host || room.invited.size || room.guests.size)) buttons.push(['cancel',t('Groep verlaten','Dejar el grupo')]);
      if(!room.host && !room.closed && !r.guest) for(const [id,p] of peers) {
        if(room.guests.has(id) || room.invited.has(id)) continue;
        const join=ready && room.offers.has(id) && !room.invited.size && !room.guests.size;
        buttons.push([(join?'join:':'invite:')+id,(join?t('Meedoen','Unirse'):t('Uitnodigen','Invitar'))+' · '+p.name]);
      }
      const effect={strips:t('Neusstrips: geen gesnurk.','Tiras nasales: sin ronquidos.'),move:t('Dani is verhuisd naar D1.','Dani se pasó a D1.'),alarm:t('Wraakwekker om vijf uur.','Alarma de venganza a las cinco.')}[r.effect];
      const status=room.host?t('Samen met ','Con ')+peers.get(room.host)?.name:room.guests.size?t('Gasten: ','Invitados: ')+room.guests.size:
        room.invited.size?t('Uitnodiging verstuurd','Invitación enviada'):r.guest?t('Lokaal verder','Continuación local'):'';
      const intro=t('Fictief hostel · Alleen volwassenen. Een privékamer is duurder, maar stil. Nodig iemand uit die dit menu open heeft.','Hostal ficticio · Solo adultos. La habitación privada cuesta más, pero es tranquila. Invita a quien tenga abierto este menú.');
      draw(dorm.nombre+' · '+(ready?'C1':Math.max(0,Math.ceil(duration-room.elapsed()))+' s'),
        [ready?intro:r.subtitle || t('Stilte…','Silencio…'),effect,r.response,status].filter(Boolean).join('\n'),buttons);
    }
    frameDorm(visit.camera,ctx.camera.aspect,r.outside || (phase==='playing'?'beds':'normal'));
    if(input && !ctx.paused && !ctx.netOpen) controls();
  }
  return {open,close,update,get active(){return !!phase;}};
}
