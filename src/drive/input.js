import { clamp } from './physics.js';

const css = `
.drive-pad{display:none;position:absolute;inset:auto max(14px,env(safe-area-inset-right)) max(34px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));align-items:end;gap:8px;user-select:none;-webkit-user-select:none}
@media (pointer:coarse){.drive-pad{display:flex}}
.drive-pad button{touch-action:none;background:#092838ad;border:1px solid #ffffff94;color:#fff;border-radius:18px;font:bold 15px system-ui;height:48px;min-width:44px;box-shadow:0 2px 8px #001f3526;-webkit-tap-highlight-color:transparent}
.drive-pad button:active,.drive-pad .drive-gas{background:#006d60da}
.drive-pad button:active{border:2px solid white}
.drive-pad .drive-steer{width:32vw;max-width:180px;margin-right:auto;height:82px;border-radius:44px;font-size:22px;display:flex;justify-content:space-around;align-items:center}
.drive-steer i{width:24px;height:24px;border-radius:50%;background:white;pointer-events:none}
.drive-pad .drive-brake,.drive-pad .drive-gas{height:82px;width:16vw;max-width:80px;padding:0}
.drive-pad .drive-brake{background:#742e35c9}
.drive-extra{display:flex;position:absolute;bottom:92px;right:0;gap:6px}
.drive-extra button{font-size:12px;padding:0 7px}
.drive-pad.drive-passenger>button,.drive-passenger .drive-extra button:not(.drive-camera){display:none}
.drive-passenger .drive-extra{bottom:0}
.drive-busy .drive-extra button:not([data-water]){display:none}
.drive-extra [data-water]{background:#005087d9}
`;

function touch({ hud, t, bus, player }, held, taps) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const pad = document.createElement('div'), extra = document.createElement('div');
  pad.className = 'drive-pad'; extra.className = 'drive-extra';
  hud.append(pad); pad.append(extra);
  let steer = 0, steering;
  function button(parent, name, nl, es, code) {
    const b = document.createElement('button');
    parent.append(b);
    b.className = 'drive-' + name;
    const label = () => { b.textContent = t(nl, es); };
    if (nl) { label(); bus.on('lang', label); }
    if (code) {
      b.onpointerdown = e => {
        b.setPointerCapture(e.pointerId);
        held.add(code); taps.add(code);
      };
      b.onlostpointercapture = () => held.delete(code);
    }
    return b;
  }
  const wheel = button(pad, 'steer', '', '');
  const labelWheel = () => { wheel.ariaLabel = t('Sturen','Girar'); };
  bus.on('lang',labelWheel); labelWheel();
  const knob = document.createElement('i');
  wheel.append('‹', knob, '›');
  const turn = x => {
    steer = x;
    knob.style.transform = `translateX(${x * 24}px)`;
  };
  wheel.onpointermove = e => {
    if (steering !== e.pointerId || !wheel.hasPointerCapture(e.pointerId)) return;
    const { left, width } = wheel.getBoundingClientRect();
    turn(clamp(((e.clientX - left) / width - .5) * 2.5, -1, 1));
  };
  wheel.onpointerdown = e => { steering = e.pointerId; wheel.setPointerCapture(e.pointerId); wheel.onpointermove(e); };
  wheel.onlostpointercapture = () => { steering = undefined; turn(0); };
  const brake = button(pad, 'brake', 'Rem', 'Freno', 'KeyS');
  const gas = button(pad, 'gas', 'Gas', 'Gas', 'KeyW');
  const up = button(extra, 'up', '↑', '↑', 'Space');
  const down = button(extra, 'down', '↓', '↓', 'KeyQ');
  up.dataset.water = down.dataset.water = '';
  button(extra, 'action', 'Doe', 'Usar', 'KeyF');
  button(extra, 'enter', 'In/uit', 'Subir', 'KeyE');
  button(extra, 'camera', 'Zicht', 'Vista', 'KeyC');
  button(extra, 'reset', 'Weg', 'Vía', 'KeyR');
  const horn = button(extra, 'horn', 'Toeter', 'Pito', 'KeyH');
  const shift = button(extra, 'shift', 'Ren', 'Corre', 'ShiftLeft');
  const hand = button(extra, 'hand', 'Slip', 'Mano', 'Space');
  const update = mode => {
    const water = mode === 'duik' || mode === 'zwem';
    const onFoot = water || mode === 'voet' || mode === 'bus';
    const forward = onFoot ? '↑' : t('Gas', 'Gas');
    if (gas.textContent !== forward) {
      gas.textContent = forward;
      brake.textContent = onFoot ? '↓' : t('Rem', 'Freno');
    }
    pad.classList.toggle('drive-passenger', !!player.passenger);
    pad.classList.toggle('drive-busy', !!player.busy);
    up.hidden = down.hidden = !water;
    hand.hidden = water || mode === 'voet' || mode === 'bus';
    horn.hidden=water || mode==='bus';
    const title=mode==='voet'?t('Hand','Seña'):t('Toeter','Pito');
    if(horn.textContent!==title) horn.textContent=title;
    shift.hidden = mode !== 'voet';
    return steer;
  };
  update.reset = wheel.onlostpointercapture;
  return update;
}

export function controls(ctx) {
  const held = new Set(), taps = new Set(), pointers = new Map();
  const pad = touch(ctx, held, taps), canvas = ctx.renderer.domElement;
  let mx = 0, my = 0, zoom = 0, previous = [];
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
  };
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    // Een trackpad stuurt veel kleine stapjes, een muiswiel weinig grote.
    zoom += clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? .01 : .0022);
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target.matches?.('input,textarea,select,[contenteditable]') || e.metaKey || e.altKey) return;
    if (e.repeat) return;
    taps.add(e.code);
    held.add(e.code);
  });
  addEventListener('keyup', e => held.delete(e.code));
  // Arrastrar con el botón derecho: palanca virtual. El izquierdo conserva la cámara.
  let origin, gas = 0, turn = 0;
  function release() { origin = null; gas = turn = 0; }
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => { release(); held.clear(); taps.clear(); pointers.clear(); });
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button === 2) origin = e;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  });
  canvas.addEventListener('pointermove', e => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    if (origin?.pointerId === e.pointerId) {
      gas = clamp((origin.clientY-e.clientY)/80,-1,1);
      turn = clamp((e.clientX-origin.clientX)/90,-1,1);
      return;
    }
    if (pointers.size === 2) {
      const before = spread();
      pointers.set(e.pointerId, e);
      zoom += Math.log(before / spread());
      return;
    }
    mx += (e.clientX - last.clientX) * (ctx.player.mode==='voet' && e.pointerType==='touch'?.011:.006);
    my += (e.clientY - last.clientY) * .005;
    pointers.set(e.pointerId, e);
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (origin?.pointerId === e.pointerId) release();
    pointers.delete(e.pointerId);
  });
  const gamepad = () => Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
  const axes = new Set(), buttons = new Set();
  const poll = dt => {
    const gp = gamepad();
    for (const i of axes) if (!(Math.abs(gp?.axes[i]) > .13)) axes.delete(i);
    for (const i of buttons) if (!(gp?.buttons[i]?.value > .1)) buttons.delete(i);
    const axis = i => !axes.has(i) && Math.abs(gp?.axes[i]) > .13 ? gp.axes[i] : 0;
    const button = i => buttons.has(i) ? 0 : gp?.buttons[i]?.value ?? 0;
    const edge = i => button(i) > .5 && !previous[i];
    const key = (...codes) => Number(codes.some(c => held.has(c)));
    Object.assign(ctx.input, {
      throttle: Math.max(gas, key('KeyW', 'ArrowUp'), button(7), -axis(1)),
      brake: Math.max(-gas, key('KeyS', 'ArrowDown'), button(6), axis(1)),
      steer: pad(ctx.plaza ? 'voet' : ctx.player.mode) || turn || axis(0) || key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'),
      handbrake: held.has('Space') || !!button(0),
      run: !!key('ShiftLeft', 'ShiftRight') || !!button(4),
      up: held.has('Space') || !!button(0), down: !!key('ControlLeft', 'ControlRight', 'KeyQ') || !!button(1),
      action: taps.has('KeyF') || edge(2), enter: taps.has('KeyE') || edge(3),
      horn: held.has('KeyH') || !!button(5), reset: taps.has('KeyR') || edge(10),
      camera: taps.has('KeyC') || edge(11), lookX: mx + axis(2) * dt * 3, lookY: my + axis(3) * dt * 2, zoom,
    });
    previous = Array.from({ length: 12 }, (_, i) => button(i) > .5);
    mx = my = zoom = 0;
    taps.clear();
  };
  // Al cambiar de escena exigir una pulsación nueva o volver al punto neutro.
  poll.reset = () => {
    release(); pad.reset(); held.clear(); taps.clear(); pointers.clear();
    mx = my = zoom = 0;
    const gp = gamepad();
    gp?.axes.forEach((v,i) => { if (Math.abs(v) > .13) axes.add(i); });
    gp?.buttons.forEach((b,i) => { if (b.value > .1) buttons.add(i); });
    poll(0);
  };
  return poll;
}