import { people } from '../models/people.js';
import { Match, KICK, TEAMS, toWorld, toLocal, gameYaw, clamp } from '../futbol/model.js';
import { Session } from '../futbol/session.js';
import { venue } from '../futbol/pitch.js';

const css = `
.futbol-panel:not([hidden]){pointer-events:auto;position:fixed;inset:0;z-index:9;background:#0218229c;display:grid;place-items:center;padding:14px;font:600 15px/1.4 system-ui;color:#f5faf8}
.futbol-panel article{width:min(480px,92vw);background:#073442f5;padding:18px;border-radius:22px;max-height:90dvh;overflow:auto}
.futbol-panel h2{color:#83f4dc;font-size:21px;margin:6px 0 12px}
.futbol-panel p{white-space:pre-line;font-weight:450;margin:6px 0}
.futbol-panel button{cursor:pointer;color:inherit;font:inherit;border:1px solid #ffffff30;background:#073442;padding:9px 13px;min-height:42px;border-radius:14px;margin:3px}
.futbol-panel button:is(:hover,:focus-visible){background:#176253;outline:2px solid #83f4dc}
.futbol-panel button:first-child{float:right}
.futbol-stage{display:none;position:fixed;inset:0;pointer-events:none;z-index:6;font:700 15px/1.3 system-ui;color:#fff}
.futbol-stage.on{display:block}
.futbol-info{position:absolute;top:calc(env(safe-area-inset-top) + 56px);left:50%;transform:translateX(-50%);background:#073442e6;border:1px solid #ffffff30;border-radius:18px;padding:5px 6px 5px 14px;display:flex;gap:12px;align-items:center;white-space:nowrap;max-width:94vw;font:700 15px/1.3 system-ui}
.futbol-info span{overflow:hidden;text-overflow:ellipsis;min-width:0}
.futbol-info b{color:#ffce7a;flex:none;font-variant-numeric:tabular-nums}
.futbol-info i{font:500 12px/1.3 system-ui;color:#cfe8e3;font-style:normal}
.futbol-stop{pointer-events:auto;flex:none;background:#742e35d9;border:1px solid #ffffff40;border-radius:14px;padding:7px 12px;min-height:38px;color:#fff;font:700 15px/1.3 system-ui;cursor:pointer}
.futbol-shout{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font:800 clamp(28px,6vw,54px)/1 system-ui;color:#fff;text-shadow:0 2px 0 #073442,0 0 18px #073442;opacity:0;pointer-events:none}
.futbol-shout.on{animation:futbol-shout 3s ease-out both}
.futbol-shout.hold{animation:futbol-in .35s ease-out both}
.futbol-shout.fade{animation:futbol-out .5s ease-out both}
@keyframes futbol-shout{0%{opacity:0;transform:translate(-50%,-50%) scale(.6)}10%{opacity:1;transform:translate(-50%,-50%) scale(1.08)}20%{transform:translate(-50%,-50%) scale(1)}85%{opacity:1}100%{opacity:0}}
@keyframes futbol-in{from{opacity:0;transform:translate(-50%,-50%) scale(.6)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
@keyframes futbol-out{from{opacity:1}to{opacity:0}}
.futbol-stick{display:none;position:absolute;left:max(18px,env(safe-area-inset-left));bottom:calc(34px + env(safe-area-inset-bottom));width:128px;height:128px;border-radius:50%;background:#09283880;border:2px solid #ffffff70;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent}
.futbol-stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:#e8f4f0cc;pointer-events:none}
.futbol-kick{display:none;position:absolute;right:max(18px,env(safe-area-inset-right));bottom:calc(40px + env(safe-area-inset-bottom));width:92px;height:92px;border-radius:50%;background:#ffce7ad9;color:#082e39;border:3px solid #fff;font:800 16px system-ui;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent}
.futbol-kick:active{background:#fff}
.futbol-charge{position:absolute;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);width:160px;height:10px;border-radius:6px;background:#073442cc;overflow:hidden;opacity:0}
.futbol-charge.on{opacity:1}
.futbol-charge b{display:block;height:100%;width:0;background:#ffce7a}
@media (pointer:coarse){.futbol-stick,.futbol-kick{display:block}.futbol-info{top:calc(env(safe-area-inset-top) + 64px)}}
#hud:has(.futbol-stage.on) :is(.drive-pad,.game-context),#hud:has(.futbol-panel:not([hidden])) :is(.drive-pad,.game-context){visibility:hidden}
#hud:has(.futbol-panel:not([hidden])) :is(.futbol-stick,.futbol-kick,.futbol-charge){visibility:hidden}
body:has(.futbol-stage.on) #bronnen{display:none}
`;
const SHIRT = ['#f2c23e', '#2e6fd6'], KEEPER_SHIRT = ['#44b36b', '#f07d3a'];
// Aspectos fijos de la IA; las personas conectadas sacan el suyo de su id.
const LOOK = [21, 34, 47, 55, 12, 60];
const hash = (s) => Array.from(s).reduce((v, c) => (v * 33 + c.charCodeAt(0)) % 997, 0);
const hyp = Math.hypot;
const KEYS = ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft'];
const two = (n) => String(n).padStart(2, '0');

export function create(ctx) {
  const { player: p, camera, bus, t, input } = ctx;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  // El lugar lo reserva main.js antes de colocar los accesorios.
  const spot = ctx.pitchSpot,
    ground = ctx.drive.space.ground,
    place = venue(ctx, spot, ground);
  // Reserva para la cancha: la vida de la isla (gente y animales) no aparece ni pasea en la arena.
  (ctx.quiet ??= []).push({ x: spot.x, z: spot.z, r: 17 });
  ctx.drive.space.addTrees(place.posts.map(({ x, z }) => ({ x, z, r: 0.08 })));
  let crowd;
  people(ctx, 14).then((v) => (crowd = v));
  const match = new Match(), session = new Session(match);
  const myId = () => ctx.net.id ?? 'ik';
  const w = () => ({
    play: t('Voetballen', 'Jugar'),
    again: t('Nog een keer', 'Otra vez'),
    exit: t('Stoppen', 'Salir'),
    stop: t('Stoppen', 'Parar'),
    kick: t('Schop', 'Patear'),
    title: 'Fútbol playa · Spratt Bight',
    intro: t('Drie tegen drie op het zand van Spratt Bight. Wint het eerste team dat drie doelpunten maakt, of wie na twee minuten voorstaat. Maximaal zes spelers, inclusief keepers. De rest kijkt toe.', 'Tres contra tres en la arena de Spratt Bight. Gana el primer equipo que haga tres goles, o quien va ganando a los dos minutos. Juegan hasta seis personas, incluidos los arqueros. Las demás pueden mirar.'),
    keys: t('WASD bewegen · Shift rennen · Spatie: inhouden is schieten, tikken is passen · F passen · Esc stoppen', 'WASD mueve · Shift corre · Espacio: mantén para tirar, toca para pasar · F pase · Esc salir'),
    stopText: t('Je bent gestopt met voetballen.', 'Dejaste de jugar fútbol.'),
    online: (n) => t(`${n} vriend(en) online.`, `${n} en línea.`),
    win: (team, a, b) => (team < 0 ? t(`Gelijkspel ${a} · ${b}`, `Empate ${a} · ${b}`) : t(`${['Geel', 'Blauw'][team]} wint ${a} · ${b}`, `Ganó ${TEAMS[team]} ${a} · ${b}`)),    team: (i) => t(['Geel', 'Blauw'][i], TEAMS[i]),
  });
  const panel = document.createElement('div');
  panel.className = 'futbol-panel';
  panel.hidden = true;
  const card = document.createElement('article');
  card.role = 'dialog';
  card.tabIndex = -1;
  panel.append(card);
  const stage = document.createElement('div');
  stage.className = 'futbol-stage';
  stage.tabIndex = -1;
  const info = document.createElement('div');
  info.className = 'futbol-info';
  const infoTeams = document.createElement('span'), infoTime = document.createElement('b'), infoKeys = document.createElement('i');
  const stopButton = document.createElement('button');
  stopButton.className = 'futbol-stop';
  info.append(infoTeams, infoTime, infoKeys, stopButton);
  const shoutEl = document.createElement('div');
  shoutEl.className = 'futbol-shout';
  const stick = document.createElement('div');
  stick.className = 'futbol-stick';
  const knob = document.createElement('i');
  stick.append(knob);
  const kickButton = document.createElement('button');
  kickButton.className = 'futbol-kick';
  const charge = document.createElement('div');
  charge.className = 'futbol-charge';
  const chargeBar = document.createElement('b');
  charge.append(chargeBar);
  stage.append(info, shoutEl, stick, kickButton, charge);
  ctx.hud.append(panel, stage);

  // Palanca táctil: dirección y fuerza según cuánto se aleje el dedo del centro.
  const touch = { x: 0, y: 0, id: null, kick: null };
  const stickMove = (e) => {
    const r = stick.getBoundingClientRect();
    touch.x = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1, 1);
    touch.y = clamp(-(e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
    knob.style.transform = `translate(${touch.x * 36}px,${-touch.y * 36}px)`;
  };
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (touch.id !== null) return;
    if (e.isTrusted) stick.setPointerCapture(e.pointerId);
    touch.id = e.pointerId;
    stickMove(e);
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === touch.id) stickMove(e);
  });
  addEventListener('pointerup', (e) => {
    if (e.pointerId === touch.id) {
      touch.id = null;
      touch.x = touch.y = 0;
      knob.style.transform = '';
    }
    if (e.pointerId === touch.kick) touch.kick = null;
  });
  kickButton.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (touch.kick !== null) return;
    if (e.isTrusted) kickButton.setPointerCapture(e.pointerId);
    touch.kick = e.pointerId;
  });

  let playing = false,
    lastFocus = null,
    pressing = false,
    pressAt = 0,
    sentAt = 0,
    lastPhase = null,
    joinAt = -1,
    waitUntil = 0,
    blocked = false,
    shown = false;
  const near = () => !p.busy && !p.passenger && p.vehicle === 'voet' && p.mode === 'voet' && hyp(p.x - spot.x, p.z - spot.z) < 16;
  const notify = (text) => bus.emit('notify', { text });

  let clockRate = null;
  function show(build, pauseWorld = true) {
    if (panel.hidden) lastFocus = document.activeElement;
    panel.hidden = false;
    card.replaceChildren();
    ctx.paused = pauseWorld;
    // Solo jugando a solas se para el reloj del mundo mientras se elige; después sigue.
    if (pauseWorld && ctx.net.host && !ctx.peers.size && clockRate === null) {
      clockRate = ctx.clock.rate;
      ctx.clock.rate = 0;
    }
    build();
    card.querySelectorAll('button')[1]?.focus();
  }
  function hide() {
    panel.hidden = true;
    ctx.paused = false;
    if (clockRate !== null) {
      ctx.clock.rate = clockRate;
      clockRate = null;
    }
    lastFocus?.focus?.();
    lastFocus = null;
  }
  function button(label, fn, parent = card) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => fn();
    parent.append(b);
    return b;
  }
  function text(label, parent = card) {
    const e = document.createElement('p');
    e.textContent = label;
    parent.append(e);
    return e;
  }
  function heading(label) {
    const h = document.createElement('h2');
    h.textContent = label;
    card.append(h);
  }
  function cancel() {
    touch.id = touch.kick = null;
    touch.x = touch.y = 0;
    knob.style.transform = '';
    pressing = false;
    blocked = !!input.handbrake;
    charge.classList.remove('on');
  }
  for (const type of ['pointercancel','lostpointercapture']) addEventListener(type, e => {
    if (e.pointerId === touch.id || e.pointerId === touch.kick) cancel();
  });
  addEventListener('blur', cancel);

  // La velocidad de la pose normal es escalar; se proyecta en los ejes de la cancha.
  function pose(id) {
    const o = ctx.peers.get(id);
    if (o?.mode !== 'futbol' || o.vehicle !== 'voet' || !Number.isFinite(o.yaw) ||
        !Number.isFinite(o.speed) || o.speed < 0 || o.speed > 6.21) return null;
    const {u,v} = toLocal(spot,o.x,o.z);
    if (!(Math.abs(u) <= 12.8 && Math.abs(v) <= 8.8)) return null;
    const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
    const facing = Math.atan2(fx*spot.vx + fz*spot.vz, fx*spot.ux + fz*spot.uz);
    return {id,u:clamp(u,-12,12),v:clamp(v,-8,8),facing,speed:o.speed,vx:o.speed*Math.cos(facing),vz:o.speed*Math.sin(facing)};
  }
  function humans() {
    const ids = [...ctx.peers.keys()].filter(id => pose(id));
    if (playing) ids.push(myId());
    return ids;
  }
  let relayPanel = false, retry = 0, confirming = false;
  const suspended = () => !!session.relay || confirming || !!session.awaitCommit;
  const leader = () => playing && !session.relay && session.owner === myId();
  function hold(dt) {
    cancel();
    p.speed = 0;
    shoutEl.hidden = true;
    if (!relayPanel) {
      relayPanel = true;
      retry = 0;
      show(() => {
        button('×', () => stop()).setAttribute('aria-label', t('Sluiten','Cerrar'));
        heading(t('Wedstrijd gepauzeerd','Partido en pausa'));
        text(t('We wachten tot iedereen dezelfde stand en hervatting bevestigt. Opnieuw beginnen kan alleen samen.',
          'Esperamos que todos confirmen el marcador y la reanudación. Para empezar de cero deben aceptar todos.'));
        const restart = button(w().again, () => {
          if (session.requestRestart()) {
            restart.textContent = t('In afwachting','Esperando al resto');
            restart.disabled = true;
          }
        });
        restart.hidden = !session.relay;
        button(w().exit, () => stop(w().stopText));
      }, false);
    }
    const option = card.querySelectorAll('button')[1];
    if (option && (!session.relay || session.relay.proposal)) {
      if (document.activeElement === option) card.querySelector('button:last-child')?.focus();
      option.hidden = true;
    }
    retry -= dt;
    if (retry <= 0) {
      retry = .25;
      if (confirming) publish();
      else {
        const vote = session.vote(humans());
        if (vote) ctx.net.send('futbol:relay2',vote);
      }
    }
    draw(dt);
  }
  const waiting = () => playing && waitUntil > 0;
  function waitForSlot() {
    if (!waitUntil) waitUntil = match.clock + 8;
    joinAt = -1;
    match.myId = myId();
    match.me = null;
    const at = toWorld(spot,0,7);
    Object.assign(p,at,{y:ground(at.x,at.z),speed:0});
    cancel();
  }
  function publish() {
    if (!leader()) return;
    sentAt = match.clock;
    const state = session.state();
    if (ctx.peers.size) ctx.net.send('futbol:state2',state);
  }
  const full = () => notify(t('De teams zijn vol. Je kunt toekijken.', 'Los equipos están completos. Puedes mirar.'));
  function open() {
    if (!near()) return false;
    show(() => {
      button('×', hide).setAttribute('aria-label', t('Sluiten', 'Cerrar'));
      heading(w().title);
      text(w().intro);
      if (ctx.peers.size) text(w().online(ctx.peers.size));
      button(w().play, () => start());
    });
    return true;
  }
  function start() {
    if (!panel.hidden) hide();
    if (ctx.paused || !near() || ctx.netOpen || ctx.interiors?.near() || ctx.busride?.canBoard()) return false;
    const ids = humans();
    session.reconcile(ids);
    if (session.owner && match.humans.length >= 6) { full(); return false; }
    if (session.owner && match.phase === 'end') return false;
    playing = true;
    cancel();
    lastPhase = null;
    if (ids.length) waitForSlot();
    else session.begin(myId());
    Object.assign(p, { busy: 'futbol', mode: 'futbol', vehicle: 'voet', speed: 0 });
    stage.classList.add('on');
    stage.focus({preventScroll:true});
    stopButton.onclick = () => stop(w().stopText);
    translate();
    fitCamera();
    return true;
  }
  function stop(reason = '') {
    if (!playing) return;
    playing = false;
    confirming = relayPanel = false;
    waitUntil = 0;
    cancel();
    session.reconcile(humans());
    match.me = null;
    stage.classList.remove('on');
    shoutEl.classList.remove('on', 'hold', 'fade');
    // Se queda a un costado de la cancha, junto al letrero, mirando la arena.
    const at = toWorld(spot, 3.5, 8);
    Object.assign(p, { busy: false, mode: 'voet', vehicle: 'voet', speed: 0, x: at.x, z: at.z, yaw: gameYaw(spot, -Math.PI / 2) });
    p.y = ground(at.x, at.z);
    panel.hidden = true;
    hide();
    if (reason) notify(reason);
  }
  function results() {
    shoutEl.hidden = true;
    show(() => {
      button('×', () => stop()).setAttribute('aria-label', t('Sluiten', 'Cerrar'));
      heading(w().win(match.winner ?? -1, match.score[0], match.score[1]));
      button(w().again, () => again());
      button(w().exit, () => stop(w().stopText));
    });
  }
  function again() {
    hide();
    if (leader()) {
      session.restart();
      publish();
      lastPhase = null;
      silence();
    } else ctx.net.send('futbol:again2', session.command());
  }
  function translate() {
    infoTeams.textContent = `${w().team(0)} ${match.score[0]} · ${match.score[1]} ${w().team(1)}`;
    stopButton.textContent = w().stop;
    kickButton.textContent = w().kick;
    infoKeys.textContent = playing && !matchMedia('(pointer: coarse)').matches ? w().keys : '';
  }
  bus.on('lang', translate);

  // Gritos desde la cancha: siempre en español, como todo lo que se oye en el mundo. Un gol o el
  // final se queda en pantalla hasta que pasa la celebración; los demás se van solos.
  function shout(words, hold = false) {
    shoutEl.hidden = false;
    shoutEl.textContent = words;
    shoutEl.classList.remove('on', 'hold', 'fade');
    void shoutEl.offsetWidth;
    shoutEl.classList.add(hold ? 'hold' : 'on');
  }
  function silence() {
    if (!shoutEl.classList.contains('hold')) return;
    shoutEl.classList.remove('hold');
    shoutEl.classList.add('fade');
  }
  function announce(events) {
    for (const e of events) {
      if (e.kind === 'play') shout('¡Vamos!');
      else if (e.kind === 'goal') shout(e.team === match.me?.team ? '¡Goooool!' : `¡Gol de ${TEAMS[e.team]}!`, true);
      else if (e.kind === 'out') shout(`Saque para ${TEAMS[e.team]}`);
      else if (e.kind === 'save') shout('¡Atajada!');
    }
  }

  // Canales distintos para que un cliente antiguo no interprete la nueva estructura.
  function incoming({type,from,data:d}) {
    if (!type?.startsWith('futbol:') || !d || !pose(from)) return;
    const ids = humans();
    session.reconcile(ids);
    if (type === 'futbol:relay2') {
      if (playing && session.collect(from,d,ids)) {
        confirming = true;
        publish();
      }
      return;
    }
    if (confirming && type !== 'futbol:ack2') return;
    if (type === 'futbol:state2') {
      const previous = match.phase;
      if (!session.receive(from,d,myId(),ids) || !playing) return;
      if (!match.me && match.humans.length === 6) { stop(); full(); return; }
      if (!match.me) {
        if (!waiting()) waitForSlot();
        return;
      }
      waitUntil = 0;
      if (d.offer && (d.offer.grant ? d.offer.id === myId() : d.ids.includes(myId())))
        ctx.net.send('futbol:seat2',session.command());
      if (d.pending) ctx.net.send('futbol:ack2',session.command());
      if (previous === match.phase) return;
      if (d.ph === 'goal') announce([{kind:'goal', team:d.ls}]);
      else if (d.ph === 'out') announce([{kind:'out', team:d.out[0]}]);
      else if (d.ph === 'play') announce([{kind:'play'}]);
      if (previous === 'end' && !panel.hidden) hide();
      return;
    }
    if (!leader() || d.owner !== myId() || d.round !== session.round) return;
    if (type === 'futbol:join2' && match.phase !== 'end' && session.join(from,d)) {
      publish();
    } else if (type === 'futbol:seat2' && session.offer && ids.includes(session.offer.id) &&
        match.humans.every(id=>ids.includes(id)) && session.admit(from,d)) {
      publish();
    } else if (type === 'futbol:ack2') {
      if (session.ack(from,d) && !session.pending) {
        confirming = false;
        publish();
      }
    } else if (type === 'futbol:again2' && match.phase === 'end' && session.accept(from,d)) {
      again();
    } else if (type === 'futbol:kick2' && match.phase === 'play') {
      const q = match.slotOf(from), o = pose(from);
      if (!q || !Number.isFinite(d.p) || d.p < 0 || d.p > 1 || ![0,1].includes(d.s) ||
          !Array.isArray(d.pose) || d.pose.length !== 5 || !d.pose.every(Number.isFinite)) return;
      const [u,v,facing,vu,vv] = d.pose, speed = hyp(vu,vv);
      // La pose interpolada de red lleva unos 150 ms de retraso. El toque trae la pose
      // de ese instante, no la dirección corregida por la ayuda de puntería.
      if (Math.abs(u)>12 || Math.abs(v)>8 || Math.abs(facing)>6.29 || speed>6.21 ||
          hyp(u-o.u,v-o.v)>1.65 || !match.reach({...q,u,v}) || !session.accept(from,d)) return;
      Object.assign(q,{u,v,facing,vu,vv,speed});
      match.humanKick(q,{power:d.p,shot:d.s===1});
    }
  }
  bus.on('net:msg', incoming);

  function doKick(power, shot) {
    const q = match.me;
    if (suspended() || !q || !match.reach(q)) return false;
    if (leader()) return match.humanKick(q,{power,shot});
    return ctx.net.send('futbol:kick2', {...session.command(),p:power,s:shot ? 1 : 0,
      pose:[q.u,q.v,q.facing % (2*Math.PI),q.vu,q.vv]});
  }
  function pollKick() {
    const down = !!input.handbrake || touch.kick !== null;
    if (blocked) { blocked = down; return; }
    if (down && !pressing) {
      pressing = true;
      pressAt = match.clock;
    }
    if (pressing) {
      const held = match.clock - pressAt;
      charge.classList.add('on');
      chargeBar.style.width = `${Math.round(Math.min(1, held) * 100)}%`;
      if (!down) {
        pressing = false;
        charge.classList.remove('on');
        const shot = held >= KICK.tap;
        doKick(shot ? clamp((held - 0.2) / KICK.charge, 0.25, 1) : 0.3, shot);
      }
    }
    if (input.action && !pressing) doKick(0.3, false);
  }
  function pad(edge) {
    if (ctx.netOpen) return;
    if (edge(1) || edge(9)) {
      if (playing) stop(w().stopText); else hide();
      return;
    }
    if (panel.hidden) return;
    const buttons = [...card.querySelectorAll('button:not([hidden]):enabled')];
    const current = buttons.indexOf(document.activeElement);
    if (edge(12) || edge(13) || edge(14) || edge(15)) {
      const direction = edge(12) || edge(14) ? -1 : 1;
      buttons[(current + direction + buttons.length) % buttons.length].focus();
    } else if (edge(0)) {
      buttons[current]?.click();
      blocked = true;
    }
  }
  addEventListener('keydown', (e) => {
    if (!panel.hidden && e.code === 'Tab') {
      e.preventDefault();
      const buttons = [...card.querySelectorAll('button:not([hidden]):enabled')];
      const i = buttons.indexOf(document.activeElement);
      buttons[(Math.max(i, e.shiftKey ? 0 : -1) + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      return;
    }
    if (!panel.hidden && e.code === 'Escape') {
      e.stopImmediatePropagation();
      if (playing) stop(); else hide();
      return;
    }
    if (!playing || !panel.hidden || ctx.netOpen || e.repeat || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') {
      e.stopImmediatePropagation();
      stop(w().stopText);
    } else if (e.code === 'Space' || KEYS.includes(e.code)) e.preventDefault();
  }, true);

  // Cámara: por encima de la cancha, desde tierra adentro en horizontal y detrás del arco oeste en
  // vertical; la distancia es la justa para que la cancha entera quepa en la pantalla.
  const keys = [[-10.5, -6.5, 0], [10.5, -6.5, 0], [10.5, 6.5, 0], [-10.5, 6.5, 0], [-10, 0, 1.4], [10, 0, 1.4]];
  const v = new ctx.THREE.Vector3();
  let fitDist = 30, fitDir = { x: 0, z: 1 }, fitEl = 0.8;
  function frames(dist, dir, el, box) {
    camera.position.set(spot.x + dir.x * Math.cos(el) * dist, spot.y + Math.sin(el) * dist, spot.z + dir.z * Math.cos(el) * dist);
    camera.lookAt(spot.x, spot.y + 1, spot.z);
    camera.updateMatrixWorld();
    for (const [u, vv, y] of keys) {
      const at = toWorld(spot, u, vv);
      v.set(at.x, ground(at.x, at.z) + y, at.z).project(camera);
      if (Math.abs(v.x) > 0.92 || v.y < box[0] || v.y > box[1]) return false;
    }
    return true;
  }
  function fitCamera() {
    const portrait = camera.aspect < 0.8;
    fitDir = portrait ? { x: -spot.ux, z: -spot.uz } : { x: spot.vx, z: spot.vz };
    fitEl = portrait ? 0.98 : 0.82;
    const box = portrait ? [-0.52, 0.58] : [-0.78, 0.72];
    let lo = 6, hi = 120;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      if (frames(mid, fitDir, fitEl, box)) hi = mid;
      else lo = mid;
    }
    fitDist = hi;
  }
  addEventListener('resize', () => { if (playing) fitCamera(); });
  function updateCamera() {
    const f = spot;
    camera.position.set(f.x + fitDir.x * Math.cos(fitEl) * fitDist, spot.y + Math.sin(fitEl) * fitDist, f.z + fitDir.z * Math.cos(fitEl) * fitDist);
    camera.lookAt(f.x, spot.y + 1, f.z);
  }
  // Mando local en coordenadas de cancha: WASD, flechas, mando o palanca, respecto a la cámara.
  // La magnitud es la fuerza de la palanca (en el teclado es 1).
  function localInput() {
    const ix = clamp((input.steer ?? 0) + touch.x, -1, 1), iy = clamp((input.throttle ?? 0) - (input.brake ?? 0) + touch.y, -1, 1);
    const m = hyp(ix, iy);
    if (m < 0.08) return null;
    camera.getWorldDirection(v);
    const l = hyp(v.x, v.z) || 1, fx = v.x / l, fz = v.z / l, rx = -fz, rz = fx;
    const mx = fx * iy + rx * ix, mz = fz * iy + rz * ix;
    return { u: mx * spot.ux + mz * spot.uz, v: mx * spot.vx + mz * spot.vz, run: !!input.run || (touch.id !== null && m > 0.9) };
  }

  // Dibuja a los jugadores con la biblioteca de personas y el balón en su sitio.
  const spectators = [
    { u: -6.2, v: 8.1, look: 28 },
    { u: 6.6, v: 8.4, look: 41 },
  ];
  const facingYaw = (a) => Math.atan2(spot.ux * Math.cos(a) + spot.vx * Math.sin(a), spot.uz * Math.cos(a) + spot.vz * Math.sin(a));
  function draw(dt) {
    if (!crowd) return;
    const height = (u, vv) => {
      const at = toWorld(spot, u, vv);
      return ground(at.x, at.z);
    };
    if (session.owner) {
      const celebrating = match.phase === 'goal';
      // Las demás personas en la cancha las dibuja la vista de red (peerStep presta camiseta y paso).
      for (const q of match.players) {
        if (q.human && (!playing || q.human !== myId())) continue;
        const at = toWorld(spot, q.u, q.v);
        crowd.add({ id: 'futbol:' + q.index, x: at.x, y: height(q.u, q.v), z: at.z, yaw: facingYaw(q.facing), look: q.human ? hash(q.human) : LOOK[q.index % LOOK.length], shirt: q.role === 'keeper' ? KEEPER_SHIRT[q.team] : SHIRT[q.team], clip: celebrating && match.lastScore === q.team ? 'wave' : q.clip, speed: q.speed, phase: q.index });
      }
      const b = match.ball;
      place.ball(b.u, b.v, b.y, b.vu, b.vv, dt);
    } else place.ball(0, 0, 0.22, 0, 0, 0);
    if (place.group.visible)
      for (const g of spectators) {
        const at = toWorld(spot, g.u, g.v);
        crowd.add({ id: 'futbol:espectador' + g.look, x: at.x, y: height(g.u, g.v), z: at.z, yaw: facingYaw(-Math.PI / 2 + (g.u < 0 ? 0.35 : -0.35)), look: g.look, clip: playing && match.phase === 'goal' ? 'wave' : 'idle' });
      }
    crowd.flush(dt);
  }

  function update(dt) {
    place.update(camera);
    if (playing && session.owner === match.myId && match.me && match.myId !== myId()) {
      match.me.human = myId();
      session.owner = myId();
      match.setHumans(match.players.map(q => q.human).filter(Boolean), {me:myId()});
    }
    const present = humans();
    if (waiting() && (match.clock >= waitUntil || !present.some(id => id !== myId()) ||
        (session.owner && !present.includes(session.owner)))) {
      stop(t('Geen plek bevestigd. Probeer opnieuw.', 'No se confirmó tu puesto. Inténtalo de nuevo.'));
      return;
    }
    session.reconcile(present);
    if (!playing) {
      // Lejos de la cancha no se dibuja nada; una última pasada vacía apaga a los espectadores.
      if (place.group.visible) draw(dt);
      else if (shown) crowd?.flush(dt);
      shown = place.group.visible;
      return;
    }
    shown = true;
    if (suspended()) return hold(dt);
    if (relayPanel) {
      relayPanel = false;
      lastPhase = null;
      hide();
    }
    const frozen = ctx.paused && !ctx.peers.size;
    if (leader()) {
      const active = match.humans.filter(id => present.includes(id));
      const departed = active.length !== match.humans.length;
      if (departed || (session.offer && !present.includes(session.offer.id))) session.offer = null;
      match.setHumans(active, {me:myId()});
      if (departed || session.changed()) publish();
    } else if (session.owner && waiting() && match.clock >= joinAt) {
      ctx.net.send('futbol:join2',session.command());
      joinAt = match.clock + .3;
    }
    const peers = match.humans.map(pose).filter(Boolean);
    if (!frozen) {
      if (match.me && !ctx.paused && !ctx.netOpen) pollKick();
      else cancel();
      match.step(dt, {input:ctx.paused || ctx.netOpen ? null : localInput(), peers, remote:!leader()});
      announce(match.events);
      match.events.length = 0;
    }
    // Mi jugador en el mundo: posición y rumbo reales, para que los demás lo vean.
    const me = match.me;
    if (me) {
      const at = toWorld(spot, me.u, me.v);
      Object.assign(p, { x: at.x, z: at.z, yaw: gameYaw(spot, me.facing), speed: me.speed });
      p.y = ground(at.x, at.z);
    }
    if (leader() && (session.changed() || (ctx.peers.size && match.clock - sentAt > 0.1))) publish();
    updateCamera();
    const provisional = session.pending ? t('Voorlopig: ', 'Provisional: ') : '';
    infoTeams.textContent = waiting() ? t('Wachten op een plek', 'Esperando un puesto') :
      `${provisional}${w().team(0)} ${match.score[0]} · ${match.score[1]} ${w().team(1)}`;
    const left = Math.ceil(match.time);
    infoTime.textContent = `${Math.floor(left / 60)}:${two(left % 60)}`;
    if (!waiting() && match.phase === 'end' && !session.pending && lastPhase !== 'end') results();
    // El grito del gol o del final se apaga cuando pasa la celebración.
    if (lastPhase !== match.phase && (lastPhase === 'goal' || lastPhase === 'end')) silence();
    lastPhase = waiting() || (match.phase === 'end' && session.pending) ? null : match.phase;
    draw(dt);
  }
  return {
    update,
    pad,
    near,
    open,
    start,
    stop,
    spot,
    // Para la vista de red: la camiseta del equipo de quien juega y su paso durante el partido.
    peerStep(id) {
      const q = match.slotOf(id);
      if (!q || !session.owner) return null;
      return {shirt:q.role === 'keeper' ? KEEPER_SHIRT[q.team] : SHIRT[q.team],
        clip:match.phase === 'goal' && match.lastScore === q.team ? 'wave' : q.clip};
    },
    get panelOpen() { return !panel.hidden; },
    get playing() {
      return playing;
    },
    ...(ctx.test
      ? {
          match,
          state: () => ({
            playing,
            waiting: waiting(),
            suspended: suspended(),
            pending: session.pending,
            phase: match.phase,
            score: [...match.score],
            time: match.time,
            kickoff: match.kickoff,
            freeFor: match.freeFor,
            leader: leader(),
            humans: [...match.humans],
            me: match.me && { slot: match.me.index, team: match.me.team, u: match.me.u, v: match.me.v, facing: match.me.facing, speed: match.me.speed },
            ball: { u: match.ball.u, v: match.ball.v, y: match.ball.y, vu: match.ball.vu, vv: match.ball.vv, vy: match.ball.vy },
            players: match.players.map((q) => [q.human, q.team, q.role, Math.round(q.u * 100) / 100, Math.round(q.v * 100) / 100, Math.round(q.speed * 10) / 10]),
            busy: p.busy,
            mode: p.mode,
            camera: { dist: fitDist, portrait: camera.aspect < 0.8 },
          }),
          kick: (power, shot = true) => doKick(power, shot),
          place: (o) => match.place(o),
          step: (dt, n = 1) => {
            for (let i = 0; i < n; i++) update(dt);
          },
          humans,
        }
      : {}),
  };
}
