// Panel pequeño del control: lo que dice el agente está en español (texto del mundo), los botones también.
export function panel(ctx) {
  const root = document.createElement('div');
  root.className = 'police-ui';
  const style = document.createElement('style');
  style.textContent = `
.police-ui{position:absolute;inset:0;pointer-events:none;font:600 14px/1.4 system-ui;color:#f5faf8}
.police-panel{pointer-events:auto;position:absolute;left:50%;transform:translateX(-50%);bottom:max(24px,env(safe-area-inset-bottom));width:min(420px,92vw);background:#073442f5;border-radius:22px;padding:16px 18px 12px;box-shadow:0 16px 60px #04162088;border-left:5px solid #83f4dc;z-index:7}
.police-panel[hidden]{display:none}
.police-panel h2{margin:0 0 8px;font-size:18px;color:#83f4dc}
.police-panel p{margin:4px 0;font-weight:450;white-space:pre-line}
.police-panel .police-result{color:#ffce7a;font-weight:700}
.police-panel button{cursor:pointer;color:inherit;font:inherit;border:1px solid #ffffff30;background:#0b4656;padding:9px 13px;min-height:42px;border-radius:14px;margin:8px 6px 0 0}
.police-panel button:is(:hover,:focus-visible){background:#176253;outline:2px solid #83f4dc}
.police-panel button[hidden]{display:none}
@media (pointer:coarse),(max-width:900px){.police-panel{bottom:calc(max(16px,env(safe-area-inset-bottom)) + 168px);font-size:15px}}
.police-options:not(:empty){display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}
.police-options button{margin:0;padding:7px;min-width:0}
.police-options button:nth-child(2){grid-column:1/-1;grid-row:2}
#hud:has(.police-options:not(:empty)) .game-context{display:none}
@media(min-width:901px){.police-panel:has(.police-options:not(:empty)){left:auto;right:20px;transform:none;width:min(36vw,380px)}}
@media(max-width:900px) and (orientation:portrait){
.police-panel:has(.police-options:not(:empty)){bottom:auto;top:calc(166px + env(safe-area-inset-top));font-size:14px;padding:12px 15px}
#hud:has(.police-options:not(:empty)) :is(.game-task,.game-toast){display:none}}
`;
  const card = document.createElement('section');
  card.className = 'police-panel';
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Control de policía');
  const title = document.createElement('h2');
  title.textContent = 'Control de policía';
  const officer = document.createElement('p');
  officer.className = 'police-officer';
  const result = document.createElement('p');
  result.className = 'police-result';
  const show = document.createElement('button');
  show.textContent = 'Mostrar los papeles';
  const done = document.createElement('button');
  done.textContent = 'Continuar';
  let after = null;
  show.onclick = () => show.onaction?.();
  done.onclick = () => {
    close();
    after?.();
  };
  const choices = document.createElement('div');
  choices.className = 'police-options';
  card.append(title, officer, result, choices, show, done);
  root.append(style, card);
  ctx.hud.append(root);
  function close() {
    card.hidden = true;
    choices.replaceChildren();
  }
  let held = [];
  return {
    choose(text, options) {
      this.open(text);
      done.hidden = true;
      for (const [label, fn] of options) {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = () => { if (!card.hidden && fn() !== false) close(); };
        choices.append(b);
      }
      choices.firstChild.focus();
    },
    message(text) { result.textContent = text; },
    pad() {
      const buttons = navigator.getGamepads?.()?.[0]?.buttons ?? [];
      const edge = i => buttons[i]?.pressed && !held[i];
      const all = [...choices.children];
      const i = all.indexOf(document.activeElement);
      if (edge(0) && i >= 0) all[i].click();
      else if (edge(12) || edge(13)) all[(i + (edge(12) ? -1 : 1) + all.length) % all.length]?.focus();
      held = buttons.map(b => b.pressed);
    },
    open(text, action, onAction, onDone) {
      officer.textContent = text;
      result.textContent = '';
      show.hidden = !action;
      show.textContent = action ?? show.textContent;
      show.onaction = onAction ?? null;
      done.hidden = !!action;
      done.textContent = 'Continuar';
      after = onDone ?? null;
      card.hidden = false;
    },
    // Aviso sin agente delante (la multa por correo): solo se cierra.
    notice(text) {
      officer.textContent = '';
      result.textContent = text;
      show.hidden = true;
      done.hidden = false;
      done.textContent = 'Cerrar';
      after = null;
      card.hidden = false;
    },
    result(text) {
      result.textContent = text;
      show.hidden = true;
      done.hidden = false;
    },
    close,
  };
}
