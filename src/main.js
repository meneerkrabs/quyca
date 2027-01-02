import { horaPedida } from './noche.js';
import { recordar } from './inicio/panel.js';
import { initial, storageKey } from './gfx.js';
import { renderer } from './gfx/depth.js';
import { monitor } from './gfx/monitor.js';
import * as THREE from 'three';
import { forestData, streets, preparePlants } from './carga.js';
import { loadWorld } from './world.js';
import { makeContext } from './context.js';
import * as terrain from './modules/terrain.js';
import * as roads from './modules/roads.js';
import * as buildings from './modules/buildings.js';
import * as nature from './modules/nature.js';
import * as props from './modules/props.js';
import * as drive from './modules/drive.js';
import * as life from './modules/life.js';
import * as police from './modules/police.js';
import { locate } from './game/plek.js';
import { prepared, keepOut } from './plantas.js';
import { findSpot } from './futbol/spot.js';
import * as game from './modules/game.js';
import * as interiors from './modules/interiors.js';

const q = new URLSearchParams(location.search),
  test = q.has('test');
const status = document.querySelector('#laden');
try {
  if ('serviceWorker' in navigator && (!test || q.get('sw') === '1'))
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => navigator.serviceWorker.controller && registration.update())
      .catch(console.warn);
  const bar = status.querySelector('progress'),
    labelLoad = status.querySelector('span');
  const assets = Object.fromEntries(
    [...document.querySelectorAll('link[data-file]')].map((e) => [e.dataset.file, e.href]),
  );
  if (q.has('lugar')) {
    await (await import('./continente/inicio.js')).iniciar(q, status);
  } else await isla();
  async function isla() {
  const world = await loadWorld(undefined, assets, () => bar.value++);
  const mobile = matchMedia('(pointer: coarse)').matches;
  let saved;
  if (!test) try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  const pref = initial(q, mobile, saved);
  const ctx = makeContext(world, {
    // El perfil de simulación no sigue al nivel gráfico. Conservar las pruebas históricas.
    quality: test && ['laag','hoog'].includes(q.get('kwaliteit')) ? q.get('kwaliteit') : mobile ? 'laag' : 'hoog',
    level: pref.level,
    lang: document.documentElement.lang,
    test,
  });
  ctx.setLang(ctx.lang);
  const sources = document.querySelector('#bronnen'),
    label = sources.firstElementChild;
  const name = () => {
    document.documentElement.lang = ctx.lang;
    document.querySelector('link[rel=manifest]').href = ctx.t('./app-nl.webmanifest', './app.webmanifest');
    label.textContent = ctx.t('Bronnen', 'Fuentes');
  };
  ctx.bus.on('lang', name);
  name();
  // Geef de focus terug, anders klapt de spatiebalk de lijst open tijdens het rijden.
  sources.addEventListener('toggle', () => label.blur());
  const gl = renderer(ctx, q.get('diepte'));
  const render = monitor(ctx, pref, mobile, q.get('medir') === '1');
  document.querySelector('#wereld').append(gl.domElement);
  const fit = () => {
    ctx.camera.aspect = innerWidth / innerHeight;
    ctx.camera.updateProjectionMatrix();
    gl.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', fit);
  fit();

  // Elke nieuwe statische batch voorbereiden vóór zijn eerste render, ook na een workerbericht.
  const drop = function () {
    this.array = null;
  };
  const upload = (mesh) => {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.userData.static) return;
    if (mesh.geometry.attributes.position.onUploadCallback === drop) return;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    for (const a of [...Object.values(mesh.geometry.attributes), mesh.geometry.index]) a?.onUpload(drop);
  };
  gl.domElement.addEventListener('webglcontextlost', () => {
    const again = () => {
      if (!document.hidden) location.reload();
    };
    document.addEventListener('visibilitychange', again);
    again();
  });
  // De gedeelde modellenbibliotheek laadt één keer voor bestuurder, mensen op straat en medespelers.
  const peopleReady = new Promise((resolve) => {
    const added = ({ child }) => {
      if (child.name !== 'people') return;
      ctx.scene.removeEventListener('childadded', added);
      resolve();
    };
    ctx.scene.addEventListener('childadded', added);
  });
  const running = [],
    modules = {},
    errors = [];
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  async function start(name, module) {
    const count = ctx.trunks?.length ?? 0;
    const made = await module.create(ctx, name === 'buildings' ? upload : undefined);
    if (name === 'roads' || name === 'buildings') ctx.scene.traverse(upload);
    if (name === 'props') ctx.drive.space.addTrees(ctx.trunks.slice(count));
    modules[name] = made;
    running.push([name, made]);
    if (name === 'nature') {
      const shadows = () => made.setShadows(ctx.gfx.shadows);
      ctx.bus.on('gfx', shadows);
      shadows();
      ctx.trunks = made.trunks;
      ctx.drive.space.addTrees(ctx.trunks);
    }
    if (name === 'life') ctx.life = made;
    return made;
  }
  const progress = (nl, es) => {
    labelLoad.textContent = ctx.t(nl, es);
    bar.value++;
  };
  progress('Terrein', 'Terreno');
  const terrainReady = start('terrain', terrain);
  const plants = forestData();
  plants.catch(() => {}); // Se propaga al iniciar la naturaleza.
  await terrainReady;
  progress('Wegen', 'Vías');
  await start('roads', roads);
  progress('Voertuigen', 'Vehículos');
  await start('drive', drive);
  ctx.trackSpot = locate(ctx, ctx.drive.space, q);
  const daylight = new THREE.HemisphereLight(0xfffaf0, 0x9acacd, 2.3);
  ctx.scene.add(daylight);
  ctx.scene.background = new THREE.Color(0x90d2ef);
  let ready = false,
    interactive = false,
    pitch = null,
    ballroom = null;
  let coach = null;
  // La cancha de fútbol playa se carga cuando el jugador se acerca a Spratt Bight.
  const loadFutbol = () =>
    (pitch ??= import('./modules/futbol.js')
      .then((m) => start('futbol', m))
      .then((m) => (ctx.futbol = m))
      .catch((e) => {
        pitch = null;
        throw e;
      }));
  // El local de baile se carga cuando el jugador se acerca a Spratt Bight.
  const loadDance = () =>
    (ballroom ??= import('./modules/baile.js')
      .then((m) => start('baile', m))
      .then((m) => (ctx.baile = m))
      .catch((e) => {
        ballroom = null;
        throw e;
      }));
  let last = performance.now(),
    frames = 0;
  const step = (dt) => {
    // Visita local: no avanza la isla ni se mueve el vehículo aparcado.
    const visita = ctx.vuelo || ctx.plaza;
    if (visita) {
      if (document.querySelector('dialog.inicio[open]')) return;
      modules.drive.readInput(dt);
      return visita.update(dt);
    }
    // Alleen spelen mag stilstaan; met anderen loopt de wereld door.
    const paused = ctx.paused && !ctx.peers.size;
    ctx.clock.hours += (dt * ctx.clock.rate) / 3600;
    if (ctx.clock.hours >= 24) {
      ctx.clock.hours -= 24;
      ctx.clock.day++;
    }
    for (const [name, m] of running)
      if (!paused || !['drive', 'life', 'water', 'police', 'bus', 'futbol'].includes(name))
        try {
          m?.update?.(dt);
        } catch (e) {
          if (errors.length < 20) {
            errors.push(`${name}: ${e.message}`);
            console.error(name, e);
          }
        }
    if (ctx.player.busy === 'water') {
      const far = ctx.player.underwater > 0 ? 150 : ctx.gfx.depth === 'gewoon' ? 16000 : 30000;
      if (ctx.camera.near !== .08 || ctx.camera.far !== far) {
        ctx.camera.near = .08;
        ctx.camera.far = far;
        ctx.camera.updateProjectionMatrix();
      }
    }
  };
  // El bus se carga cuando hay una parada o un bus cerca, o al primer intento de subir.
  const loadBus = () =>
    (coach ??= import('./modules/bus.js')
      .then((m) => start('bus', m))
      .then((m) => (ctx.busride = m))
      .catch((e) => {
        coach = null;
        throw e;
      }));
  ctx.openBus = () => loadBus().catch(() => failed());
  let checked = 0;
  const busNear = (t) => {
    if (coach || t - checked < 1000 || !ctx.life) return;
    checked = t;
    const p = ctx.player;
    if (ctx.world.stops.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 80) || ctx.life.near(p.x, p.z, 120, 'bus').length)
      loadBus().catch(() => {});
  };
  gl.setAnimationLoop((t) => {
    if (test && !ready) return;
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    if (!test || !q.has('manual')) {
      busNear(t);
      if (ctx.pitchSpot && !pitch && t - (loadFutbol.at ?? 0) > 1500) {
        loadFutbol.at = t;
        if (Math.hypot(ctx.player.x - ctx.pitchSpot.x, ctx.player.z - ctx.pitchSpot.z) < 320) loadFutbol().catch(() => {});
      }
      if (!ballroom && t - (loadDance.at ?? 0) > 1500) {
        loadDance.at = t;
        if (Math.hypot(ctx.player.x - 2149, ctx.player.z + 5206) < 260) loadDance().catch(() => {});
      }
      step(dt);
    }
    if (ready) render(t);
    else ctx.draw();
    if (!interactive) {
      interactive = true;
      performance.mark('rijden');
      status.classList.add('klein');
    }
    if (ready && ++frames === 1) performance.mark('volledig');
  });
  await nextFrame();
  progress('Gebouwen', 'Edificios');
  const bytes = await plants;
  await preparePlants(world, bytes);
  // La cancha de fútbol playa se busca antes de colocar accesorios y calles: su zona queda reservada
  // (ctx.reserved), sin sombrillas ni palmas encima.
  ctx.pitchSpot = findSpot(ctx, { avoid: prepared.get(world) });
  ctx.reserved = ctx.pitchSpot ? [ctx.pitchSpot] : [];
  const { reservasIsla } = await import('./combustible/red.js');
  ctx.reserved.push(...reservasIsla());
  keepOut(world, ctx.reserved);
  const layout = streets(ctx, bytes);
  layout.catch(() => {});
  let noHouses = false;
  const blocks = start('buildings', buildings).catch((e) => {
    noHouses = true;
    errors.push(e.message);
    console.error(e);
  });
  const labels = {
    nature: ['Natuur', 'Naturaleza'],
    props: ['Straten', 'Calles'],
    life: ['Verkeer', 'Tráfico'],
    police: ['Policía', 'Policía'],
  };
  for (const [name, module] of Object.entries({ nature, props, life, police })) {
    await nextFrame();
    if (name === 'props') await layout;
    // Presentar el frame antes de construir el módulo siguiente.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (name === 'nature') ctx.scene.remove(daylight);
    await start(name, module);
    progress(...labels[name]);
  }
  let water, net;
  const loadSea = () =>
    (water ??= import('./modules/water.js')
      .then((m) => start('water', m))
      .catch((e) => {
        water = null;
        throw e;
      }));
  const loadNet = () =>
    (net ??= import('./modules/net.js')
      .then((m) => start('net', m))
      .catch((e) => {
        net = null;
        throw e;
      }));
  const failed = () =>
    ctx.bus.emit('notify', { text: ctx.t('Laden mislukt. Probeer opnieuw.', 'Error al cargar. Inténtalo de nuevo.') });
  ctx.openSea = async () => {
    try {
      await loadSea();
      document.querySelector('#water-menu')?.click();
    } catch {
      failed();
    }
  };
  // Wie de zee in loopt gaat vanzelf zwemmen; de zee laadt dan pas.
  let retry = 0;
  ctx.bus.on('water:enter', () => {
    if (water || performance.now() < retry) return;
    retry = performance.now() + 5000;
    loadSea().catch(failed);
  });
  ctx.openNet = async () => {
    try {
      (await loadNet()).toggle?.();
    } catch {
      failed();
    }
  };
  addEventListener('keydown', (e) => {
    if (!water && !e.repeat && e.code === 'KeyB' && !ctx.player.busy && !ctx.paused && !ctx.netOpen) ctx.openSea();
  });
  if (test) {
    await loadSea();
    await loadNet();
    await loadBus();
    if (ctx.pitchSpot) await loadFutbol();
    await loadDance();
  }
  await nextFrame();
  await new Promise((resolve) => setTimeout(resolve, 0));
  ctx.interiors = await start('interiors', interiors);
  await start('game', game);
  ctx.clock.hours = horaPedida(q, ctx.clock.hours);
  progress('Mensen', 'Personas');
  await Promise.all([blocks, peopleReady]);
  progress('Klaar', 'Listo');
  recordar(test?'quyca.test.game':'quyca.game');
  ready = true;
  last = performance.now();
  status.remove();
  if (noHouses) ctx.bus.emit('notify', { kind: 'info', text: ctx.t('De huizen zijn niet geladen. Ververs de pagina.', 'No se cargaron las casas. Recarga la página.') });
  window.quyca = {
    ctx,
    step,
    errors,
    modules,
    get frames() {
      return frames;
    },
    get info() {
      return { calls: gl.info.render.calls, triangles: gl.info.render.triangles };
    },
  };
  }
} catch (e) {
  status.textContent = `${document.documentElement.lang === 'es' ? 'Error al cargar' : 'Laden mislukt'}: ${e.message}`;
  console.error(e);
  const destino = new URL(location.href);
  if (destino.searchParams.has('lugar')) {
    const es = document.documentElement.lang === 'es';
    const boton = (texto, alPulsar) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = texto;
      b.style.minHeight = '48px';
      b.onclick = alPulsar;
      status.append(b);
    };
    boton(es ? 'Reintentar' : 'Opnieuw proberen', () => location.reload());
    boton(es ? 'Volver a San Andrés' : 'Terug naar San Andrés', () => {
      destino.searchParams.delete('lugar');
      destino.searchParams.set('regreso','1');
      location.assign(destino);
    });
  }
}
