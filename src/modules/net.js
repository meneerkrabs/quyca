import { invitation } from '../game/plek.js';
import { connect } from '../net/room.js';
import { goodName, invite } from '../net/protocol.js';
import { view } from '../net/view.js';

export function create(ctx) {
  if (ctx.test && new URLSearchParams(location.search).get('net') !== '1') return {};
  const draw = view(ctx), blocked = new Set(), t = ctx.t;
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
    if (ctx.plaza || ctx.vuelo) return;
    panel.hidden = !panel.hidden;
    if (ctx.drive) {
      ctx.netOpen=!panel.hidden;
      (panel.hidden ? document.querySelector('.game-net') : panel.querySelector('button')).focus();
    }
  };
  panel.onkeydown = panel.onkeyup = e => e.stopPropagation();
  const form = add(panel,'div');
  add(form,'p','Spelers kunnen elkaars IP-adres zien. Deel de link alleen met bekenden.', 'Los jugadores pueden ver sus direcciones IP. Comparte el enlace solo con conocidos.');
  function input(parent,nl,es,type='text') {
    const label = add(parent,'label'); label.style.display = 'block';
    add(label,'span',nl,es);
    const e = add(label,'input'); e.type = type; e.autocomplete = 'off'; e.style.cssText = 'display:block;margin:4px auto;padding:6px;width:95%';
    return e;
  }
  const name = input(form,'Naam','Nombre'); name.maxLength = 20;
  const details = add(form,'details'); add(details,'summary','Eigen TURN-server (optioneel)','Servidor TURN propio (opcional)');
  const url = input(details,'Adres (turn: of turns:)','Dirección (turn: o turns:)');
  const user = input(details,'Gebruiker','Usuario'), password = input(details,'Wachtwoord','Contraseña','password');
  const join = add(form,'button','Verbinden','Conectar');
  const online = add(panel,'div'); online.hidden = true;
  const share = add(online,'button','Link delen','Compartir enlace');
  const link = add(online,'input'); link.readOnly = true; link.hidden = true;
  const leave = add(online,'button','Verlaten','Salir');
  ctx.net.enSala = () => !!session || leave.disabled;
  const list = add(online,'div'), text = add(panel,'p'); text.setAttribute('role','status');
  const messages = () => ({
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
    if (ctx.plaza || ctx.vuelo) return;
    if (!goodName(name.value.trim())) return status('name');
    const urls = url.value.trim();
    if (urls && !/^turns?:[a-z0-9.-]+(:\d{1,5})?(\?transport=(udp|tcp))?$/i.test(urls)) return status('turn');
    try {
      const hash = invite(location.hash);
      const turn = urls ? [{urls, username:user.value, credential:password.value}] : undefined;
      history.replaceState(null,'',invitation(location.href,hash)); link.value = location.href; link.hidden = true;
      session = connect(ctx,hash,name.value.trim(),turn,blocked,status);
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
  addEventListener('pagehide', () => { if (session) leave.click(); });
  return {
    toggle: () => open.click(),
    get session() { return ctx.test ? session : undefined; },
    ...(ctx.test ? { draw } : {}),
    update() {
      if (!session) return;
      session.update(); draw();
      if (performance.now() < refresh) return;
      refresh = performance.now()+300;
      const key = ctx.lang + ctx.net.hostId + [...ctx.peers.keys()].join();
      if (key === prev) return;
      prev = key; list.replaceChildren();
      for (const [id,p] of ctx.peers) {
        const row = add(list,'div');
        const label = add(row,'span'); label.style.color = p.color;
        label.textContent = p.name + (ctx.net.hostId === id ? ' ★ ' : ' ');
        const block = add(row,'button'); block.textContent = t('Blokkeren','Bloquear');
        block.onclick = () => session.block(id);
      }
    },
  };
}
