import * as T from 'three';
import { initial } from '../gfx.js';
import { renderer } from '../gfx/depth.js';
import { monitor } from '../gfx/monitor.js';
import { makeContext } from '../context.js';
import { create } from '../modules/drive.js';
import { fresh, restore } from '../game/state.js';
import { mundo, idEn, origen } from './mundo.js';
import { transporte } from './red.js';
import { carga } from './carga.js';
import { panel, destinos } from './mapa.js';

export async function iniciar(q, status) {
  const es = document.documentElement.lang === 'es';
  status.querySelector('strong').textContent = 'Quyca · Colombia';
  status.querySelector('span').textContent = es
    ? 'Versión preliminar · Solo un jugador. En zonas rurales faltan casas.'
    : 'Voorlopige versie · Alleen spelen. Op het platteland ontbreken huizen.';
  const test = q.has('test'),
    key = test ? 'quyca.test.game' : 'quyca.game';
  const traer = transporte(q.get('mapa')),
    indice = await traer(null, new AbortController().signal);
  const lugares = destinos(indice),
    id = q.get('lugar');
  let estado = fresh(),
    anterior;
  try {
    anterior = JSON.parse(localStorage.getItem(key + '.continente'));
    estado = restore(JSON.parse(localStorage.getItem(key)));
  } catch {}
  const continuar =
    id === 'continuar' &&
    anterior &&
    Number.isFinite(anterior.yaw) &&
    indice.mapa.has(idEn(anterior.x, anterior.z));
  const lugar = continuar
    ? anterior
    : lugares.find((l) => l.id === id) || (id === 'continuar' ? lugares[0] : null);
  if (!lugar) throw Error(es ? 'Destino no disponible' : 'Bestemming niet beschikbaar');
  const world = mundo({ x: lugar.x, z: lugar.z, yaw: lugar.yaw ?? 0 });
  const mobile = matchMedia('(pointer:coarse)').matches,
    pref = initial(q, mobile);
  const ctx = makeContext(world, {
    quality: mobile ? 'laag' : 'hoog',
    level: pref.level,
    lang: document.documentElement.lang,
    test,
  });
  const { player: p, camera, scene, t } = ctx;
  ctx.setLang(ctx.lang);
  ctx.net.host = false;
  ctx.origen = origen(p);
  ctx.helmet = estado.helmet && estado.wear;
  p.vehicle = estado.ride;
  const gl = renderer(ctx, q.get('diepte')),
    render = monitor(ctx, pref, mobile, false);
  document.querySelector('#wereld').append(gl.domElement);
  const ajustar = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    gl.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', ajustar);
  ajustar();
  const sol = new T.DirectionalLight(0xffedce, 2.1);
  sol.position.set(5, 8, 4);
  scene.background = new T.Color(0xadd7ef);
  scene.fog = new T.FogExp2(0xc9dfeb, 0.0017);
  scene.add(sol, new T.HemisphereLight(0xfffaff, 0xbdc5cb, 1.75));
  const mar = new T.Mesh(new T.PlaneGeometry(5200, 5200), new T.MeshLambertMaterial({ color: 0x208fa2 }));
  mar.rotation.x = -Math.PI / 2;
  scene.add(mar);
  const gestor = carga(ctx, indice, traer);
  await gestor.inicio();
  if (!continuar && id !== 'tolima') {
    const cerca = world.space.nearest(p);
    if (cerca && Math.hypot(cerca.x - p.x, cerca.z - p.z) < 300) Object.assign(world.spawn, cerca);
  }
  if (!world.space.dry({ ...world.spawn, vehicle: p.vehicle })) {
    const pos = world.space.nearest(p);
    if (!pos) throw Error(t('Geen veilige weg', 'Sin vía segura'));
    Object.assign(world.spawn, pos);
  }
  const drive = create(ctx);
  const hud = panel(ctx, lugares, indice, traer, estado);
  const guardar = () => {
    if (world.listo(p.x, p.z))
      try {
        localStorage.setItem(key + '.continente', JSON.stringify({ x: p.x, z: p.z, yaw: p.yaw }));
      } catch {}
  };
  addEventListener('pagehide', guardar);
  let frames = 0,
    last = performance.now();
  const errors = [];
  function step(dt) {
    gestor.actualizar();
    if (!ctx.paused) drive.update(dt);
    hud();
  }
  status.remove();
  window.quyca = {
    ctx,
    step,
    errors,
    gestor,
    get frames() {
      return frames;
    },
    get info() {
      return { calls: gl.info.render.calls, triangles: gl.info.render.triangles, bytes: world.bytes };
    },
  };
  gl.setAnimationLoop((time) => {
    step(Math.min(0.1, Math.max(0, (time - last) / 1000)));
    last = time;
    scene.fog.density = 0.00175 / ctx.gfx.view;
    // La cámara conserva su pose anterior en metros nacionales entre fotogramas.
    camera.position.x -= ctx.origen.x;
    camera.position.z -= ctx.origen.z;
    try {
      render(time);
    } finally {
      camera.position.x += ctx.origen.x;
      camera.position.z += ctx.origen.z;
    }
    frames++;
  });
}
