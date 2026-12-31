import { controller, hitches, stats, storageKey } from '../gfx.js';

// Una sola consulta pendiente. Nunca esperar por la GPU ni usar un intervalo disjunto.
function timer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let pending, active, frame = 0;
  function clear() {
    if (pending) gl.deleteQuery(pending);
    pending = null;
  }
  function begin() {
    if (!ext || ++frame % 4) return;
    let ms;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) clear();
    if (pending) {
      if (!gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) return;
      ms = gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6;
      clear();
    }
    active = gl.createQuery();
    if (active) gl.beginQuery(ext.TIME_ELAPSED_EXT, active);
    return ms;
  }
  function end() {
    if (!active) return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    pending = active;
    active = null;
  }
  return { begin, end, clear };
}

export function monitor(ctx, pref, mobile, visible) {
  const { gfx, renderer, t } = ctx, gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) || '?';
  const query = timer(gl);
  let mode = pref.mode, last, refreshed = 0, warmup = 8;
  const samples = [], gpu = [], counts = hitches();
  let saved = false;
  function remember() {
    if (!ctx.test && !pref.fixed) {
      saved = true;
      try { localStorage.setItem(storageKey, JSON.stringify({ mode, level: gfx.level })); } catch {}
    }
  }
  const control = controller(gfx, mobile, devicePixelRatio, () => {
    ctx.bus.emit('gfx', gfx);
    warmup = 4;
    remember();
  });
  renderer.setPixelRatio(gfx.ratio);
  function reset() {
    last = undefined;
    samples.length = gpu.length = 0;
    warmup = 8;
    control.reset();
    query.clear();
  }
  document.addEventListener('visibilitychange', reset);
  addEventListener('resize', reset);
  const labels = () => ({ auto: t('Automatisch','Automático'), basico: t('Basis','Básico'),
    medio: t('Middel','Medio'), alto: t('Hoog','Alto'), escritorio: t('Desktop','Escritorio') });
  const depths = () => ({ log: t('Logaritmisch','Logarítmica'), gewoon: t('Gewoon','Normal'),
    omgekeerd: t('Omgekeerd','Invertida') + ' D32F' });
  const box = document.createElement('section'), output = document.createElement('div');
  const copy = document.createElement('button'), close = document.createElement('button');
  box.id = 'gfx-meter';
  box.hidden = !visible;
  box.style.cssText = `position:fixed;z-index:500;left:50%;transform:translateX(-50%);top:14%;
    width:min(320px,87vw);max-height:70vh;overflow:auto;box-sizing:border-box;border-radius:12px;
    padding:12px;background:#092436ed;color:white;font:13px/1.45 system-ui;pointer-events:auto;
    font-variant-numeric:tabular-nums;white-space:pre-line;overflow-wrap:anywhere;user-select:text`;
  for (const b of [copy,close]) b.style.cssText = 'margin:8px 6px 0 0;padding:9px;border:0;border-radius:7px';
  box.append(output,copy,close);
  document.body.append(box);
  function refresh() {
    const { median, p95, fps } = stats(samples), { calls, triangles } = renderer.info.render;
    const ms = x => x ? x.toFixed(1)+' ms' : 'n/a';
    output.textContent = [
      `Quyca · ${labels()[gfx.level]} · ${gl.drawingBufferWidth} × ${gl.drawingBufferHeight}`,
      `${fps.toFixed(1)} fps · p50 ${ms(median)} · p95 ${ms(p95)}`,
      `GPU ${ms(stats(gpu).median)} · ${depths()[gfx.depth]}`,
      `${calls} draw calls · ${triangles} ${t('driehoeken','triángulos')}`, name,
    ].join('\n');
    close.textContent = t('Sluiten','Cerrar');
  }
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(output.textContent);
      copy.textContent = t('Gekopieerd','Copiado');
    } catch {
      getSelection()?.selectAllChildren(output);
      copy.textContent = t('Kopieer selectie','Copia la selección');
    }
  };
  close.onclick = () => { box.hidden = true; };
  function show() {
    if (box.hidden) reset();
    box.hidden = false;
    copy.textContent = t('Kopieer','Copiar');
    refresh();
  }
  if (visible) show();
  ctx.graphics = {
    show,
    label: () => labels()[mode],
    next() {
      const modes = ['auto','basico','medio','alto'];
      mode = modes[(modes.indexOf(mode)+1) % modes.length];
      if (pref.fixed && !ctx.test) {
        const url = new URL(location.href);
        url.searchParams.delete('kwaliteit'); url.searchParams.delete('nivel');
        history.replaceState(null, '', url);
        pref.fixed = false;
      }
      control.select(mode === 'auto' ? gfx.level : mode);
      reset();
    },
  };
  return t => {
    // Cambiar el tamaño antes del dibujo: redimensionar después borraría ese cuadro.
    if (renderer.getPixelRatio() !== gfx.ratio) renderer.setPixelRatio(gfx.ratio);
    if (document.hidden || (box.hidden && (ctx.test || mode !== 'auto'))) return ctx.draw(true);
    const dt = t - last;
    last = t;
    const ms = query.begin();
    ctx.draw(true);
    query.end();
    if (warmup) warmup--;
    else if (counts(dt)) {
      samples.push(dt);
      if (samples.length > 120) samples.shift();
      if (ms > 0 && ms <= 2000) gpu.push(ms);
      if (gpu.length > 30) gpu.shift();
      if (!ctx.test && mode === 'auto' && !ctx.paused) {
        control.sample(dt,ms);
        if (!saved && samples.length >= 90) remember();
      }
    }
    if (!box.hidden && t - refreshed > 500) { refresh(); refreshed = t; }
  };
}
