export function element(parent, tag, text = '', click) {
  const e = document.createElement(tag);
  e.textContent = text;
  parent.append(e);
  if (click) e.onclick = click;
  return e;
}
export function ui(ctx) {
  const root = element(ctx.hud, 'section');
  root.className = 'game-ui';
  element(
    root,
    'style',
    `
.game-ui{--ink:#082332;--mint:#81f3ce;--edge:max(12px,env(safe-area-inset-top));font:600 14px/1.4 system-ui;color:#f5faf8}
.game-ui button{cursor:pointer;color:inherit;font:inherit;border:1px solid #ffffff30;background:#103749;padding:9px 13px;min-height:42px;border-radius:14px}
.game-ui button:is(:hover,:focus-visible){background:#176253;outline:2px solid var(--mint)}
.game-ui button:disabled{opacity:.55}
.game-left,.game-right{position:absolute;top:var(--edge);display:grid;gap:6px}
.game-left{left:12px;width:min(342px,calc(100vw - 149px))}
.game-right{right:12px;justify-items:end}
.game-left>*{background:#082332ef;padding:10px 14px;border-radius:16px;white-space:pre-line;overflow-wrap:anywhere}
.game-left strong,.game-panel h2{color:var(--mint)}
.game-left button{text-align:left;white-space:pre-line;border-left:4px solid #ffbc5a}
.game-left output:empty{display:none}.game-left output{color:#ffdb99}
.game-right button:first-child{border-radius:50%;padding:0;overflow:hidden;border:3px solid #f3fff5}
.game-right canvas{display:block;width:162px;height:162px}
.game-panel:not([hidden]){pointer-events:auto;position:fixed;inset:0;z-index:8;background:#0218229c;display:grid;place-items:center;padding:14px}
.game-panel article{width:min(480px,92vw);background:#082332fa;padding:18px;border-radius:22px;max-height:90dvh;overflow:auto;overscroll-behavior:contain;box-shadow:0 16px 60px #04162088}
.game-panel h2{font-size:21px;margin:6px 0 16px}.game-panel button{margin:3px;max-width:97%}
.game-panel button:first-child{float:right}.game-panel button:last-child:not(:first-child){color:var(--mint)}
.game-panel p{white-space:pre-line;font-weight:450}.game-panel img,.game-panel canvas,.game-panel input{display:block;width:100%;border-radius:12px;margin:9px auto}.game-panel input{height:38px}
.game-panel canvas.game-map{width:auto;max-height:54dvh;max-width:100%}
@media(max-width:600px){.game-ui{font-size:12px}.game-right canvas{width:108px;height:108px}.game-left>*{padding:8px 10px}.game-panel{font-size:15px}}
`,
  );
  const left = element(root, 'div'),
    right = element(root, 'div');
  left.className = 'game-left';
  right.className = 'game-right';
  const stats = element(left, 'strong'),
    task = element(left, 'button'),
    notice = element(left, 'output');
  const map = element(right, 'button'),
    mini = element(map, 'canvas'),
    menu = element(right, 'button');
  mini.width = mini.height = 330;
  const overlay = element(root, 'div');
  overlay.className = 'game-panel';
  overlay.hidden = true;
  const panel = element(overlay, 'article');
  panel.role = 'dialog';
  panel.tabIndex = -1;
  return { stats, task, notice, map, mini, menu, overlay, panel };
}
