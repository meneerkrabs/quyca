import * as T from 'three';
import { people, PLAYER, dances } from '../models/people.js';
import { RHYTHMS, Game, round, calibrate as measure, spread, verdictWord, LANES } from '../baile/model.js';
import { band } from '../baile/music.js';
import { NAME, findSpot, venue } from '../baile/floor.js';

const css = `
.baile-panel:not([hidden]){pointer-events:auto;position:fixed;inset:0;z-index:9;background:#0218229c;display:grid;place-items:center;padding:14px;font:600 15px/1.4 system-ui;color:#f5faf8}
.baile-panel article{width:min(480px,92vw);background:#073442f5;padding:18px;border-radius:22px;max-height:90dvh;overflow:auto}
.baile-panel h2{color:#83f4dc;font-size:21px;margin:6px 0 12px}
.baile-panel p{white-space:pre-line;font-weight:450;margin:6px 0}
.baile-panel button,.baile-stop{cursor:pointer;color:inherit;font:inherit;border:1px solid #ffffff30;background:#073442;padding:9px 13px;min-height:42px;border-radius:14px;margin:3px}
.baile-panel button:is(:hover,:focus-visible){background:#176253;outline:2px solid #83f4dc}
.baile-panel button:disabled{opacity:.5}
.baile-panel button:first-child{float:right}
.baile-stage{display:none;position:fixed;inset:0;pointer-events:none;z-index:6;font:700 15px/1.3 system-ui;color:#fff}
.baile-stage.on{display:block}
.baile-lanes{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(560px,100vw);height:min(44vh,400px);pointer-events:none}
.baile-pads{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(560px,100vw);height:min(44vh,400px);display:grid;grid-template-columns:repeat(4,1fr);pointer-events:auto}
.baile-pads button{background:#ffffff00;border:0;border-left:1px solid #ffffff22;touch-action:none;-webkit-tap-highlight-color:transparent}
.baile-pads button:last-child{border-right:1px solid #ffffff22}
.baile-info{position:absolute;top:calc(env(safe-area-inset-top) + 56px);left:50%;transform:translateX(-50%);background:#073442e6;border:1px solid #ffffff30;border-radius:18px;padding:5px 6px 5px 14px;display:flex;gap:12px;align-items:center;white-space:nowrap;max-width:94vw;font:700 15px/1.3 system-ui}
.baile-info span{overflow:hidden;text-overflow:ellipsis;min-width:0}
.baile-info b{color:#ffce7a;flex:none;font-variant-numeric:tabular-nums}
.baile-stop{pointer-events:auto;flex:none;background:#742e35d9;border:1px solid #ffffff40;border-radius:14px;padding:7px 12px;min-height:38px;color:#fff;font:700 15px/1.3 system-ui;cursor:pointer}
#hud:has(.baile-stage.on) :is(.drive-pad,.game-context),#hud:has(.baile-panel:not([hidden])) :is(.drive-pad,.game-context){visibility:hidden}
body:has(.baile-stage.on) :is(#bronnen,.game-toast){display:none}
`;
const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 },
  PAD = [2, 3, 0, 1],
  LEAD = 0.8,
  COUNT_IN = 4;
// Personajes ficticios que están en el local.
const GUESTS = [
  { name: 'Carolina', look: 21, x: -1.1, z: -2.6 },
  { name: 'Yeimy', look: 34, x: 0.9, z: -2.7 },
  { name: 'Miguel', look: 47, x: 3.1, z: -2.2 },
];

export function create(ctx) {
  const { player: p, camera, bus, t, input } = ctx;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const spot = findSpot(ctx),
    // Reserva para el local: la vida de la isla (gente y animales) no aparece ni pasea en la pista.
    place = venue(ctx, spot),
    music = band({ enabled: () => (ctx.soundOn?.() ?? true) && !ctx.test });
  // Con margen: la cámara de grupo está a 7,3 m y la gente vaga 3 m alrededor de su sitio.
  (ctx.quiet ??= []).push({ x: spot.x, z: spot.z, r: 18 });
  let crowd;
  people(ctx, 12).then((v) => (crowd = v));
  const w = () => ({
    dance: t('Dansen', 'Bailar'),
    choose: t('Kies een ritme', 'Elige un ritmo'),
    how: t('Hoe wil je dansen?', '¿Cómo quieres bailar?'),
    solo: t('Alleen', 'Solo'),
    couple: t('Met twee', 'En pareja'),
    group: t('Met de groep', 'En grupo'),
    back: t('Terug', 'Volver'),
    stop: t('Stoppen', 'Parar'),
    calibrate: t('Vertraging meten', 'Calibrar el retraso'),
    delay: t('Vertraging', 'Retraso'),
    askWho: t('Wie vraag je?', '¿A quién invitas?'),
    nobody: t('Er is niemand in de buurt. Nodig iemand uit via Samen spelen.', 'No hay nadie cerca. Invita a alguien desde «Jugar juntos».'),
    fictional: t('personage, fictief', 'personaje ficticio'),
    waiting: (name) => t(`Wachten op ${name}…`, `Esperando a ${name}…`),
    begin: t('Beginnen', 'Empezar'),
    alone: t('Niemand doet mee. Alleen dansen?', 'Nadie se apuntó. ¿Bailas solo?'),
    cancel: t('Annuleren', 'Cancelar'),
    done: t('Klaar', 'Listo'),
    invite: (name, kind) => t(`${name} vraagt je om ${kind} te dansen.`, `${name} te invita a bailar ${kind}.`),
    yes: t('Ja', 'Sí'),
    no: t('Nee', 'No'),
    accepted: (name) => t(`${name}: ¡Vamos!`, `${name}: ¡Vamos!`),
    declined: (name) => t(`${name} wil nu niet.`, `${name} no quiere ahora.`),
    noAnswer: t('Geen antwoord.', 'Sin respuesta.'),
    left: (name) => t(`${name} is gestopt met dansen.`, `${name} dejó de bailar.`),
    count: t('Tel mee: 4, 3, 2, 1', 'Cuenta: 4, 3, 2, 1'),
    again: t('Nog een keer', 'Otra vez'),
    change: t('Ander ritme', 'Otro ritmo'),
    exit: t('Stoppen', 'Salir'),
    result: (kind, pct) => t(`${kind}: ${pct}%`, `${kind}: ${pct}%`),
    resultText: (pct) => (pct >= 90 ? t('¡Eso es! Je hebt het ritme te pakken.', '¡Eso es! Tienes el ritmo en el cuerpo.') : pct >= 70 ? t('Goed gedanst. Nog een rondje?', 'Bien bailado. ¿Otra ronda?') : t('Blijf oefenen, de puls helpt.', 'Sigue practicando, el pulso te guía.')),
    tap: t('Tik mee op de puls, acht keer.', 'Da ocho toques al ritmo del pulso.'),
    calibrated: (ms) => t(`Gemeten vertraging: ${ms} ms`, `Retraso medido: ${ms} ms`),
    unreliable: t('Meting niet betrouwbaar. Doe het nog eens.', 'No se pudo medir bien. Prueba otra vez.'),
    stopped: t('Je bent gestopt met dansen.', 'Dejaste de bailar.'),
  });
  const panel = document.createElement('div');
  panel.className = 'baile-panel';
  panel.hidden = true;
  const card = document.createElement('article');
  card.role = 'dialog';
  card.tabIndex = -1;
  panel.append(card);
  const stage = document.createElement('div');
  stage.className = 'baile-stage';
  const info = document.createElement('div');
  info.className = 'baile-info';
  const lanes = document.createElement('canvas');
  lanes.className = 'baile-lanes';
  const pads = document.createElement('div');
  pads.className = 'baile-pads';
  const stopButton = document.createElement('button');
  stopButton.className = 'baile-stop';
  stage.append(info, lanes, pads);
  ctx.hud.append(panel, stage);
  const padButtons = [];
  for (let i = 0; i < LANES; i++) {
    const b = document.createElement('button');
    b.dataset.lane = i;
    b.setAttribute('aria-label', `${i + 1}`);
    b.onpointerdown = (e) => {
      e.preventDefault();
      strike(i);
    };
    pads.append(b);
    padButtons.push(b);
  }
  const infoTitle = document.createElement('span'),
    infoScore = document.createElement('b'),
    infoCombo = document.createElement('span');
  info.append(infoTitle, infoScore, infoCombo, stopButton);
  let mode = null,
    pending = null,
    dialog = null,
    lastFocus = null,
    savedRate = null,
    offset = 0,
    party = null,
    beatShown = -1,
    accepted = null,
    drawn = false;
  // En modo test la prueba manda el reloj de la ronda (avanzar): ni el conductor ni un temporizador
  // lento de una máquina de CI cambian el puntaje. Fuera de la prueba vale el reloj real.
  let reloj = null;
  const ahora = () => reloj ?? performance.now() / 1000;
  // El reloj de la ronda: el de la prueba si manda, el del audio si suena (así la música y las
  // notas no se separan aunque el sonido arranque tarde) y si no el reloj real.
  const nowOf = (m) => (reloj !== null ? reloj - m.t0 : m.audio ? music.since() : performance.now() / 1000 - m.t0);
  const peerDance = new Map(),
    peerKind = new Map();
  try {
    offset = Number(localStorage.getItem('quyca.baile.offset')) || 0;
  } catch {}
  const saveOffset = () => {
    try {
      localStorage.setItem('quyca.baile.offset', String(offset));
    } catch {}
  };
  const notify = (text) => bus.emit('notify', { text });
  const near = () => !p.busy && p.mode === 'voet' && Math.hypot(p.x - spot.x, p.z - spot.z) < 9;
  const dancing = () => mode !== null;

  function show(build) {
    if (panel.hidden) {
      lastFocus = document.activeElement;
      if (ctx.net.host && !ctx.peers.size) {
        savedRate = ctx.clock.rate;
        ctx.clock.rate = 0;
      }
    }
    panel.hidden = false;
    card.replaceChildren();
    ctx.paused = true;

    build();
    card.focus();
  }
  function hide() {
    panel.hidden = true;
    dialog = null;
    ctx.paused = false;
    if (savedRate !== null && ctx.net.host) ctx.clock.rate = savedRate;
    savedRate = null;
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
  function open() {
    if (!near()) return false;
    show(() => {
      button('×', hide).setAttribute('aria-label', t('Sluiten', 'Cerrar'));
      heading(NAME);
      text(t('Fictieve bar op het strand van Spratt Bight. Kies een ritme en tel mee met de puls.', 'Bar ficticio en la playa de Spratt Bight. Elige un ritmo y cuenta con el pulso.'));
      text(w().choose);
      for (const [kind, r] of Object.entries(RHYTHMS)) button(`${r.name} · ${r.bpm} BPM`, () => how(kind));
      button(`${w().delay}: ${Math.round(offset * 1000)} ms · ${w().calibrate}`, calibrate);
    });
    return true;
  }
  function how(kind) {
    show(() => {
      button('×', hide).setAttribute('aria-label', t('Sluiten', 'Cerrar'));
      heading(RHYTHMS[kind].name);
      text(w().how);
      button(w().solo, () => start(kind, 'solo'));
      button(w().couple, () => partners(kind));
      button(w().group, () => invite(kind, null, true));
      button(w().back, () => open());
    });
  }
  function partners(kind) {
    show(() => {
      button('×', hide).setAttribute('aria-label', t('Sluiten', 'Cerrar'));
      heading(w().askWho);
      for (const g of GUESTS) button(`${g.name} · ${w().fictional}`, () => askNpc(kind, g));
      const peers = [...ctx.peers.values()].filter((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 25 && o.mode === 'voet');
      for (const o of peers) button(o.name, () => invite(kind, [...ctx.peers].find(([, q]) => q === o)[0]));
      if (!peers.length) text(w().nobody);
      button(w().back, () => how(kind));
    });
  }
  function askNpc(kind, g) {
    show(() => {
      heading(NAME);
      text(w().accepted(g.name));
    });
    setTimeout(() => start(kind, 'pareja', { npc: g.name }), ctx.test ? 0 : 1200);
  }
  function alone(kind) {
    show(() => {
      heading(w().alone);
      button(w().solo, () => start(kind, 'solo'));
      button(w().cancel, hide);
    });
  }
  function cancel() {
    if (pending) ctx.net.send('dance:cancel', { id: pending.id });
    const wait = accepted ?? dialog;
    if (wait) ctx.net.send('dance:no', { to: wait.from, id: wait.id });
    pending = accepted = null;
    hide();
  }
  function invite(kind, who, group = false) {
    const id = Math.random().toString(36).slice(2, 10);
    const votes = group ? new Map([...ctx.peers.keys()].map(key => [key, null])) : null;
    pending = { who, kind, id, votes, until: performance.now() + 15000 };
    if (!ctx.peers.size || ctx.net.send('dance:ask', { kind, to: who, group, spot: [Math.round(spot.x), Math.round(spot.z)], id }) === false) {
      pending = null;
      return group ? alone(kind) : notify(w().nobody);
    }
    show(() => {
      heading(NAME);
      if (votes) {
        pending.list = text('');
        pending.begin = button(w().begin, () => checkGroup(true));
        checkGroup();
      } else text(w().waiting(ctx.peers.get(who)?.name ?? '?'));
      button(w().cancel, cancel);
    });
  }
  function checkGroup(early = false) {
    const { votes, kind, id, until, list, begin } = pending;
    for (const key of votes.keys()) if (!ctx.peers.has(key)) votes.delete(key);
    const yes = [...votes.keys()].filter(key => votes.get(key));
    if (performance.now() < until && [...votes.values()].includes(null) && !(early && yes.length)) {
      list.textContent = [...votes].map(([key, vote]) => `${ctx.peers.get(key).name}: ${vote === null ? '…' : vote ? w().yes : w().no}`).join('\n');
      begin.disabled = !yes.length;
      return;
    }
    pending = null;
    if (!yes.length) {
      ctx.net.send('dance:cancel', { id });
      hide();
      if (votes.size) alone(kind);
      else notify(w().noAnswer);
      return;
    }
    // Una sola señal para todo el corro. La cuenta atrás absorbe el tiempo de transporte.
    const round = { kind, id, group: true, members: [ctx.net.id, ...yes], inicio: Date.now() + LEAD * 1000 };
    ctx.net.send('dance:start', round);
    start(kind, 'grupo', round);
  }
  function incoming({ type, from, data }) {
    const d = data ?? {};
    if (!ctx.peers.has(from)) return;
    const wait = accepted ?? dialog;
    if (type === 'dance:ask') {
      if ((d.to && d.to !== ctx.net.id) || !d.id || !Object.hasOwn(RHYTHMS, d.kind)) return;
      if (ctx.paused || p.busy || p.mode !== 'voet' || Math.hypot(p.x - spot.x, p.z - spot.z) > 25)
        return ctx.net.send('dance:no', { to: from, id: d.id });
      const name = ctx.peers.get(from).name;
      dialog = { from, id: d.id, kind: d.kind, group: !!d.group, until: performance.now() + 15000 };
      show(() => {
        heading(NAME);
        text(w().invite(name, RHYTHMS[d.kind].name));
        button(w().yes, () => {
          if (!dialog || expired(dialog)) return cancel();
          // El grupo puede decidir justo al vencer el plazo. Se reserva tiempo para la entrega.
          accepted = { ...dialog, until: dialog.group ? dialog.until + 5000 : performance.now() + 5000 };
          dialog = null;
          ctx.net.send('dance:yes', { kind: d.kind, to: from, group: !!d.group, id: d.id });
          show(() => {
            heading(NAME);
            text(w().waiting(name));
            button(w().cancel, cancel);
          });
        });
        button(w().no, cancel);
      });
    } else if (type === 'dance:cancel' && wait?.from === from && wait.id === d.id) {
      accepted = null;
      hide();
    } else if (type === 'dance:start' && Object.hasOwn(RHYTHMS, d.kind)) {
      if (!d.to) peerDance.set(from, d.kind);
      if (wait?.from !== from || d.id !== wait.id || d.kind !== wait.kind || expired(wait)) return;
      if (wait.group && d.group && Array.isArray(d.members) && d.members[0] === from && Number.isFinite(d.inicio)) {
        accepted = null;
        if (wait === dialog || !d.members.includes(ctx.net.id)) return hide();
        start(wait.kind, 'grupo', d);
      } else if (accepted && !wait.group && !d.group && d.to === ctx.net.id) {
        accepted = null;
        peerDance.set(from, d.kind);
        start(d.kind, 'pareja', { peer: from, follower: true });
      }
    } else if ((type === 'dance:yes' || type === 'dance:no') && pending && d.to === ctx.net.id && d.id === pending.id && performance.now() < pending.until) {
      const yes = type === 'dance:yes';
      if (yes && (d.kind !== pending.kind || !!d.group !== !!pending.votes)) return;
      if (pending.votes) {
        if (!pending.votes.has(from) || (yes && pending.votes.get(from) !== null)) return;
        pending.votes.set(from, yes);
        checkGroup();
      } else if (pending.who === from) {
        pending = null;
        if (!yes) {
          hide();
          return notify(w().declined(ctx.peers.get(from).name));
        }
        peerDance.set(from, d.kind);
        if (start(d.kind, 'pareja', { peer: from })) ctx.net.send('dance:start', { kind: d.kind, to: from, id: d.id });
      }
    } else if (type === 'dance:stop') {
      peerDance.delete(from);
      if (wait?.from === from || pending?.who === from) cancel();
      if (mode?.partner.peer === from) stop(w().left(mode.partner.name));
      else if (mode) mode.group = mode.group.filter(id => id !== from);
    }
  }
  bus.on('net:msg', incoming);
  bus.on('police', ({ kind } = {}) => {
    if (kind === 'arrest') stop();
  });
  addEventListener('pagehide', () => stop());

  // Posiciones en la tarima: sola en el centro mirando al público; en pareja cara a cara;
  // en grupo, un corro alrededor del centro.
  const PARTNER = { x: spot.x - 0.8, z: spot.z + 0.1 };
  // Quien acepta una invitación baila frente al centro, donde está quien invitó. Punto fijo: si se
  // derivara de la posición que llega por la red, la cámara caía al suelo cuando coincidían.
  const FOLLOWER = { x: spot.x - 1.4, z: spot.z };
  // Sitios del corro en grupo, en grados: en el ordenador la jugadora a la derecha (de perfil ante
  // la cámara) y las tres personas del local detrás; en el teléfono, vertical, la jugadora al fondo
  // mirando a la cámara y las demás delante y a los lados.
  const CIRCLE = [90, 170, 270, 10],
    CIRCLE_PHONE = [180, 120, 240, 150];
  const circle = () => (ctx.camera.aspect < 0.8 ? CIRCLE_PHONE : CIRCLE),
    ringR = () => (ctx.camera.aspect < 0.8 ? 1.1 : 2.1);
  const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  const gameYaw = (libraryYaw) => Math.atan2(-Math.sin(libraryYaw), -Math.cos(libraryYaw));
  function position(how, partner) {
    if (how === 'solo' || mode?.calibrating) return { x: spot.x, z: spot.z, yaw: Math.PI, face: 0 };
    if (how === 'pareja') {
      if (partner.follower) return { x: FOLLOWER.x, z: FOLLOWER.z, yaw: gameYaw(facing(FOLLOWER, spot)), face: facing(FOLLOWER, spot) };
      const face = facing(spot, PARTNER);
      return { x: spot.x, z: spot.z, yaw: gameYaw(face), face };
    }
    // En grupo con otras personas conectadas, cada cual ocupa un sitio distinto del corro.
    const members = partner.members ?? [ctx.net.id];
    const angle = (circle()[0] / 180 + 2 * members.indexOf(ctx.net.id) / members.length) * Math.PI,
      R = ringR();
    const x = spot.x + Math.sin(angle) * R, z = spot.z + Math.cos(angle) * R;
    return { x, z, yaw: gameYaw(facing({ x, z }, spot)), face: facing({ x, z }, spot) };
  }
  function start(kind, how, partner = {}) {
    if (!RHYTHMS[kind]) return false;
    // En modo test la ronda arranca con el reloj quieto: solo avanza cuando la prueba lo mande.
    reloj = ctx.test ? performance.now() / 1000 : null;
    const delay = (partner.inicio - Date.now()) / 1000;
    const lead = delay >= 0 && delay <= LEAD ? delay : LEAD;
    const r = round(kind),
      notes = r.notes.map((n) => ({ ...n, t: n.t + COUNT_IN * r.beat }));
    const pos = position(how, partner);
    Object.assign(p, pos, { busy: 'baile', mode: 'baile', vehicle: 'voet', speed: 0 });
    p.y = ctx.drive.space.ground(p.x, p.z) + 0.14;
    if (partner.peer) partner.name = ctx.peers.get(partner.peer)?.name ?? '?';
    mode = {
      kind, how, partner, group: partner.members?.filter(id => id !== ctx.net.id) ?? [], game: new Game(notes, offset), t0: ahora() + lead,
      at: performance.now(),
      audio: false,
      bpm: r.bpm, beat: r.beat, npc: partner.npc ? GUESTS.find((g) => g.name === partner.npc) : null, face: pos.face,
    };
    party = how === 'grupo' ? GUESTS : mode.npc ? [mode.npc] : null;
    hide();
    dialog = null;
    stage.classList.add('on');
    mode.title = RHYTHMS[kind].name + (partner.npc ? ' · ' + partner.npc : partner.peer ? ' · ' + (ctx.peers.get(partner.peer)?.name ?? '') : how === 'grupo' ? ' · ' + w().group : '');
    infoTitle.textContent = mode.title;
    stopButton.textContent = w().stop;
    stopButton.onclick = () => stop(w().stopped);
    mode.audio = music.start(kind, r.bpm, lead);
    if (ctx.peers.size) ctx.net.send('dance:start', { kind });
    beatShown = -1;
    return true;
  }
  function stop(reason = '') {
    if (!mode) return;
    const partner = mode.partner;
    mode = null;
    party = null;
    stage.classList.remove('on');
    music.stop();
    if (p.busy === 'baile') Object.assign(p, { busy: false, mode: 'voet', vehicle: 'voet', speed: 0 });
    if (ctx.peers.size) ctx.net.send('dance:stop', { to: partner?.peer ?? null });
    if (reason) notify(reason);
  }
  // `en` (segundos desde el inicio de la ronda) solo lo usa la prueba en modo test para tocar en
  // un tiempo exacto (la calibración); sin él vale el reloj de la ronda.
  function strike(lane, en) {
    if (!mode || mode.done) return;
    const now = en ?? nowOf(mode);
    mode.game.hit(lane, now);
    // La calibración mide el retraso real del dispositivo: sin sumar el retraso que ya estaba guardado.
    if (mode.calibrating) mode.taps.push(now);
  }
  addEventListener('keydown', (e) => {
    if (!mode || e.repeat || e.metaKey || e.altKey) return;
    if (e.code in KEYS) {
      e.preventDefault();
      strike(KEYS[e.code]);
    } else if (e.code === 'Escape') {
      e.stopImmediatePropagation();
      stop(w().stopped);
    } else if (e.code === 'Space' || e.code === 'KeyF') {
      if (mode.calibrating) return strike(1);
    }
  }, true);
  function calibrate() {
    const beats = 8,
      beat = 0.6;
    hide();
    if (ctx.test) reloj = performance.now() / 1000;
    Object.assign(p, { busy: 'baile', mode: 'baile', vehicle: 'voet', speed: 0, x: spot.x, z: spot.z, yaw: Math.PI });
    p.y = ctx.drive.space.ground(p.x, p.z);
    stage.classList.add('on');
    infoTitle.textContent = w().tap;
    // El botón guarda la medición; Esc cancela sin guardar.
    stopButton.textContent = w().done;
    const t0 = ahora() + LEAD;
    beatShown = -1;
    mode = { kind: 'cumbia', how: 'solo', partner: {}, group: [], calibrating: true, taps: [], beats: Array.from({ length: beats }, (_, i) => i * beat), t0, bpm: 100, beat, game: new Game([]), npc: null, face: 0, title: w().tap };
    stopButton.onclick = () => {
      const med = measure(mode.taps, mode.beats),
        ms = Math.round(med * 1000);
      // Solo se guarda una medición hecha: al menos cuatro pulsaciones y todas cerca de la misma
      // desviación. Si se tocó sin seguir el pulso, no se guarda y se avisa.
      const saved = mode.taps.length >= 4 && spread(mode.taps, mode.beats, med) <= 0.12;
      if (saved) {
        offset = Math.max(-0.25, Math.min(0.25, med));
        saveOffset();
      }
      stop();
      open();
      text(saved ? w().calibrated(ms) : w().unreliable);
    };
  }
  function results() {
    const { game: g, kind } = mode;
    stop();
    show(() => {
      heading(w().result(RHYTHMS[kind].name, g.percent) + ' · ' + t('combo', 'combo') + ' ' + g.maxCombo);
      text(w().resultText(g.percent));
      text(`${verdictWord.perfect} ${g.count.perfect} · ${verdictWord.good} ${g.count.good} · ${verdictWord.ok} ${g.count.ok} · ${verdictWord.miss} ${g.count.miss}`);
      button(w().again, () => start(kind, 'solo'));
      button(w().change, () => open());
      button(w().exit, hide);
    });
  }
  function pad() {
    const gp = navigator.getGamepads?.()?.[0];
    if (!gp || !mode) return;
    if (!mode.held) mode.held = [];
    PAD.forEach((b, lane) => {
      const down = gp.buttons[b]?.pressed;
      if (down && !mode.held[lane]) strike(lane);
      mode.held[lane] = down;
    });
  }
  const colors = ['#ff6b6b', '#ffce7a', '#83f4dc', '#9d8cff'];
  function outlined(c, text, x, y, size) {
    c.font = `bold ${size}px system-ui`;
    c.textAlign = 'center';
    c.lineWidth = Math.max(3, size / 6);
    c.strokeStyle = '#073442';
    c.strokeText(text, x, y);
    c.fillText(text, x, y);
  }
  function drawLanes(now) {
    const g = mode.game,
      W = lanes.clientWidth,
      H = lanes.clientHeight;
    if (W < 40 || H < 40) return;
    const c = lanes.getContext('2d');
    if (lanes.width !== W * devicePixelRatio || lanes.height !== H * devicePixelRatio) {
      lanes.width = W * devicePixelRatio;
      lanes.height = H * devicePixelRatio;
    }
    c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    c.clearRect(0, 0, W, H);
    const hit = H - Math.max(40, H * 0.14),
      laneW = W / LANES,
      phase = (((now / mode.beat) % 1) + 1) % 1,
      pulse = Math.max(0, 1 - phase * 1.6);
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(7,52,66,0)');
    bg.addColorStop(0.35, 'rgba(7,52,66,0.78)');
    bg.addColorStop(1, 'rgba(7,52,66,0.96)');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    for (let i = 1; i < LANES; i++) {
      c.fillStyle = '#ffffff1c';
      c.fillRect(i * laneW, 0, 1, H);
    }
    if (mode.calibrating) {
      const beat = Math.floor(now / mode.beat);
      // El metrónomo no hace clic antes del tiempo cero, durante la entrada.
      if (beat !== beatShown && beat >= 0 && beat < mode.beats.length) {
        beatShown = beat;
        music.click();
      }
      c.beginPath();
      c.arc(W / 2, H / 2, 30 + 50 * phase, 0, Math.PI * 2);
      c.fillStyle = `rgba(255,210,122,${0.15 + 0.85 * pulse})`;
      c.fill();
      c.fillStyle = '#fff';
      outlined(c, `${mode.taps.length}/8`, W / 2, H / 2 + 10, 34);
      return;
    }
    // Un receptor por carril; los cuatro latecen con cada tiempo y se encienden al golpear.
    for (let i = 0; i < LANES; i++) {
      const x = i * laneW + laneW / 2,
        recent = g.last && g.lastAt && now - g.lastAt < 0.25 && g.lastLane === i;
      c.beginPath();
      c.arc(x, hit, Math.min(24, laneW / 2 - 8), 0, Math.PI * 2);
      c.fillStyle = recent ? colors[i] : `rgba(255,255,255,${0.12 + 0.3 * pulse})`;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = recent ? '#fff' : colors[i];
      c.stroke();
      c.beginPath();
      c.arc(x, hit, Math.min(24, laneW / 2 - 8) + 4 + 10 * phase, 0, Math.PI * 2);
      c.strokeStyle = `rgba(255,210,122,${0.8 * pulse})`;
      c.lineWidth = 2;
      c.stroke();
    }
    for (const n of g.upcoming(now, 1.6)) {
      const y = hit - ((n.t - now) / 1.6) * (hit - 10);
      if (y < -20) continue;
      c.beginPath();
      c.arc(n.lane * laneW + laneW / 2, y, Math.min(22, laneW / 2 - 10), 0, Math.PI * 2);
      c.fillStyle = colors[n.lane];
      c.globalAlpha = n.state === 'miss' ? 0.25 : 0.95;
      c.fill();
      c.globalAlpha = 1;
    }
    if (g.last && now - g.lastAt < 0.7) {
      c.globalAlpha = Math.min(1, 2.5 * (1 - (now - g.lastAt) / 0.7));
      c.fillStyle = g.last === 'perfect' ? '#83f4dc' : g.last === 'good' ? '#ffce7a' : g.last === 'ok' ? '#fff' : '#ff6b6b';
      outlined(c, verdictWord[g.last], W / 2, hit - Math.min(60, H * 0.22), Math.min(30, W / 12));
      c.globalAlpha = 1;
    }
  }
  const expired = wait => performance.now() >= wait.until || !ctx.peers.has(wait.from);
  function update(dt) {
    place.update(camera);
    // Una invitación sin respuesta se cierra a los quince segundos o cuando la otra persona se va;
    // un sí mío sin confirmación, a los cinco.
    if (pending?.votes) {
      if (performance.now() >= pending.until || [...pending.votes.keys()].some(id => !ctx.peers.has(id))) checkGroup();
    } else if (pending && (performance.now() >= pending.until || !ctx.peers.has(pending.who))) {
      pending = null;
      hide();
      notify(w().noAnswer);
    }
    if ((dialog && expired(dialog)) || (accepted && expired(accepted))) {
      accepted = null;
      hide();
      notify(w().noAnswer);
    }
    if (!mode) {
      // Sin ronda no queda nadie en la pista: un vaciado esconde la última pose dibujada.
      if (drawn) {
        crowd?.flush(0);
        drawn = false;
      }
      return;
    }
    if (p.busy !== 'baile' || p.mode !== 'baile' || p.fall > 0) return stop();
    // Quien se va de la sala sin mensaje de parada no deja a su pareja bailando sola.
    if (mode.partner?.peer && !ctx.peers.has(mode.partner.peer)) return stop(w().left(mode.partner.name ?? '?'));
    if (mode.group.length) mode.group = mode.group.filter((id) => ctx.peers.has(id));
    const now = nowOf(mode);
    pad();
    const phase = (((now + offset) / mode.beat) % 1 + 1) % 1;
    place.pulse(phase);
    const base = ctx.drive.space.ground(spot.x, spot.z) + 0.14,
      portrait = camera.aspect < 0.8,
      grupo = mode.how === 'grupo',
      dist = grupo ? (portrait ? 6.5 : 7.3) : portrait ? 5 : 4.8;
    // Cámara a la altura del público: los pies del bailarín quedan justo encima del tablero de notas.
    const halfH = dist * Math.tan((camera.fov * Math.PI) / 360),
      lookY = base + (grupo ? -0.05 : 0.14) * halfH,
      me = position(mode.how, mode.partner);
    let toward = me,
      side = 0,
      depth = dist,
      rise = 0.55;
    if (mode.how === 'pareja') {
      // Los dos puestos son fijos (el centro y FOLLOWER), así la cámara no depende de la posición
      // que llegue por la red: ve a las dos de perfil desde el lado del público.
      const other = mode.npc ? PARTNER : mode.partner.follower ? spot : FOLLOWER,
        ax = other.x - me.x,
        az = other.z - me.z,
        l = Math.hypot(ax, az) || 1;
      toward = { x: (me.x + other.x) / 2, z: (me.z + other.z) / 2 };
      // La cámara se pone a un lado del eje de la pareja, para ver a las dos de perfil.
      const px = -az / l,
        pz = ax / l,
        sign = pz >= 0 ? 1 : -1;
      side = px * sign * depth;
      depth = pz * sign * depth;
    } else if (grupo) {
      // Vista algo elevada del corro, mirando al centro.
      toward = spot;
      rise = portrait ? 2.5 : 3.4;
    }
    camera.position.set(toward.x + side + Math.sin((now / mode.beat) * Math.PI) * 0.04, lookY + rise + 0.03 * Math.max(0, 1 - phase), toward.z + depth);
    camera.lookAt(toward.x, lookY, toward.z);
    if (crowd) {
      const tempo = mode.bpm / 120,
        clip = mode.kind;
      crowd.add({ id: 'baile', x: p.x, y: base, z: p.z, yaw: p.face ?? Math.PI, look: PLAYER, clip, tempo, phase: 0 });
      if (mode.npc) crowd.add({ id: 'baile:' + mode.npc.name, x: PARTNER.x, y: base, z: PARTNER.z, yaw: facing(PARTNER, spot), look: mode.npc.look, clip, tempo });
      else if (grupo) {
        const R = ringR();
        GUESTS.forEach((g, i) => {
          const a = (circle()[i + 1] * Math.PI) / 180, x = spot.x + Math.sin(a) * R, z = spot.z + Math.cos(a) * R;
          crowd.add({ id: 'baile:' + g.name, x, y: base, z, yaw: facing({ x, z }, spot), look: g.look, clip, tempo });
        });
      } else for (const g of GUESTS) crowd.add({ id: 'baile:' + g.name, x: spot.x + g.x, y: base, z: spot.z + g.z, yaw: Math.PI, look: g.look, clip: 'idle' });
      // Las demás personas conectadas las dibuja la vista de red, también cuando bailan.
      crowd.flush(dt);
      drawn = true;
    }
    if (mode.calibrating) return drawLanes(now);
    const g = mode.game;
    g.update(now + offset);
    if (now < COUNT_IN * mode.beat) infoTitle.textContent = `${mode.title} · ${Math.ceil((COUNT_IN * mode.beat - now) / mode.beat)}`;
    else infoTitle.textContent = mode.title;
    infoScore.textContent = g.percent + '%';
    infoCombo.textContent = '💥 ' + g.combo;
    drawLanes(now + offset);
    if (g.done && now + offset > g.notes.at(-1).t + 1.2) results();
  }
  return {
    update,
    near,
    open,
    // Escape durante una invitación la cancela; no abre el menú general por encima.
    escape: () => !panel.hidden && !mode && (cancel(), true),
    start,
    stop,
    spot,
    get dancing() {
      return dancing();
    },
    get offset() {
      return offset;
    },
    // El paso de quien baila, para que la vista de red lo dibuje cuando yo no bailo.
    peerStep(id) {
      const kind = peerDance.get(id);
      return RHYTHMS[kind] ? { clip: kind, tempo: RHYTHMS[kind].bpm / 120 } : null;
    },
    ...(ctx.test
      ? {
          state: () => mode && ({ kind: mode.kind, how: mode.how, inicio: mode.partner.inicio, partner: mode.partner, group: mode.group, score: mode.game.score, percent: mode.game.percent, count: mode.game.count, done: mode.game.done, now: nowOf(mode), next: mode.game.next(nowOf(mode) + offset), pending: mode.game.notes.filter((n) => !n.state).slice(0, 4).map((n) => ({ t: n.t, lane: n.lane })), calibrating: !!mode.calibrating, taps: mode.taps?.length ?? 0 }),
          hit: strike,
          avanzar: (s) => {
            reloj = ahora() + s;
          },
        }
      : {}),
  };
}