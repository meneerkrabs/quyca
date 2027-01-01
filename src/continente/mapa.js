import { rotulo } from '../lugares/fachadas.js';
import { concierto } from './parque-vida.js';
import { W, H } from './mundo.js';
import { ancho, alto } from './datos.js';
export function destinos(indice) {
  const ciudades = [
    ['bogota', 'Bogotá', -74.073, 4.596],
    ['simon-bolivar', 'Parque Simón Bolívar', -74.09393973, 4.65895125],
    ['medellin', 'Medellín', -75.568, 6.248],
    ['cali', 'Cali', -76.532, 3.451],
    ['barranquilla', 'Barranquilla', -74.781, 10.968],
    ['cartagena', 'Cartagena', -75.548, 10.421],
    ['santa-marta', 'Santa Marta', -74.212, 11.243],
    ['bucaramanga', 'Bucaramanga', -73.119, 7.119],
    ['cucuta', 'Cúcuta', -72.505, 7.889],
    ['pereira', 'Pereira', -75.696, 4.813],
    ['manizales', 'Manizales', -75.517, 5.067],
    ['armenia', 'Armenia', -75.681, 4.534],
    ['salento', 'Salento', -75.571, 4.638],
    ['ibague', 'Ibagué', -75.232, 4.438],
    ['neiva', 'Neiva', -75.281, 2.927],
    ['popayan', 'Popayán', -76.606, 2.441],
    ['pasto', 'Pasto', -77.281, 1.214],
    ['tunja', 'Tunja', -73.362, 5.532],
    ['villa-de-leyva', 'Villa de Leyva', -73.525, 5.633],
    ['villavicencio', 'Villavicencio', -73.635, 4.151],
    ['monteria', 'Montería', -75.881, 8.757],
    ['sincelejo', 'Sincelejo', -75.397, 9.304],
    ['valledupar', 'Valledupar', -73.244, 10.477],
    ['riohacha', 'Riohacha', -72.907, 11.544],
    ['quibdo', 'Quibdó', -76.661, 5.692],
    ['mompox', 'Mompox', -74.426, 9.241],
    ['leticia', 'Leticia', -69.941, -4.212],
    ['tolima', 'Nevado del Tolima', -75.324667, 4.664056],
  ];
  return [
    ...ciudades.map(([id, nombre, lon, lat]) => ({
      id,
      nombre,
      yaw: id === 'tolima' ? 2.5 : id === 'simon-bolivar' ? 2.37 : 0,
      x: (lon + 81.9) * 110585.9,
      z: (13.5 - lat) * 111195.1,
      f: indice.teselaEn(lon, lat),
    })),
    ...indice.teselas.map((f) => ({
      id: f.id,
      nombre: f.id,
      x: (f.ix + 819.5) * ancho,
      z: (134.5 - f.iz) * alto,
      f,
    })),
  ];
}
export function panel(ctx, lugares, viajar, estado) {
  const { hud, t, player: p, world } = ctx;
  function crear(padre, tag, texto = '') {
    const el = document.createElement(tag);
    el.textContent = texto;
    padre.append(el);
    return el;
  }
  const estilo = crear(hud, 'style');
  estilo.textContent = `.co-bar,.co-panel{position:absolute;top:12px;left:12px;max-width:calc(100% - 24px);background:#092838db;color:white;border-radius:16px;padding:10px;pointer-events:auto;font-size:13px}.co-panel{max-height:85vh;overflow:auto;z-index:12;width:370px}.co-panel canvas{width:100%;cursor:crosshair}.co-panel button,.co-bar button,.co-panel input{font:inherit;font-weight:bold;color:white;border:1px solid #ffffff55;background:#136157;padding:9px;border-radius:10px;margin:3px}.co-panel button:disabled{opacity:.45}.co-panel input{width:94%}.co-bar span{margin:0 8px}`;
  estilo.textContent += `.co-panel{box-sizing:border-box;max-height:calc(100dvh - 24px);background:#082735f7;overscroll-behavior:contain;font-size:15px}.co-panel button{min-height:44px}.co-panel input{box-sizing:border-box;width:calc(100% - 6px);background:#fff;color:#123440;font-size:16px}.co-panel .co-pais{display:block;width:min(320px,100%);margin:auto;border-radius:10px;cursor:pointer}.co-lista{display:grid;grid-template-columns:1fr 1fr;max-height:210px;overflow:auto}.co-lista button{text-align:left}.co-panel summary{padding:14px;cursor:pointer}.co-panel p{font-size:13px;margin:5px}`;
  const barra = crear(hud, 'div');
  barra.className = 'co-bar';
  const abrir = crear(barra, 'button', t('Kaart · M', 'Mapa · M')),
    km = crear(barra, 'span'),
    mensaje = crear(barra, 'div');
  const subir = crear(barra, 'button');
  barra.insertBefore(subir, km);
  subir.onclick = () => {
    ctx.drive.toggle();
    subir.blur();
  };
  const reintentar = crear(barra, 'button', t('Opnieuw proberen', 'Reintentar'));
  reintentar.onclick = () => {
    for (const tile of world.tiles.values()) if (tile.error && !tile.listo) tile.reintento = 0;
  };
  const nota = t(
    'Voorlopige versie · Alleen spelen · Op het platteland ontbreken huizen.',
    'Versión preliminar · Un jugador · En zonas rurales faltan casas.',
  );
  const caja = crear(hud, 'div');
  caja.className = 'co-panel';
  caja.hidden = true;
  const cerrar = crear(caja, 'button', t('Terug', 'Volver')),
    isla = crear(caja, 'button', 'San Andrés');
  isla.onclick = () => {
    const u = new URL(location.href);
    u.searchParams.delete('lugar');
    u.searchParams.set('regreso', '1');
    location.assign(u);
  };
  crear(caja, 'p', nota);
  crear(caja, 'small', '© OpenStreetMap · Google Open Buildings v3 (ODbL 1.0)');
  if (ctx.lugares) {
    const sitios = crear(caja, 'details');
    crear(sitios, 'summary', t('Plekken in Colombia', 'Lugares de Colombia'));
    crear(sitios, 'p', t('OSM 30-12-2026. De toestand kan veranderd zijn.', 'OSM 30-12-2026. El estado puede haber cambiado.'));
    const filtro = crear(sitios, 'input');
    filtro.placeholder = t('Naam, soort of stad', 'Nombre, tipo o ciudad');
    filtro.onkeydown = e => e.stopPropagation();
    const resultados = crear(sitios, 'div');
    resultados.className = 'co-lista';
    let turno = 0;
    filtro.oninput = async () => {
      const actual = ++turno;
      resultados.replaceChildren();
      if (filtro.value.trim().length < 2) return;
      resultados.textContent = t('Zoeken…', 'Buscando…');
      try {
        const filas = await ctx.lugares.consultar(filtro.value);
        if (turno !== actual) return;
        resultados.textContent = filas.length ? '' : t('Geen resultaten', 'Sin resultados');
        for (const l of filas) {
          const b = crear(resultados, 'button', [rotulo(l), l.nombre && l.formato, l.nombre && l.red, l.municipio, l.estado].filter(Boolean).join(' · '));
          b.disabled = l.restringido;
          b.onclick = () => { destino = l; alternar(); };
        }
      } catch {
        if (turno === actual) resultados.textContent = t('Zoeken mislukt. Probeer opnieuw.', 'No se pudo buscar. Intenta de nuevo.');
      }
    };
  }
  const local = crear(caja, 'details');
  crear(local, 'summary', t('Lokale kaart · kies bestemming', 'Mapa local · marcar destino'));
  const canvas = crear(local, 'canvas');
  canvas.width = canvas.height = 480;
  const g = canvas.getContext('2d'),
    escala = 0.22;
  let destino, viaje;
  function pintar() {
    g.fillStyle = '#234552';
    g.fillRect(0, 0, 480, 480);
    g.save();
    g.translate(240, 240);
    g.scale(escala, escala);
    g.translate(-p.x, -p.z);
    for (const b of world.blocks.values())
      if (b.nivel >= 0) {
        g.fillStyle = b.datos ? '#315958' : '#2a5154';
        g.fillRect(b.x, b.z, W, H);
      }
    for (const b of world.blocks.values())
      if (b.datos) {
        for (const r of b.datos.roads) {
          g.strokeStyle = r.width < 3 ? '#8fa99a' : '#f3dfa4';
          g.lineWidth = Math.max(3, r.width);
          g.beginPath();
          for (const v of r.line) g.lineTo(...v);
          g.stroke();
        }
        g.fillStyle = '#b98f7a';
        for (const bld of b.datos.buildings) {
          g.beginPath();
          for (const v of bld.ring) g.lineTo(...v);
          g.fill();
        }
      }
    if (destino) {
      g.fillStyle = '#ff654a';
      g.fillRect(destino.x - 26, destino.z - 26, 52, 52);
    }
    g.restore();
    g.fillStyle = '#5ef3d0';
    g.beginPath();
    g.arc(240, 240, 8, 0, 7);
    g.moveTo(240, 240);
    g.lineTo(240 - 20 * Math.sin(p.yaw), 240 - 20 * Math.cos(p.yaw));
    g.lineWidth = 5;
    g.strokeStyle = '#5ef3d0';
    g.stroke();
    g.fill();
  }
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect();
    destino = {
      x: p.x + (((e.clientX - r.left) / r.width - 0.5) * 480) / escala,
      z: p.z + (((e.clientY - r.top) / r.height - 0.5) * 480) / escala,
    };
    pintar();
  };
  const ciudades = lugares
    .filter((l) => l.nombre !== l.id)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const pais = crear(caja, 'canvas');
  pais.className = 'co-pais';
  pais.width = 640;
  pais.height = 504;
  const lapiz = pais.getContext('2d');
  lapiz.scale(2, 2);
  const punto = (l) => [23 + (l.x / 110585.9) * 14, (l.z / 111195.1) * 14 - 3];
  const mosaico = document.createElement('canvas');
  mosaico.width = 640;
  mosaico.height = 504;
  const fondo = mosaico.getContext('2d');
  fondo.scale(2, 2);
  fondo.fillStyle = '#103949';
  fondo.fillRect(0, 0, 320, 252);
  fondo.fillStyle = '#326861';
  for (const l of lugares)
    if (l.nombre === l.id) {
      const [x, y] = punto(l);
      fondo.fillRect(x - 0.75, y - 0.75, 1.55, 1.55);
    }
  const buscar = crear(caja, 'input');
  buscar.placeholder = t('Zoek een stad', 'Buscar ciudad');
  const aviso = crear(caja, 'div'),
    lista = crear(caja, 'div');
  const normal = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  lista.className = 'co-lista';
  let cercanas;
  pais.onclick = (e) => {
    const rect = pais.getBoundingClientRect();
    const distancia = (l) => {
      const [x, y] = punto(l);
      return Math.hypot(
        x - ((e.clientX - rect.left) * 320) / rect.width,
        y - ((e.clientY - rect.top) * 252) / rect.height,
      );
    };
    buscar.value = '';
    cercanas = ciudades.filter((l) => distancia(l) < 15).sort((a, b) => distancia(a) - distancia(b));
    if (!cercanas.length) cercanas = null;
    mostrar();
    if (cercanas?.length === 1) lista.lastChild.click();
  };
  function mostrar() {
    lista.replaceChildren();
    lapiz.drawImage(mosaico, 0, 0, 320, 252);
    const visibles = (cercanas ?? ciudades).filter((l) =>
      normal(l.nombre).includes(normal(buscar.value.trim())),
    );
    for (const l of ciudades) {
      const [x, y] = punto(l);
      lapiz.fillStyle = !l.f ? '#94aba7' : visibles.includes(l) ? '#ffda76' : '#688681';
      lapiz.beginPath();
      lapiz.arc(x, y, 3.1, 0, 7);
      lapiz.fill();
      if (['bogota', 'medellin', 'cali', 'cartagena', 'leticia', 'cucuta', 'pasto'].includes(l.id)) {
        const oeste = ['medellin', 'cartagena', 'cali', 'pasto'].includes(l.id);
        lapiz.font = 'bold 11px sans-serif';
        lapiz.textAlign = oeste ? 'right' : 'left';
        lapiz.fillStyle = '#fff';
        lapiz.fillText(l.nombre, x + (oeste ? -6 : 6), y + 3);
      }
    }
    if (cercanas) {
      const todos = crear(lista, 'button', t('Alle steden', 'Todas las ciudades'));
      todos.onclick = () => {
        cercanas = null;
        mostrar();
      };
    }
    for (const l of visibles) {
      const b = crear(lista, 'button', l.nombre);
      b.disabled = !l.f;
      b.onclick = async () => {
        viaje?.abort();
        const control = (viaje = new AbortController());
        aviso.textContent = t('Laden…', 'Cargando…');
        try {
          await viajar(l, control.signal);
          aviso.textContent = '';
          destino = null;
          alternar();
        } catch {
          if (!control.signal.aborted)
            aviso.textContent = t('Reis mislukt. Je blijft hier.', 'No se pudo viajar. Sigues aquí.');
        }
      };
    }
  }
  buscar.oninput = () => {
    cercanas = null;
    mostrar();
  };
  function alternar() {
    ctx.paused = caja.hidden;
    caja.hidden = !caja.hidden;
    if (!caja.hidden) {
      pintar();
      mostrar();
    } else viaje?.abort();
  }
  abrir.onclick = cerrar.onclick = alternar;
  addEventListener('keydown', (e) => {
    if (!e.repeat && (e.code === 'Escape' || (e.code === 'KeyM' && e.target !== buscar))) alternar();
  });
  let mapaAnterior = 0;
  const anunciado = new URLSearchParams(location.search).get('evento') === 'sabana';
  const tiempo = performance.now();
  return () => {
    barra.hidden = !!ctx.lugares?.dentro;
    if (!caja.hidden && performance.now() - mapaAnterior > 600) {
      pintar();
      mapaAnterior = performance.now();
    }
    const auto = ctx.drive.parked;
    subir.hidden = !!p.busy || (p.mode === 'voet' && (!auto || Math.hypot(auto.x - p.x, auto.z - p.z) > 4));
    subir.textContent = p.mode === 'voet' ? t('Instappen · E', 'Subir · E') : t('Lopen · E', 'Bajar · E');
    km.textContent =
      `${Math.round(Math.abs(p.speed) * 3.6)} km/h · $${estado.cash}` +
      (destino ? ` · ${Math.round(Math.hypot(p.x - destino.x, p.z - destino.z))} m` : '');
    const error = world.esperando && [...world.tiles.values()].find((tile) => tile.error);
    reintentar.hidden = !error;
    mensaje.textContent = error
      ? t('Gestopt: kaart niet beschikbaar.', 'Parada: mapa no disponible.') + ' ' + error.error
      : world.esperando
        ? t('Remmen: kaart ontbreekt of laadt nog.', 'Frenando: mapa no disponible o en descarga.')
        : world.parque && concierto(ctx.clock.day, ctx.clock.hours, anunciado)
          ? t('Fictief concert · Sabana', 'Concierto ficticio · Sabana')
          : performance.now() - tiempo < 4400
            ? nota
            : innerWidth < 600
              ? ''
              : t('Voorlopige versie · Alleen spelen', 'Versión preliminar · Un jugador');
  };
}