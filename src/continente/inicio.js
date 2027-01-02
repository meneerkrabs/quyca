import { ladera } from './ladera.js';
import { lighting } from '../roads/material.js';
import { alumbrado, oscuridad, horaPedida, trafico } from '../noche.js';
import { skyDome, drops } from '../modules/nature.js';
import { salud } from '../salud/inicio.js';
import { calle } from './vida/calle.js';
import { vista } from './vida/vista.js';
import { rescate } from './rescate.js';
import { tanqueo } from '../combustible/inicio.js';
import { partida } from '../game/partida.js';
import { posicionSegura } from './llegar.js';
import { punto } from '../inicio/buscar.js';
import { recordar } from '../inicio/panel.js';
import * as T from 'three';
import { visitas } from '../lugares/inicio.js';
import { raizLugares } from '../lugares/publicado.js';
import { initial } from '../gfx.js';
import { renderer } from '../gfx/depth.js';
import { monitor } from '../gfx/monitor.js';
import { makeContext } from '../context.js';
import { create } from '../modules/drive.js';
import { fresh, restore } from '../game/state.js';
import { mundo, idEn, origen } from './mundo.js';
import { fuentes, capas } from './capas.js';
import { perfiles, seleccion } from './vias.js';
import { carga } from './carga.js';
import { actividades, llegada } from './parque-acciones.js';
import { panel, destinos } from './mapa.js';

export async function iniciar(q, status) {
  const es = document.documentElement.lang === 'es';
  status.querySelector('strong').textContent = 'Quyca · Colombia';
  status.querySelector('span').textContent = es
    ? 'Versión preliminar · Solo un jugador. En zonas rurales faltan casas.'
    : 'Voorlopige versie · Alleen spelen. Op het platteland ontbreken huizen.';
  const test = q.has('test'),
    key = test ? 'quyca.test.game' : 'quyca.game';
  const base = q.get('mapa') || (test ? null : capas[0].url);
  const traer = fuentes(base, q.get('edificios') || (!test && base === capas[0].url ? capas[1].url : null)),
    indice = await traer(null, new AbortController().signal);
  const vias = seleccion(q, base);
  if (vias) traer.perfil = perfiles(vias.url, indice, vias.firma);
  const lugares = destinos(indice),
    id = q.get('lugar');
  const disco = partida(key, (nl, castellano) => es ? castellano : nl);
  let estado = fresh(),
    anterior;
  try {
    estado = restore(JSON.parse(disco.inicial));
  } catch {}
  try {
    anterior = JSON.parse(localStorage.getItem(key + '.continente'));
  } catch {}
  const continuar =
    id === 'continuar' &&
    anterior &&
    Number.isFinite(anterior.yaw) &&
    indice.mapa.has(idEn(anterior.x, anterior.z));
  const coord=punto(id);
  const lugar = coord ? {x:(coord.lon+81.9)*110585.9,z:(13.5-coord.lat)*111195.1} : continuar
    ? anterior
    : lugares.find((l) => l.id === id) || (id === 'continuar' ? lugares[0] : null);
  if (!lugar) throw Error(es ? 'Destino no disponible' : 'Bestemming niet beschikbaar');
  let activo = mundo({ x: lugar.x, z: lugar.z, yaw: lugar.yaw ?? 0 });
  // El controlador conserva estas dos referencias incluso al cambiar de ciudad.
  const espacio = new Proxy({}, { get: (_, k) => activo.space[k] });
  const world = new Proxy({}, { get: (_, k) => (k === 'space' ? espacio : activo[k]) });
  const mobile = matchMedia('(pointer:coarse)').matches,
    pref = initial(q, mobile);
  const ctx = makeContext(world, {
    quality: mobile ? 'laag' : 'hoog',
    level: pref.level,
    lang: document.documentElement.lang,
    test,
  });
  const { player: p, camera, scene, t } = ctx;
  activo.dynamic = ctx.dynamic;
  ctx.partida = disco;
  let minuto = -1;
  function horaLocal() {
    const ahora = Math.floor(Date.now() / 60000);
    if (ahora === minuto) return;
    minuto = ahora;
    if (estado.amanecer) {
      const { minuto: inicio, dia } = estado.amanecer;
      const minutos = 7 * 60 + Math.max(0, ahora - inicio);
      ctx.clock.day = (dia + Math.floor(minutos / 1440)) % 7;
      ctx.clock.hours = (minutos % 1440) / 60;
      return;
    }
    const fecha = new Date(ahora * 60000 - 5 * 3600000);
    ctx.clock.day = test && q.has('dia') ? Number(q.get('dia')) : fecha.getUTCDay();
    ctx.clock.hours =
      horaPedida(q, fecha.getUTCHours() + fecha.getUTCMinutes() / 60);
  }
  horaLocal();
  ctx.setLang(ctx.lang);
  ctx.net.host = false;
  ctx.origen = origen(p);
  ctx.helmet = estado.helmet && estado.wear;
  if (continuar && Number.isFinite(anterior.y)) p.y = anterior.y;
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
  const ambiente = new T.HemisphereLight(0xfffaff, 0xbdc5cb, 1.75);
  const noche = new T.Color(0x14223b), tono = new T.Color();
  const cielo = { sunDir:{value:new T.Vector3()}, horizon:{value:scene.fog.color},
    breeze:{value:new T.Vector3()}, light:{value:1}, cloud:{value:0}, rain:{value:0}, flash:{value:0} };
  const boveda = skyDome(cielo,scene.background);
  const gotas = drops(cielo.breeze,!mobile,ctx);
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.add(boveda,gotas);
  function lluvia(dt, oscuro) {
    // Ciclo ficticio de chubascos. En las pruebas manda el estado de la escena.
    const w=ctx.weather;
    if (!test || q.has('lluvia')) {
      const ciclo=Math.cos(ctx.clock.hours*13.7+ctx.clock.day*3.2);
      const cantidad=q.has('lluvia') ? Number(q.get('lluvia')) || 0 : T.MathUtils.smoothstep(ciclo,.71,.99);
      w.rain += (T.MathUtils.clamp(cantidad,0,1)-w.rain)*(1-Math.exp(-dt/7));
      w.wet = Math.max(w.rain,w.wet-dt/90);
      w.cloud = .27+.7*w.rain;
    }
    cielo.breeze.value.x=1.8;
    cielo.breeze.value.z+=dt;
    gotas.material.opacity=.17+.09*w.rain;
    gotas.visible=!quieto && oscuro*w.rain>.01;
    gotas.geometry.setDrawRange(0,2*Math.floor(oscuro*w.rain*gotas.geometry.attributes.position.count/2));
  }
  scene.add(sol, ambiente);
  const mar = new T.Mesh(new T.PlaneGeometry(5200, 5200), new T.MeshLambertMaterial({ color: 0x208fa2 }));
  mar.rotation.x = -Math.PI / 2;
  scene.add(mar);
  function posicion(w, vehiculo, ajustar) {
    const segura=posicionSegura(w,vehiculo,ajustar);
    if (!segura) throw Error(t('Geen veilige weg', 'Sin vía segura'));
    return segura;
  }
  const estacionado = () => ctx.drive?.parked;
  let grupo = new T.Group();
  scene.add(grupo);
  let gestor = carga(
    {
      estacionado,
      clock: ctx.clock,
      calidad: ctx.quality,
      world: activo,
      scene: grupo,
      player: p,
      gfx: ctx.gfx,
      origen: ctx.origen,
    },
    indice,
    traer,
  );
  try {
    await gestor.inicio(AbortSignal.timeout(30000));
  } catch (error) {
    gestor.dispose();
    throw error;
  }
  Object.assign(
    activo.spawn,
    posicion(activo, p.vehicle, !continuar && id !== 'tolima' && id !== 'simon-bolivar'),
  );
  await gestor.completar(activo.spawn);
  const monte = ladera(ctx);
  const faroles = alumbrado(ctx,lighting());
  const drive = create(ctx);
  llegada(ctx,id);
  const dibujar = await vista(ctx), vida = calle(ctx);
  // No exponer el grafo cíclico en el contexto serializable de las pruebas.
  ctx.vida = { datos: vida.datos, vehiculos: () => vida.cars, peatones: () => vida.peatones, ...(test ? { iniciar: vida.iniciar } : {}) };
  vida.iniciar();
  async function viajar(l, signal) {
    const nuevo = mundo({ x: l.x, z: l.z, yaw: l.yaw ?? 0 });
    const destino = {
      estacionado,
      clock: ctx.clock,
      calidad: ctx.quality,
      world: nuevo,
      scene: new T.Group(),
      gfx: ctx.gfx,
      player: { ...nuevo.spawn, speed: 0 },
      origen: origen(l),
    };
    const siguiente = carga(destino, indice, traer);
    let pos;
    try {
      await siguiente.inicio(signal);
      signal.throwIfAborted();
      pos = posicion(nuevo, estado.ride, l.id !== 'tolima' && l.id !== 'simon-bolivar');
      await siguiente.completar(pos, signal);
      signal.throwIfAborted();
    } catch (error) {
      siguiente.dispose();
      throw error;
    }
    // Hasta aquí el viaje se puede cancelar sin tocar al jugador ni a su escena.
    if(p.bote) {p.busy=false;p.bote=null;}
    ctx.drive.auto.stop();
    gestor.dispose();
    scene.remove(grupo);
    activo = nuevo;
    activo.dynamic = ctx.dynamic;
    gestor = siguiente;
    grupo = destino.scene;
    scene.add(grupo);
    destino.player = p;
    destino.origen = ctx.origen;
    Object.assign(p, pos, { vehicle: pos.vehicle ?? estado.ride, mode: pos.mode ?? 'voertuig', speed: 0, steer: 0, fall: 0 });
    if (p.mode !== 'voet') ctx.bus.emit('vehicle', { vehicle: estado.ride });
    gestor.actualizar();
    llegada(ctx,l.id);
    vida.iniciar();
    const url = new URL(location.href);
    url.searchParams.set('lugar', l.id);
    url.searchParams.delete('sitio');
    history.replaceState(null, '', url);
  }
  const urlLugares = raizLugares(q);
  if (urlLugares) ctx.lugares = visitas(ctx, urlLugares, estado);
  const acciones = actividades(ctx, estado);
  const guardar = () => {
    if (!disco.vigente()) return false;
    const pos = p.bote?.regreso ?? p;
    if (world.listo(pos.x, pos.z))
      try {
        localStorage.setItem(key + '.continente', JSON.stringify({ x: pos.x, z: pos.z, yaw: pos.yaw, y: pos.y }));
        return true;
      } catch { return false; }
    return false;
  };
  // Una visita de exploración sin conducir no crea una partida de historia.
  const guardarTanque=(periodico=false)=>{
    if (periodico && !disco.inicial && !ctx.motor.recorrido && !estado.ledger.length && !estado.salud) return true;
    try { return disco.guardar(JSON.stringify(estado)); } catch { return false; }
  };
  ctx.salud=salud(ctx,estado,guardarTanque);
  addEventListener('pagehide',e=>{ if(!e.persisted) ctx.salud.quitar(); });
  const seguridad=rescate(ctx);
  const combustible=tanqueo(ctx,()=>estado,guardarTanque,l=>ctx.marcarEstacion(l));
  addEventListener('pagehide',()=>guardarTanque(true));
  const hud = panel(ctx, lugares, viajar, estado, guardar,
    coord && q.get('sitio') ? { x: lugar.x, z: lugar.z, nombre: q.get('sitio').slice(0, 80) } : undefined);
  addEventListener('pagehide', guardar);
  let frames = 0,
    last = performance.now();
  const errors = [];
  function step(dt) {
    horaLocal();
    gestor.actualizar(ctx.paused ? 0 : dt);
    if (!ctx.paused) drive.update(seguridad.antes() ? 0 : dt);
    combustible.actualizar(dt);
    ctx.lugares?.actualizar();
    if (!ctx.paused && dt>0) vida.actualizar(dt);
    dibujar(vida,ctx.paused?0:dt);
    const amanecer = world.parque && ctx.clock.hours < 9 && ctx.clock.hours >= 5;
    trafico(ctx,vida.cars);
    faroles();
    const oscuro = oscuridad(ctx.clock.hours), luz = 1 - oscuro;
    lluvia(dt,oscuro);
    boveda.visible = oscuro > 0;
    cielo.mezcla.value = T.MathUtils.smoothstep(oscuro,0,.42);
    cielo.light.value = luz;
    cielo.cloud.value = ctx.weather.cloud;
    cielo.rain.value = ctx.weather.rain;
    const angulo = ctx.clock.hours * Math.PI / 12;
    cielo.sunDir.value.set(Math.sin(angulo),-Math.cos(angulo),.36).normalize();
    const ciudad = Math.min(1,world.buildings.length/450);
    monte(oscuro,ciudad);
    const altura=T.MathUtils.smoothstep(p.y,800,2800)*(1-ciudad);
    scene.fog.density = .00175 / ctx.gfx.view + oscuro*(.0024*ctx.weather.rain+altura*(.003+.005*ctx.weather.rain));
    noche.set(0x14223b).lerp(tono.set(0x64433e),.59*ciudad);
    scene.background.setHex(0xadd7ef).lerp(noche,1-luz);
    scene.fog.color.setHex(0xc9dfeb).lerp(noche,1-luz);
    ambiente.color.set(0xfffaff).lerp(tono.set(0x849fdb),oscuro);
    ambiente.groundColor.set(0xbdc5cb).lerp(tono.set(0x846d79),oscuro);
    ambiente.intensity = Math.max(ctx.lugares?.dentro ? 1.45 : 0, .35 + 1.4*luz);
    sol.intensity = .19 + 1.91*luz;
    sol.position.set(amanecer ? 8 : 5, amanecer ? 3 : 8, 4);
    sol.color.setHex(amanecer ? 0xffd49c : 0xffedce).lerp(tono.set(0x9bbcff),oscuro);
    ctx.salud.actualizar(ctx.paused?0:dt);
    acciones(dt);
    hud();
  }
  recordar(key);
  status.remove();
  window.quyca = {
    ctx,
    step,
    errors,
    get gestor() {
      return gestor;
    },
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
    // La cámara conserva su pose anterior en metros nacionales entre fotogramas.
    camera.position.x -= ctx.origen.x;
    camera.position.z -= ctx.origen.z;
    try {
      gotas.position.copy(camera.position);
      boveda.position.copy(camera.position);
      render(time);
    } finally {
      camera.position.x += ctx.origen.x;
      camera.position.z += ctx.origen.z;
    }
    seguridad.despues(time);
    frames++;
  });
}