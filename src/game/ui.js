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
  const box = (name, tag = 'div', parent = root) => {
    const node = element(parent, tag);
    node.className = 'game-' + name;
    return node;
  };
  const paths = {
    menu: 'M4 6h16M4 12h16M4 18h16',
    car: 'M3 17V11l3-6h12l3 6v6H3Zm0-6h18M6 14h2m8 0h2M5 17v3m14-3v3',
    foot: 'M15 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM5 13l1-4 6-1 4 4h4M12 8l-2 6 5 3 1 5M10 14l-2 5-4 2',
    net: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM1 20a7 7 0 0 1 14 0M16 5a3 3 0 0 1 0 6m1 3q5 0 5 6',
    search: 'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-2 4 6 6',
    zoom: 'M5 12h14M12 5v14',
    out: 'M5 12h14',
    expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    dismiss: 'M6 6l12 12M6 18 18 6',
  };
  const icon = (parent, id, nl, es) => {
    const b = box(id, 'button', parent);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
    const label = () => {
      b.title = b.ariaLabel = ctx.t(nl, es);
    };
    ctx.bus.on('lang', label);
    label();
    return b;
  };
  const address = box('address'),
    street = element(address, 'strong'),
    district = element(address, 'span');
  const right = box('right'),
    tools = box('tools', 'div', right);
  const ride = icon(tools, 'car', 'Uitstappen · E', 'Bajar · E');
  const net = icon(tools, 'net', 'Samen spelen', 'Jugar juntos');
  const menu = icon(tools, 'menu', 'Menu', 'Menú');
  const stats = box('stats', 'div', right),
    speed = box('speed', 'div', right);
  const chart = box('chart'),
    map = box('mini', 'button', chart),
    mini = element(map, 'canvas');
  const controls = box('controls', 'div', chart);
  const search = icon(controls, 'search', 'Zoeken', 'Buscar');
  const zoom = icon(controls, 'zoom', 'Inzoomen', 'Acercar'),
    out = icon(controls, 'out', 'Uitzoomen', 'Alejar');
  const expand = icon(controls, 'expand', 'Grote kaart · M', 'Mapa grande · M');
  mini.width = mini.height = 330;
  const task = box('task', 'button'),
    context = box('context', 'button');
  const toast = box('toast'),
    notice = element(toast, 'output');
  icon(toast, 'dismiss', 'Sluiten', 'Cerrar').onclick = () => {
    notice.textContent = '';
  };
  const overlay = element(root, 'div');
  overlay.className = 'game-panel';
  overlay.hidden = true;
  const panel = element(overlay, 'article');
  panel.role = 'dialog';
  panel.tabIndex = -1;
  return {
    ride,
    paths,
    net,
    street,
    district,
    speed,
    search,
    zoom,
    out,
    expand,
    context,
    root,
    stats,
    task,
    notice,
    map,
    mini,
    menu,
    overlay,
    panel,
  };
}
