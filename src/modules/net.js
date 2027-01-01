import { invitation } from '../game/plek.js';
import { connect } from '../net/room.js';
import { goodName, invite } from '../net/protocol.js';
import { plaza } from '../net/plaza.js';
import { view } from '../net/view.js';

export function create(ctx) {
  if (ctx.test && new URLSearchParams(location.search).get('net') !== '1') return {};
  const moderno=!ctx.test || new URLSearchParams(location.search).has('publico');
  let render=moderno?null:view(ctx);
  const draw=()=>{ if(render || ctx.peers.size || ctx.visitantes.size) (render??=view(ctx))(); };
  const blocked = new Set(), t = ctx.t;
  const clave=ctx.test?'quyca.test.red':'quyca.red';
  let pref={};
  try {pref=JSON.parse(localStorage.getItem(clave))??{}} catch {}
  const guardar=modo=>{
    pref={modo,nombre:name.value.trim()};
    try {localStorage.setItem(clave,JSON.stringify(pref))} catch {}
  };
  let session, state = 'solo', prev = '', refresh = 0;
  const root = document.createElement('div'); root.className = 'net-panel'; ctx.hud.append(root);
  root.style.cssText = 'position:fixed;' + (innerWidth < 720 ? 'top:182px;right:10px;' : 'top:calc(env(safe-area-inset-top) + 8px);left:50%;transform:translateX(-50%);') + 'text-align:center;z-index:20;pointer-events:auto';
  const labels = [];
  function add(parent, type, nl, es) {
    const e = document.createElement(type); parent.append(e);
    if (nl) labels.push(() => { e.textContent = t(nl,es); });
    if (type === 'button') e.style.cssText = 'background:#0b4656;color:white;border:1px solid #9ed9d2;border-radius:16px;padding:7px 12px;margin:2px;cursor:pointer';
    return e;
  }
  const open = add(root,'button','Samen spelen','Jugar juntos');
  const panel = add(root,'div'); panel.hidden = true;
  panel.style.cssText = 'background:#052535f5;color:white;padding:14px;border-radius:16px;width:min(330px,94vw);max-height:75dvh;overflow:auto';
  if (ctx.drive) {
    root.style.cssText='position:fixed;right:var(--right);top:calc(env(safe-area-inset-top) + 64px);z-index:20;pointer-events:auto;text-align:center';
    open.hidden=true;
    const close=add(panel,'button','Sluiten','Cerrar');
    close.onclick=()=>open.click();
  }
  open.onclick = () => {
    ctx.avisoPublico=false;
    panel.hidden = !panel.hidden;
    if (ctx.drive) {
      ctx.netOpen=!panel.hidden;
      (panel.hidden ? document.querySelector('.game-net') : panel.querySelector('button')).focus();
    }
  };
  panel.onkeydown = panel.onkeyup = e => e.stopPropagation();
  const modos=add(panel,'section'); modos.hidden=!moderno;
  add(modos,'p','Openbaar speel je rechtstreeks met onbekenden. Zij kunnen je IP-adres, naam en positie in het spel zien.', 'En público te conectas directamente con desconocidos. Pueden ver tu IP, nombre y posición en el juego.');
  const publico=add(modos,'button','Openbaar spelen','Jugar en público');
  publico.className='net-publico'; publico.style.cssText+=';background:#85f2cc;color:#072c37;font-weight:bold';
  const solo=add(modos,'button','Alleen spelen','A solas'); solo.className='net-solo';
  const privado=add(modos,'button','Privé met link','Privado con enlace');
  add(modos,'p','Alleen privé: groepsnacht, slaapzaal met anderen, samen dansen en voertuigen lenen. Dat vraagt vertrouwen.', 'Solo en privado: noche en grupo, dormitorio compartido, baile en pareja y préstamo de vehículos. Requiere confianza.');
  const form = add(panel,'div'); form.hidden=moderno;
  add(form,'p','Spelers kunnen elkaars IP-adres zien. Deel de link alleen met bekenden.', 'Los jugadores pueden ver sus direcciones IP. Comparte el enlace solo con conocidos.');
  function input(parent,nl,es,type='text') {
    const label = add(parent,'label'); label.style.display = 'block';
    add(label,'span',nl,es);
    const e = add(label,'input'); e.type = type; e.autocomplete = 'off'; e.style.cssText = 'display:block;margin:4px auto;padding:6px;width:95%';
    return e;
  }
  const name = input(moderno?modos:form,'Naam','Nombre'); name.maxLength = 20;
  if(moderno) name.value=goodName(pref.nombre)?pref.nombre:`Viajera ${Math.floor(100+Math.random()*900)}`;
  const cifra=add(root,'small'); cifra.className='net-cifra'; cifra.hidden=true;
  cifra.style.cssText='background:#052535e8;color:white;border-radius:10px;padding:3px 7px;font:12px system-ui';
  const details = add(form,'details'); add(details,'summary','Eigen TURN-server (optioneel)','Servidor TURN propio (opcional)');
  const url = input(details,'Adres (turn: of turns:)','Dirección (turn: o turns:)');
  const user = input(details,'Gebruiker','Usuario'), password = input(details,'Wachtwoord','Contraseña','password');
  const join = add(form,'button','Verbinden','Conectar');
  const online = add(panel,'div'); online.hidden = true;
  const share = add(online,'button','Link delen','Compartir enlace');
  const link = add(online,'input'); link.readOnly = true; link.hidden = true;
  const leave = add(online,'button','Verlaten','Salir');
  const list = add(online,'div'), text = add(panel,'p'); text.setAttribute('role','status');
  const messages = () => ({
    local:t('Je speelt alleen. We blijven zoeken.','Juegas a solas. Seguimos buscando.'),
    solo:t('Je speelt alleen','Juegas a solas'), search:t('Spelers zoeken…','Buscando jugadores…'),
    waiting:t('Niemand gevonden. Blokkeert je netwerk directe verbindingen? Probeer TURN.','Sin jugadores. Si tu red bloquea conexiones directas, prueba TURN.'),
    relay:t('Geen relay bereikbaar. Nieuwe spelers kunnen je niet vinden.','Sin relés disponibles. No te pueden encontrar.'),
    'room-full':t('Wereld vol (20 spelers)','Mundo lleno (20 jugadores)'),
    'peer-connect-failed':t('Direct verbinden mislukt. Mogelijk blokkeert het netwerk WebRTC. Probeer TURN.','No se pudo conectar directamente. La red puede bloquear WebRTC. Prueba TURN.'),
    'decrypt-failed':t('Controleer de uitnodigingslink','Verifica el enlace de invitación'),
    name:t('Begin je naam met een letter of cijfer. Gebruik alleen letters, cijfers, spaties, punt, - en _.','Empieza con letra o número. Usa letras, números, espacios, punto, - y _.'),
    turn:t('Controleer het TURN-adres','Verifica la dirección TURN'),
    ok:t('Verbonden','Conectado'), offline:t('Geen verbinding. Probeer opnieuw.','Sin conexión. Inténtalo de nuevo.'),
  });
  function status(key) {
    if (state === key && text.textContent) return;
    state = key; const m = messages(); text.textContent = m[key] ?? m.offline;
  }
  function translate() { labels.forEach(f => f()); text.textContent = ''; status(state); prev = ''; }
  ctx.bus.on('lang', translate); translate();
  join.onclick = () => {
    if (!goodName(name.value.trim())) return status('name');
    const urls = url.value.trim();
    if (urls && !/^turns?:[a-z0-9.-]+(:\d{1,5})?(\?transport=(udp|tcp))?$/i.test(urls)) return status('turn');
    try {
      const hash = invite(location.hash);
      const turn = urls ? [{urls, username:user.value, credential:password.value}] : undefined;
      history.replaceState(null,'',invitation(location.href,hash)); link.value = location.href; link.hidden = true;
      session = connect(ctx,hash,name.value.trim(),turn,blocked,status);
      if(moderno) guardar('privado');
      password.value = ''; online.hidden = false; form.hidden = true; status('search');
    } catch { status('offline'); }
  };
  share.onclick = async () => {
    try {
      if (navigator.share) await navigator.share({url:link.value});
      else {
        await navigator.clipboard.writeText(link.value);
        text.textContent = t('Link gekopieerd','Enlace copiado');
        setTimeout(() => { text.textContent = ''; status(state); }, 2200);
      }
    } catch (e) { if (e.name !== 'AbortError') { link.hidden = false; link.select(); } }
  };
  leave.onclick = async () => {
    const current = session; session = null; leave.disabled = true;
    try { await current?.leave(); } catch { /* Lokaal al afgesloten. */ } finally {
      online.hidden = true; form.hidden = false; leave.disabled = false; status('solo'); draw();
    }
  };
  if(moderno) {
    function salir() {
      const old=session; session=null; old?.leave().catch(()=>{});
      online.hidden=form.hidden=true; draw(); status('solo'); prev=''; list.replaceChildren();
      if(location.hash.startsWith('#wereld=')) history.replaceState(null,'',location.pathname+location.search);
    }
    solo.onclick=leave.onclick=()=>{salir(); guardar('solo');if(ctx.netOpen) open.click()};
    publico.onclick=()=>{
      if(!goodName(name.value.trim())) return status('name');
      salir(); guardar('publico');
      session=plaza(ctx,name.value.trim(),blocked,status); status('local');
      if(ctx.netOpen) open.click();
    };
    privado.onclick=()=>{salir();form.hidden=false;join.focus()};
    name.onkeydown=e=>{if(e.key==='Enter' && session?.publico) publico.click()};
    panel.append(list);
    if(location.hash && invite(location.hash)===location.hash) join.click();
    else if(ctx.modoInicial==='solo') solo.click();
    else if(ctx.modoInicial==='publico' || pref.modo==='publico') publico.click();
    else if(pref.modo==='privado') join.click();
    else if(!ctx.drive && pref.modo!=='solo') {open.click();ctx.avisoPublico=true;publico.focus()}
    addEventListener('pagehide',()=>{session?.leave().catch(()=>{});session=null});
    addEventListener('pageshow',e=>{if(e.persisted && pref.modo==='publico') publico.click()});
  } else addEventListener('pagehide', () => { if (session) leave.click(); });
  return {
    toggle: () => open.click(),
    get session() { return ctx.test ? session : undefined; },
    ...(ctx.test ? { draw } : {}),
    update() {
      const peers=session?.publico?ctx.visitantes:ctx.peers;
      if(moderno) {
        const herramientas=document.querySelector('.game-right');
        if(herramientas && cifra.parentElement!==herramientas) herramientas.append(cifra);
        cifra.hidden=!panel.hidden || !session;
        const txt=(session?.publico?t('Openbaar','Público'):t('Privé','Privado'))+' · '+peers.size+' '+t('verbonden','en línea');
        if(cifra.textContent!==txt) cifra.textContent=txt;
      }
      if (!session) return;
      session.update(); draw();
      if (performance.now() < refresh) return;
      refresh = performance.now()+300;
      const key = ctx.lang + ctx.net.hostId + [...peers.keys()].join();
      if (key === prev) return;
      prev = key; list.replaceChildren();
      for (const [id,p] of peers) {
        const row = add(list,'div');
        const label = add(row,'span'); label.style.color = session.publico?'#e4fff8':p.color;
        label.textContent = p.name + (ctx.net.hostId === id ? ' ★ ' : ' ');
        const block = add(row,'button'); block.textContent = t('Blokkeren','Bloquear');
        block.onclick = () => session.block(id);
      }
    },
  };
}
