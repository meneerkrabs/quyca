export function panel(ctx, control) {
  const root = document.createElement('div');
  root.className = 'water-panel';
  const style = document.createElement('style');
  style.textContent = `
 .water-panel{position:absolute;inset:0;pointer-events:none;font:600 13px/1.4 system-ui;color:#edffff}
 .water-panel button,.water-panel select{border:1px solid #b6fff64f;color:#fff;background:#06273ce8;border-radius:18px;padding:9px 13px;font:inherit;touch-action:none;user-select:none;max-width:100%}
 .water-panel button:hover,.water-panel button:active,.water-panel button:focus-visible,.water-panel .water-focus{background:#027572;border-color:#73ffdf}
 .water-actions,.water-meter,.water-pitch{position:absolute;left:50%;transform:translateX(-50%);width:max-content;max-width:min(94vw,640px);display:flex;gap:5px;flex-wrap:wrap;justify-content:center;align-items:center;bottom:max(24px,env(safe-area-inset-bottom))}
 .water-panel .water-book{bottom:50%;transform:translate(-50%,50%);background:linear-gradient(155deg,#063647fa,#051931fc);padding:19px;max-height:78vh;overflow:auto;pointer-events:auto;border-radius:23px;border:1px solid #9af6fa70;box-shadow:0 18px 68px #0229}
 .water-book strong,.water-book p{width:100%;margin:4px;text-align:center;white-space:pre-line}.water-book strong{font-size:18px;color:#80edd9}
 .water-meter{bottom:auto;top:max(19px,env(safe-area-inset-top));text-align:center;background:#031f33cf;padding:9px 18px;border-radius:14px;color:#cefffa;white-space:pre-line;font-variant-numeric:tabular-nums}.water-meter:empty,.water-pitch:empty{display:none}
 .water-pitch{left:auto;right:9px;transform:none;bottom:40%;flex-direction:column}.water-pitch button{min-width:45px}
 .water-stick{position:absolute;left:10px;bottom:40%;border-radius:50%;width:82px;height:82px;pointer-events:auto;touch-action:none;background:radial-gradient(circle,#b6fff6aa 12%,#03273a80 14%,#073645aa);border:1px solid #b6fff67d}
 .water-panel img{width:110px;border-radius:8px}.water-panel button:only-child{padding-inline:16px}
 @media(max-width:720px){.water-panel{font-size:11px}.water-actions:not(.water-book){max-width:67vw}.water-panel button,.water-panel select{padding:7px 9px}.water-meter{max-width:60vw;left:12px;transform:none;top:148px}}
 @media(pointer:coarse){.water-stick,#water-up,#water-down{display:none}.water-actions:not(.water-book){bottom:186px;max-width:94vw}.water-panel .water-pitch{bottom:46%}}
 `;
  const actions = document.createElement('div'),
    meter = document.createElement('div'),
    pad = document.createElement('div');
  meter.className = 'water-meter';
  pad.className = 'water-pitch';
  root.append(style, actions, meter, pad);
  ctx.hud.append(root);
  let index = -1,
    buttons = [],
    held = [];
  function stick() {
    if (!matchMedia('(pointer:coarse)').matches) return;
    const el = document.createElement('div');
    el.className = 'water-stick';
    root.append(el);
    function drag(e) {
      const box = el.getBoundingClientRect(),
        dx = e.clientX - box.left - 41,
        dy = e.clientY - box.top - 41;
      const len = Math.max(35, Math.hypot(dx, dy));
      control.steer = dx / len;
      control.gas = -dy / len;
    }
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      drag(e);
    };
    el.onpointermove = (e) => {
      if (el.hasPointerCapture(e.pointerId)) drag(e);
    };
    el.onlostpointercapture = el.onpointercancel = el.onpointerup = () => (control.gas = control.steer = 0);
  }

  function reset(book = false) {
    root.querySelector('.water-stick')?.remove();
    control.steer = control.gas = 0;
    actions.replaceChildren();
    pad.replaceChildren();
    actions.className = 'water-actions' + (book ? ' water-book' : '');
    index = -1;
    buttons = [];
    meter.textContent = '';
  }
  function text(value, tag = 'p') {
    const el = document.createElement(tag);
    el.textContent = value;
    actions.append(el);
    return el;
  }
  function button(id, label, fn, hold = false) {
    const el = document.createElement('button');
    el.id = 'water-' + id;
    el.textContent = label;
    if (hold) {
      el.onpointerdown = (e) => {
        el.setPointerCapture(e.pointerId);
        control[id] = true;
      };
      el.onlostpointercapture = el.onpointercancel = el.onpointerup = () => (control[id] = false);
      pad.append(el);
    } else {
      el.onclick = () => {
        el.blur();
        fn();
      };
      actions.append(el);
      buttons.push(el);
    }
    return el;
  }
  function select(id, options, value, change) {
    const el = document.createElement('select');
    el.id = 'water-' + id;
    for (const [k, v] of options) el.add(new Option(v, k));
    el.value = value;
    el.onchange = () => {
      change(el.value);
      el.blur();
    };
    buttons.push(el);
    actions.append(el);
  }
  function move(dir) {
    if (!buttons.length) return;
    buttons[index]?.classList.remove('water-focus');
    index = (index + dir + buttons.length) % buttons.length;
    buttons[index].classList.add('water-focus');
    buttons[index].scrollIntoView({ block: 'nearest' });
  }
  function trigger() {
    const b = buttons[index] ?? buttons[0];
    if (b?.options) {
      b.selectedIndex = (b.selectedIndex + 1) % b.options.length;
      b.onchange();
    } else b?.click();
  }
  addEventListener('keydown', (e) => {
    if (e.repeat || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
    if (e.code === 'KeyB' && buttons[0]?.id === 'water-menu') trigger();
    if (e.code === 'Enter' && index >= 0) {
      e.preventDefault();
      trigger();
    }
    if (e.code === 'BracketRight' || e.code === 'BracketLeft') move(e.code === 'BracketRight' ? 1 : -1);
  });
  function gamepad(active) {
    const pad = navigator.getGamepads?.()?.[0],
      b = pad?.buttons.map((x) => x.pressed) ?? [];
    if (active || b[8]) {
      if (b[14] && !held[14]) move(-1);
      if (b[15] && !held[15]) move(1);
      if ((b[0] && !held[0]) || (b[8] && !held[8] && !active)) trigger();
    }
    held = b;
    return {
      down: b[6],
      up: b[7],
      pull: b[2],
      pitch: pad?.axes[3] ?? 0,
      steer: pad?.axes[0] ?? 0,
      gas: -(pad?.axes[1] ?? 0),
    };
  }
  return { reset, stick, text, button, select, meter, gamepad };
}
